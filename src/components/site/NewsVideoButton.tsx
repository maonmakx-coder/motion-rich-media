import { useState, type MouseEvent } from "react";
import { Play } from "lucide-react";
import type { SignVideoRow } from "@/lib/site.functions";
import { newsVideoKey } from "@/lib/content-videos";
import { SignVideoViewer } from "@/components/site/SignVideoViewer";
import { cn } from "@/lib/utils";

type Props = { newsId: string; title: string; video: SignVideoRow; className?: string };

/**
 * «▶ مشاهدة الفيديو»: a small button on a news item that opens its video straight away in a
 * window over the page (play / pause, volume, full screen), without opening the news details.
 */
export function NewsVideoButton({ newsId, title, video, className }: Props) {
  const [open, setOpen] = useState(false);
  if (!video.video_path) return null;

  function show(event: MouseEvent) {
    // The button sits on a news card that opens the news item: only the video opens.
    event.preventDefault();
    event.stopPropagation();
    setOpen(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-label={`مشاهدة فيديو الخبر: ${title}`}
        className={cn(
          "relative z-[2] inline-flex w-fit items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary transition hover:bg-primary hover:text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
          className,
        )}
      >
        <Play className="size-3.5 fill-current" aria-hidden="true" />
        مشاهدة الفيديو
      </button>
      {open && (
        <SignVideoViewer
          eyebrow="فيديو الخبر"
          heading={title}
          videos={[{ key: newsVideoKey(newsId), title, videoPath: video.video_path, thumbnailPath: video.thumbnail_path }]}
          initialKey={newsVideoKey(newsId)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
