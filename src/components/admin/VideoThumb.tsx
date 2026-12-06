import { useEffect, useRef, useState } from "react";
import { Film, Play } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { setVideoThumbnail } from "@/lib/admin.functions";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";
import { DARK_LIMIT, brightnessOf, captureVideoFrame, isMissingOrDark } from "@/lib/video-thumbnail";

/**
 * Admin («مكتبة فيديوهات الموقع»): gives every video file a real thumbnail. A video without one, or
 * whose thumbnail is black, gets a frame of the video itself, saved for all its records, so it shows
 * after reloading and on the site. One video at a time, in the background.
 * Returns the fresh pictures (video path → address) to show right away.
 */
export function useVideoThumbnailRepair(videos: Record<string, SignVideoRow>, onSaved: () => Promise<void>) {
  const [fresh, setFresh] = useState<Record<string, string>>({});
  const handled = useRef(new Set<string>());
  const saving = useRef(onSaved);
  saving.current = onSaved;

  useEffect(() => {
    let cancelled = false;
    const files = new Map<string, string | null>();
    for (const row of Object.values(videos)) {
      if (!row.video_path) continue;
      if (!files.has(row.video_path) || (!files.get(row.video_path) && row.thumbnail_path)) files.set(row.video_path, row.thumbnail_path);
    }
    void (async () => {
      let saved = false;
      for (const [videoPath, thumbnailPath] of files) {
        if (cancelled) return;
        if (handled.current.has(videoPath)) continue;
        try {
          if (thumbnailPath && !(await isMissingOrDark(mediaUrl("site-media", thumbnailPath)))) {
            handled.current.add(videoPath);
            continue;
          }
          if (cancelled) return;
          const { blob, brightness } = await captureVideoFrame(mediaUrl("sign-videos", videoPath));
          handled.current.add(videoPath);
          if (brightness < DARK_LIMIT) continue; // the whole video is dark: keep the default picture
          if (!cancelled) setFresh((current) => ({ ...current, [videoPath]: URL.createObjectURL(blob) }));
          const path = `video-thumbnails/${crypto.randomUUID()}.jpg`;
          const { error } = await supabase.storage.from("site-media").upload(path, blob, { contentType: "image/jpeg", upsert: false });
          if (error) throw error;
          await setVideoThumbnail({ data: { video_path: videoPath, thumbnail_path: path } });
          saved = true;
        } catch (error) {
          handled.current.add(videoPath);
          console.warn("Video thumbnail could not be made", videoPath, error);
        }
      }
      if (saved && !cancelled) await saving.current();
    })();
    return () => {
      cancelled = true;
    };
  }, [videos]);

  return fresh;
}

/**
 * The small picture of a video in the admin library: its real thumbnail, or a default picture (never a
 * black square) when there is none yet or it is black.
 */
export function VideoThumb({ thumbnailPath, freshUrl, className = "h-7 w-12" }: { thumbnailPath: string | null; freshUrl?: string | undefined; className?: string }) {
  const src = freshUrl ?? (thumbnailPath ? mediaUrl("site-media", thumbnailPath) : null);
  const [usable, setUsable] = useState(true);
  useEffect(() => setUsable(true), [src]);

  if (!src || !usable) {
    return (
      <span className={`relative grid shrink-0 place-items-center overflow-hidden rounded bg-gradient-to-br from-primary/15 via-muted to-gold/20 text-primary ${className}`} data-video-thumb="default">
        <Film className="size-3.5 opacity-70" aria-hidden="true" />
        <Play className="absolute bottom-0.5 left-0.5 size-2.5 fill-current opacity-80" aria-hidden="true" />
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      crossOrigin="anonymous"
      onError={() => setUsable(false)}
      onLoad={(event) => {
        try {
          if (brightnessOf(event.currentTarget) < DARK_LIMIT) setUsable(false);
        } catch {
          /* cannot be read: keep it */
        }
      }}
      className={`shrink-0 rounded bg-muted object-cover ${className}`}
      data-video-thumb="real"
    />
  );
}
