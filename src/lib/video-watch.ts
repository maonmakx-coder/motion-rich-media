// «متابعة مشاهدة الفيديوهات»: records how long signed-in students really watch the site's videos.
// Every player on the site streams from /api/public/media/sign-videos/<path>, so one listener on
// the page covers them all. Each play of a video is one view; the seconds actually played
// (not skipped) are added up. The database accepts only real site videos, from signed-in
// students (never the administrator), through track_video_watch.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

const VIDEO_MEDIA_PREFIX = "/api/public/media/sign-videos/";
/** Seconds of watching between two saves while a video keeps playing. */
export const SAVE_EVERY_SECONDS = 15;

/** The stored video path behind a player's address, or null for other videos (e.g. previews). */
export function videoPathFromSrc(src: string | null | undefined) {
  if (!src) return null;
  try {
    const url = new URL(src, "http://local");
    if (!url.pathname.startsWith(VIDEO_MEDIA_PREFIX)) return null;
    const path = url.pathname.slice(VIDEO_MEDIA_PREFIX.length).split("/").map(decodeURIComponent).join("/");
    return path || null;
  } catch {
    return null;
  }
}

type Watch = { id: string; path: string; seconds: number; last: number; saved: number };

/** Adds the real time between two positions of a playing video (seeking jumps are not counted). */
export function addPlayedTime(watch: Watch, position: number, rate = 1) {
  const delta = position - watch.last;
  if (delta > 0 && delta <= 2) watch.seconds += delta / (rate > 0 ? rate : 1);
  watch.last = position;
}

const rpcClient = supabase as unknown as SupabaseClient;

async function save(watch: Watch) {
  const seconds = Math.floor(watch.seconds);
  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user as { is_anonymous?: boolean } | undefined;
    if (!user || user.is_anonymous) return;
    const { error } = await rpcClient.rpc("track_video_watch", { p_session: watch.id, p_video_path: watch.path, p_seconds: seconds });
    if (error) throw error;
    watch.saved = Math.max(watch.saved, seconds);
  } catch (error) {
    console.debug("Video watching could not be recorded", error);
  }
}

/** Starts listening to every video player of the page; returns the function that stops it. */
export function startVideoWatchTracking(doc: Document = document) {
  const watches = new WeakMap<HTMLVideoElement, Watch>();
  const active = new Set<Watch>();

  const watchFor = (video: HTMLVideoElement) => {
    const path = videoPathFromSrc(video.currentSrc || video.src);
    if (!path) return null;
    let watch = watches.get(video);
    if (!watch || watch.path !== path) {
      if (watch) void save(watch);
      watch = { id: crypto.randomUUID(), path, seconds: 0, last: video.currentTime, saved: -1 };
      watches.set(video, watch);
      void save(watch); // the view counts from the moment the video starts
    }
    active.add(watch);
    return watch;
  };

  const onEvent = (event: Event) => {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement)) return;
    if (event.type === "play") {
      const watch = watchFor(video);
      if (watch) watch.last = video.currentTime;
      return;
    }
    const watch = watches.get(video);
    if (!watch) return;
    if (event.type === "timeupdate") {
      if (video.paused || video.seeking) return;
      addPlayedTime(watch, video.currentTime, video.playbackRate);
      if (Math.floor(watch.seconds) - Math.max(watch.saved, 0) >= SAVE_EVERY_SECONDS) void save(watch);
    } else if (event.type === "seeked") {
      watch.last = video.currentTime;
    } else if (event.type === "pause" || event.type === "ended") {
      addPlayedTime(watch, video.currentTime, video.playbackRate);
      if (Math.floor(watch.seconds) !== watch.saved) void save(watch);
      active.delete(watch);
    }
  };

  const flushAll = () => {
    for (const watch of active) if (Math.floor(watch.seconds) !== watch.saved) void save(watch);
  };
  const onVisibility = () => {
    if (doc.visibilityState === "hidden") flushAll();
  };

  const events = ["play", "timeupdate", "seeked", "pause", "ended"];
  // Media events do not bubble, so they are caught on the way down (capture).
  for (const type of events) doc.addEventListener(type, onEvent, true);
  doc.addEventListener("visibilitychange", onVisibility);
  doc.defaultView?.addEventListener("pagehide", flushAll);
  return () => {
    flushAll();
    for (const type of events) doc.removeEventListener(type, onEvent, true);
    doc.removeEventListener("visibilitychange", onVisibility);
    doc.defaultView?.removeEventListener("pagehide", flushAll);
  };
}

/** «1 س 05 د 09 ث» */
export function formatWatchTime(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  if (h) return `${h} س ${pad(m)} د ${pad(s)} ث`;
  if (m) return `${m} د ${pad(s)} ث`;
  return `${s} ث`;
}
