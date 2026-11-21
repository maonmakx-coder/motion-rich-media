import { useRef, useState } from "react";
import { Play } from "lucide-react";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";

type Props = { video: SignVideoRow; title: string };

/**
 * The news item's video on its page: a medium, framed player that keeps the video's own
 * proportions. It never starts by itself — a preview picture with a clear play button is shown,
 * and one press starts it (then the usual play / pause / volume controls are available).
 */
export function NewsVideo({ video, title }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  function start() {
    setStarted(true);
    const player = ref.current;
    if (!player) return;
    player.controls = true;
    void player.play().catch(() => undefined); // if the browser refuses, its own play control is there
  }

  if (!video.video_path) return null;
  return (
    <figure id="news-video" className="mx-auto mt-6 w-full max-w-2xl scroll-mt-28 overflow-hidden rounded-2xl border border-border bg-black shadow-soft">
      <div className="relative">
        <video
          ref={ref}
          src={mediaUrl("sign-videos", video.video_path)}
          poster={video.thumbnail_path ? mediaUrl("site-media", video.thumbnail_path) : undefined}
          controls={started}
          playsInline
          preload="metadata"
          aria-label={`فيديو الخبر: ${title}`}
          // A steady 16:9 frame from the start; the video keeps its own proportions inside it.
          className="mx-auto block aspect-video w-full bg-black object-contain"
        />
        {!started && (
          <button
            type="button"
            onClick={start}
            aria-label={`تشغيل فيديو الخبر: ${title}`}
            className="group absolute inset-0 grid place-items-center bg-black/25 transition hover:bg-black/35 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-gold"
          >
            <span className="grid size-16 place-items-center rounded-full bg-gold text-gold-foreground shadow-xl ring-4 ring-white/30 transition group-hover:scale-105 sm:size-20">
              <Play className="size-7 translate-x-0.5 fill-current sm:size-9" aria-hidden="true" />
            </span>
          </button>
        )}
      </div>
    </figure>
  );
}
