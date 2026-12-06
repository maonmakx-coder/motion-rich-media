import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

const db = vi.hoisted(() => ({
  session: null as null | { user: { id: string; is_anonymous?: boolean } },
  tables: {} as Record<string, unknown[]>,
  rpcs: [] as Array<[string, unknown]>,
  stats: [] as unknown[],
  details: [] as unknown[],
  availability: [] as unknown[],
  onChange: null as null | (() => void),
}));

vi.mock("@/integrations/supabase/client", () => {
  const channel = {
    on: (_event: string, _filter: unknown, callback: () => void) => ((db.onChange = callback), channel),
    subscribe: () => channel,
  };
  return {
    supabase: {
      from: (table: string) => ({ select: async () => ({ data: db.tables[table] ?? [], error: null }) }),
      rpc: async (name: string, args?: unknown) => {
        db.rpcs.push([name, args]);
        if (name === "admin_video_watch_stats") return { data: db.stats, error: null };
        if (name === "admin_video_watch_details") return { data: db.details, error: null };
        if (name === "admin_content_availability") return { data: db.availability, error: null };
        return { data: null, error: null };
      },
      auth: { getSession: async () => ({ data: { session: db.session } }) },
      channel: () => channel,
      removeChannel: async () => undefined,
    },
  };
});

import { addPlayedTime, formatWatchTime, startVideoWatchTracking, videoPathFromSrc } from "@/lib/video-watch";
import { ContentPublishStatus, buildContentStatus } from "@/components/admin/ContentPublishStatus";
import { VideoWatchStats } from "@/components/admin/VideoWatchStats";
import type { SignVideoRow } from "@/lib/site.functions";

const flush = async () => {
  for (let i = 0; i < 5; i += 1) await act(async () => { await Promise.resolve(); });
};
const video = (key: string, label: string, path: string, extra: Partial<SignVideoRow> = {}): SignVideoRow => ({
  key, label, page: "news-videos", description: "", lesson: "", video_path: path, file_name: `${label}.mp4`, thumbnail_path: null, ...extra,
});

beforeEach(() => {
  db.session = null;
  db.tables = {};
  db.rpcs = [];
  db.stats = [];
  db.details = [];
  db.availability = [];
  db.onChange = null;
});

describe("recording students' real watching", () => {
  it("reads the stored path only from the site's video addresses", () => {
    expect(videoPathFromSrc("/api/public/media/sign-videos/lectures/%D9%81%D9%8A%D8%AF%D9%8A%D9%88.mp4")).toBe("lectures/فيديو.mp4");
    expect(videoPathFromSrc("https://site.example/api/public/media/sign-videos/a/b.mp4?x=1")).toBe("a/b.mp4");
    expect(videoPathFromSrc("blob:http://local/123")).toBeNull();
    expect(videoPathFromSrc("/other/video.mp4")).toBeNull();
    expect(videoPathFromSrc("")).toBeNull();
  });

  it("counts only time really played, not seeking jumps", () => {
    const watch = { id: "w", path: "p", seconds: 0, last: 0, saved: -1 };
    addPlayedTime(watch, 1);
    addPlayedTime(watch, 1.5);
    addPlayedTime(watch, 60); // jump forward
    addPlayedTime(watch, 61);
    addPlayedTime(watch, 10); // jump back
    expect(watch.seconds).toBeCloseTo(2.5);
    addPlayedTime(watch, 12, 2); // double speed: 2 positions = 1 real second
    expect(watch.seconds).toBeCloseTo(3.5);
  });

  it("formats the total watching time", () => {
    expect(formatWatchTime(0)).toBe("0 ث");
    expect(formatWatchTime(42.9)).toBe("42 ث");
    expect(formatWatchTime(125)).toBe("2 د 05 ث");
    expect(formatWatchTime(3909)).toBe("1 س 05 د 09 ث");
  });

  it("records a view only once the video really plays, then the seconds watched; playing it again is a new view", async () => {
    db.session = { user: { id: "student-1" } };
    const stop = startVideoWatchTracking(document);
    const player = document.createElement("video");
    player.src = "/api/public/media/sign-videos/lectures/a.mp4";
    document.body.appendChild(player);
    let time = 0;
    Object.defineProperty(player, "currentTime", { get: () => time, configurable: true });
    Object.defineProperty(player, "paused", { get: () => false, configurable: true });
    const play = (from: number, to: number) => {
      for (let t = from; t <= to; t += 0.5) {
        time = t;
        player.dispatchEvent(new Event("timeupdate"));
      }
    };

    // Opened (play pressed) but nothing played yet: no view.
    player.dispatchEvent(new Event("play"));
    player.dispatchEvent(new Event("pause"));
    await flush();
    expect(db.rpcs).toEqual([]);

    player.dispatchEvent(new Event("play"));
    play(0.5, 1);
    await flush();
    expect(db.rpcs).toHaveLength(1);
    const [name, first] = db.rpcs[0] as [string, { p_session: string; p_video_path: string; p_seconds: number }];
    expect(name).toBe("track_video_watch");
    expect(first).toMatchObject({ p_video_path: "lectures/a.mp4", p_seconds: 1 });

    play(1.5, 8);
    player.dispatchEvent(new Event("ended"));
    await flush();
    expect(db.rpcs.at(-1)).toEqual(["track_video_watch", { p_session: first.p_session, p_video_path: "lectures/a.mp4", p_seconds: 8 }]);

    // Watched again after the end → a new view (new session id).
    time = 0;
    player.dispatchEvent(new Event("play"));
    play(0.5, 2);
    await flush();
    const again = db.rpcs.at(-1)![1] as { p_session: string };
    expect(again.p_session).not.toBe(first.p_session);
    stop();
    player.remove();
  });

  it("records nothing for visitors or for videos that are not the site's", async () => {
    const stop = startVideoWatchTracking(document);
    const player = document.createElement("video");
    player.src = "/api/public/media/sign-videos/lectures/a.mp4";
    document.body.appendChild(player);
    player.dispatchEvent(new Event("play"));
    await flush();
    db.session = { user: { id: "student-1" } };
    const preview = document.createElement("video");
    preview.src = "blob:http://local/preview";
    document.body.appendChild(preview);
    preview.dispatchEvent(new Event("play"));
    await flush();
    expect(db.rpcs).toEqual([]);
    stop();
    player.remove();
    preview.remove();
  });
});

describe("«حالة المحتوى»", () => {
  it("shows «متاح للطلاب» only when the real file exists, «غير متاح للطلاب» otherwise, newest first", async () => {
    db.tables = {
      news_items: [
        { id: "n1", title: "خبر ظاهر", updated_at: "2026-12-01T10:00:00Z" },
        { id: "n2", title: "خبر مخفي", updated_at: "2026-12-05T10:00:00Z" },
      ],
      library_items: [
        { id: "l1", title: "ملف بدون رفع", dept: "تكنولوجيا التعليم", study_year: "الفرقة الأولى", updated_at: "2026-11-01T10:00:00Z" },
        { id: "l2", title: "ملف محذوف من التخزين", dept: "تكنولوجيا التعليم", study_year: "الفرقة الأولى", updated_at: "2026-11-02T10:00:00Z" },
      ],
      gallery_images: [{ id: "g1", caption: "مبنى الكلية", updated_at: "2026-10-01T10:00:00Z" }],
      sign_videos: [
        { ...video("news-video:v1", "فيديو الخبر", "news/a.mp4"), updated_at: "2026-09-02T10:00:00Z" },
        { ...video("sign-library:1", "فيديو غير معروض", "uploads/u.mp4"), page: "sign-library", updated_at: "2026-09-01T10:00:00Z" },
        // The same file uploaded to the library and shown on a page: listed once.
        { ...video("sign-library:2", "نسخة المكتبة", "news/a.mp4"), page: "sign-library", updated_at: "2026-12-06T10:00:00Z" },
      ],
    };
    db.availability = [
      { ref: "news:n1", available: true, reason: "" },
      { ref: "news:n2", available: false, reason: "مخفي عن الطلاب" },
      { ref: "library:l1", available: false, reason: "لم يُرفع الملف بعد" },
      { ref: "library:l2", available: false, reason: "الملف غير موجود في التخزين" },
      { ref: "gallery:g1", available: true, reason: "" },
      { ref: "video:news-video:v1", available: true, reason: "" },
      { ref: "video:sign-library:1", available: true, reason: "" },
      { ref: "video:sign-library:2", available: true, reason: "" },
    ];
    const { container } = render(<ContentPublishStatus />);
    await flush();
    expect(screen.getByRole("heading", { name: "حالة المحتوى" })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["اسم المحتوى", "حالة المحتوى", "تاريخ آخر تحديث"]);
    const rows = Array.from(container.querySelectorAll("[data-content-row]"));
    expect(rows.map((row) => row.querySelector("td span")!.textContent)).toEqual(["خبر مخفي", "خبر ظاهر", "ملف محذوف من التخزين", "ملف بدون رفع", "مبنى الكلية", "فيديو الخبر", "فيديو غير معروض"]);
    expect(rows.map((row) => row.querySelector("[data-content-state]")!.textContent)).toEqual(["غير متاح للطلاب", "متاح للطلاب", "غير متاح للطلاب", "غير متاح للطلاب", "متاح للطلاب", "متاح للطلاب", "غير متاح للطلاب"]);
    expect(within(rows[2] as HTMLElement).getByText("الملف غير موجود في التخزين")).toBeInTheDocument();
    expect(within(rows[6] as HTMLElement).getByText("الفيديو مرفوع لكنه غير معروض في أي صفحة")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/منشور/);
  });

  it("does not show content as available when its file was not checked", () => {
    const rows = buildContentStatus([], [], [], [{ ...video("news-video:1", "فيديو خبر", "news/a.mp4"), updated_at: null }], {});
    expect(rows[0]).toMatchObject({ available: false });
  });
});

describe("«متابعة مشاهدة الفيديوهات»", () => {
  const videos = {
    "news-video:1": video("news-video:1", "فيديو الافتتاح", "news/open.mp4"),
    "news-video:2": video("news-video:2", "فيديو آخر", "news/other.mp4"),
  };

  it("shows a video's real watching details and updates when new watching is recorded", async () => {
    db.stats = [{ video_path: "news/open.mp4", students: 2, views: 5, total_seconds: 125, last_watched: null }];
    db.details = [{ id: "s1", student_name: "أحمد علي", student_email: "a@example.com", watched_at: "2026-12-06T10:00:00Z", watched_seconds: 95 }];
    render(<VideoWatchStats videos={videos} />);
    await flush();
    expect(screen.getByRole("heading", { name: "متابعة مشاهدة الفيديوهات" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /فيديو الافتتاح/ }));
    const details = document.querySelector("[data-watch-details]") as HTMLElement;
    expect(within(details).getByText("اسم الفيديو").nextSibling).toHaveTextContent("فيديو الافتتاح");
    expect(details.querySelector("[data-watch-students]")).toHaveTextContent("2");
    expect(details.querySelector("[data-watch-views]")).toHaveTextContent("5");
    expect(details.querySelector("[data-watch-time]")).toHaveTextContent("2 د 05 ث");

    await flush();
    const view = details.querySelector("[data-watch-view]")!;
    expect(Array.from(view.querySelectorAll("td")).map((cell) => cell.textContent)).toEqual(["أحمد علي", "فيديو الافتتاح", expect.any(String), "1 د 35 ث"] as unknown as string[]);
    expect(db.rpcs).toContainEqual(["admin_video_watch_details", { p_video_path: "news/open.mp4" }]);

    vi.useFakeTimers();
    db.stats = [{ video_path: "news/open.mp4", students: 3, views: 6, total_seconds: 200, last_watched: null }];
    act(() => db.onChange!());
    await act(async () => { vi.advanceTimersByTime(1100); });
    vi.useRealTimers();
    await flush();
    expect(details.querySelector("[data-watch-students]")).toHaveTextContent("3");
    expect(details.querySelector("[data-watch-views]")).toHaveTextContent("6");
  });

  it("shows zeros for a video nobody watched yet", async () => {
    render(<VideoWatchStats videos={videos} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: /فيديو آخر/ }));
    const details = document.querySelector("[data-watch-details]") as HTMLElement;
    expect(details.querySelector("[data-watch-students]")).toHaveTextContent("0");
    expect(details.querySelector("[data-watch-views]")).toHaveTextContent("0");
    expect(details.querySelector("[data-watch-time]")).toHaveTextContent("0 ث");
    await flush();
    expect(details).toHaveTextContent("لم يشاهد أي طالب هذا الفيديو بعد.");
  });
});
