import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

const db = vi.hoisted(() => ({
  session: null as null | { user: { id: string; is_anonymous?: boolean } },
  tables: {} as Record<string, unknown[]>,
  rpcs: [] as Array<[string, unknown]>,
  stats: [] as unknown[],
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
        return name === "admin_video_watch_stats" ? { data: db.stats, error: null } : { data: null, error: null };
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

  it("records a view when a signed-in student plays a site video, then the seconds watched", async () => {
    db.session = { user: { id: "student-1" } };
    const stop = startVideoWatchTracking(document);
    const player = document.createElement("video");
    player.src = "/api/public/media/sign-videos/lectures/a.mp4";
    document.body.appendChild(player);
    let time = 0;
    Object.defineProperty(player, "currentTime", { get: () => time, configurable: true });
    Object.defineProperty(player, "paused", { get: () => false, configurable: true });

    player.dispatchEvent(new Event("play"));
    await flush();
    expect(db.rpcs).toHaveLength(1);
    const [name, first] = db.rpcs[0] as [string, { p_session: string; p_video_path: string; p_seconds: number }];
    expect(name).toBe("track_video_watch");
    expect(first).toMatchObject({ p_video_path: "lectures/a.mp4", p_seconds: 0 });

    for (let i = 1; i <= 8; i += 1) {
      time = i;
      player.dispatchEvent(new Event("timeupdate"));
    }
    player.dispatchEvent(new Event("pause"));
    await flush();
    expect(db.rpcs.at(-1)).toEqual(["track_video_watch", { p_session: first.p_session, p_video_path: "lectures/a.mp4", p_seconds: 8 }]);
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

describe("«حالة نشر المحتوى»", () => {
  it("lists the real content with green / red status and the last update, newest first", async () => {
    db.tables = {
      news_items: [
        { id: "n1", title: "خبر منشور", published: true, updated_at: "2026-12-01T10:00:00Z" },
        { id: "n2", title: "خبر مخفي", published: false, updated_at: "2026-12-05T10:00:00Z" },
      ],
      library_items: [{ id: "l1", title: "ملف بدون رفع", dept: "تكنولوجيا التعليم", study_year: "الفرقة الأولى", file_path: null, updated_at: "2026-11-01T10:00:00Z" }],
      gallery_images: [{ id: "g1", caption: "مبنى الكلية", updated_at: "2026-10-01T10:00:00Z" }],
      sign_videos: [
        { ...video("sign-library:1", "فيديو غير معروض", "uploads/u.mp4"), page: "sign-library", updated_at: "2026-09-01T10:00:00Z" },
        { ...video("sign:empty", "بدون ملف", ""), video_path: null, updated_at: "2026-12-06T10:00:00Z" },
      ],
    };
    const { container } = render(<ContentPublishStatus />);
    await flush();
    expect(screen.getByRole("heading", { name: "حالة نشر المحتوى" })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["اسم المحتوى", "حالة النشر", "تاريخ آخر تحديث"]);
    const rows = Array.from(container.querySelectorAll("[data-content-row]"));
    expect(rows.map((row) => row.querySelector("td span")!.textContent)).toEqual(["خبر مخفي", "خبر منشور", "ملف بدون رفع", "مبنى الكلية", "فيديو غير معروض"]);
    expect(rows.map((row) => row.querySelector("[data-publish-state]")!.getAttribute("data-publish-state"))).toEqual(["unpublished", "published", "unpublished", "published", "unpublished"]);
    expect(within(rows[2] as HTMLElement).getByText("لم يُرفع الملف بعد")).toBeInTheDocument();
  });

  it("marks videos shown on the site as published", () => {
    const rows = buildContentStatus([], [], [], [{ ...video("news-video:1", "فيديو خبر", "news/a.mp4"), updated_at: null }]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ published: true });
  });
});

describe("«متابعة مشاهدة الفيديوهات»", () => {
  const videos = {
    "news-video:1": video("news-video:1", "فيديو الافتتاح", "news/open.mp4"),
    "news-video:2": video("news-video:2", "فيديو آخر", "news/other.mp4"),
  };

  it("shows a video's real watching details and updates when new watching is recorded", async () => {
    db.stats = [{ video_path: "news/open.mp4", students: 2, views: 5, total_seconds: 125, last_watched: null }];
    render(<VideoWatchStats videos={videos} />);
    await flush();
    expect(screen.getByRole("heading", { name: "متابعة مشاهدة الفيديوهات" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /فيديو الافتتاح/ }));
    const details = document.querySelector("[data-watch-details]") as HTMLElement;
    expect(within(details).getByText("اسم الفيديو").nextSibling).toHaveTextContent("فيديو الافتتاح");
    expect(details.querySelector("[data-watch-students]")).toHaveTextContent("2");
    expect(details.querySelector("[data-watch-views]")).toHaveTextContent("5");
    expect(details.querySelector("[data-watch-time]")).toHaveTextContent("2 د 05 ث");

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
  });
});
