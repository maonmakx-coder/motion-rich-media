import { Link } from "@tanstack/react-router";
import { Hand, Play } from "lucide-react";
import { mediaUrl } from "@/lib/media";
import type { LibraryVideo } from "@/lib/sign-library";
import { cn } from "@/lib/utils";

/** Student-facing card: cover, sign-language badge, title, short description and a play button. */
export function SignLibraryCard({ video, topic, compact = false }: { video: LibraryVideo; topic?: string; compact?: boolean }) {
  const cover = video.thumbnailPath ? mediaUrl("site-media", video.thumbnailPath) : null;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition hover:-translate-y-0.5 hover:border-gold/60 hover:shadow-lift">
      <div className="relative aspect-video overflow-hidden bg-muted">
        {cover ? (
          <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <span className="grid h-full w-full place-items-center bg-gradient-to-l from-primary to-primary/80">
            <Hand className="size-14 text-primary-foreground/30" aria-hidden="true" />
          </span>
        )}
        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-[11px] font-bold text-gold-foreground shadow">
          <Hand className="size-3.5" aria-hidden="true" /> لغة إشارة
        </span>
        <span className="absolute inset-0 grid place-items-center bg-black/10 transition group-hover:bg-black/25" aria-hidden="true">
          <span className="grid size-14 place-items-center rounded-full border border-white/80 bg-primary/90 text-primary-foreground shadow-xl transition group-hover:scale-110">
            <Play className="size-6 translate-x-[-1px] fill-current" />
          </span>
        </span>
      </div>
      <div className={cn("flex flex-1 flex-col", compact ? "p-4" : "p-5")}>
        {topic && <span className="mb-2 self-start rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{topic}</span>}
        <h3 className={cn("line-clamp-2 font-bold text-foreground", compact ? "text-base" : "text-lg")}>{video.title}</h3>
        {!compact && video.description && <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{video.description}</p>}
        <div className="mt-auto pt-4">
          <Link
            to="/sign-language/watch/$videoKey"
            params={{ videoKey: video.key }}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-gold px-5 py-2.5 font-bold text-gold-foreground transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold after:absolute after:inset-0 after:content-['']"
            aria-label={`تشغيل فيديو: ${video.title}`}
          >
            <Play className="size-4 fill-current" aria-hidden="true" /> تشغيل الفيديو
          </Link>
        </div>
      </div>
    </article>
  );
}
