import { beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";

const db = vi.hoisted(() => ({
  session: null as null | { user: { id: string; is_anonymous?: boolean } },
  rpcs: [] as Array<[string, unknown]>,
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: async (name: string, args?: unknown) => {
      db.rpcs.push([name, args]);
      return { data: null, error: null };
    },
    auth: { getSession: async () => ({ data: { session: db.session } }) },
  },
}));

import { addPlayedTime, formatWatchTime, startVideoWatchTracking, videoPathFromSrc } from "@/lib/video-watch";

const flush = async () => {
  for (let i = 0; i < 5; i += 1) await act(async () => { await Promise.resolve(); });
};

beforeEach(() => {
  db.session = null;
  db.rpcs = [];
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
