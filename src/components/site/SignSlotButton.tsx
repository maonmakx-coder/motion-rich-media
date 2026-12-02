import { useState, type MouseEvent } from "react";
import { Hand, Play } from "lucide-react";
import { useRouterState } from "@tanstack/react-router";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { findSlotVideo, normalizeSectionTitle, slotVideoKeys } from "@/lib/sign-pages";
import { SignLanguageButton } from "@/components/site/SignLanguageButton";
import { SignVideoViewer } from "@/components/site/SignVideoViewer";
import { cn } from "@/lib/utils";

type Props = {
  /** What this button explains (a department, a term, the lecture table...); the admin links a video to it. */
  text: string;
  /** Read by screen readers as «لغة الإشارة: …». */
  label?: string;
  /** Other places a video for this content may be saved (for example the department's own page). */
  extraKeys?: string[];
  /** Also use a saved word video with exactly this name (term cards). */
  matchLabels?: boolean;
  className?: string;
  /**
   * "watch": a labelled «مشاهدة الفيديو» button instead of the small icon button.
   * "play": a small blue «شاهد الفيديو ▶» pill placed beside a section title.
   */
  variant?: "icon" | "watch" | "play";
};

/**
 * A card's own «لغة الإشارة» button: always shown in the card, it plays the video linked to this
 * content, or says the video is not available yet.
 */
export function SignSlotButton({ text, label, extraKeys = [], matchLabels = false, className, variant = "icon" }: Props) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [loading, setLoading] = useState(false);
  const [viewer, setViewer] = useState<{ key: string | null; row: SignVideoRow | null; error: string | null } | null>(null);
  const name = label ?? `شرح «${text}»`;

  async function open(event: MouseEvent<HTMLButtonElement>) {
    // The button sits on cards that open a page or flip when pressed: only the video opens.
    event.preventDefault();
    event.stopPropagation();
    if (loading) return;
    setLoading(true);
    try {
      const data = await getPublicSiteData();
      const found = findSlotVideo(data.videos, slotVideoKeys(pathname, text, extraKeys), text, matchLabels);
      setViewer({ key: found?.key ?? null, row: found?.row ?? null, error: null });
    } catch (error) {
      console.error("Sign-language video lookup failed", error);
      setViewer({ key: null, row: null, error: "تعذر تحميل فيديو لغة الإشارة حاليًا. حاول مرة أخرى." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {variant === "watch" ? (
        <button
          type="button"
          data-sign-language-ui=""
          data-sign-slot={normalizeSectionTitle(text)}
          onClick={(event) => void open(event)}
          aria-busy={loading}
          aria-label={`مشاهدة الفيديو: ${name}`}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-sm font-bold text-gold-foreground shadow-md ring-1 ring-gold/60 transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60",
            className,
          )}
        >
          <Hand className="size-4" aria-hidden="true" />
          <Play className="size-3.5 fill-current" aria-hidden="true" />
          {loading ? "جارٍ فتح الفيديو..." : "مشاهدة الفيديو"}
        </button>
      ) : variant === "play" ? (
        <button
          type="button"
          data-sign-language-ui=""
          data-sign-slot={normalizeSectionTitle(text)}
          onClick={(event) => void open(event)}
          aria-busy={loading}
          aria-label={`شاهد الفيديو: ${name}`}
          title={`شاهد شرح «${text}» بالفيديو`}
          className={cn(
            "relative inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-sea px-3.5 text-sm font-bold text-white shadow-md ring-1 ring-white/30 transition after:absolute after:-inset-1.5 after:content-[''] hover:scale-105 hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60",
            className,
          )}
        >
          {loading ? "جارٍ الفتح..." : "شاهد الفيديو"}
          <Play className="size-3.5 fill-current" aria-hidden="true" />
        </button>
      ) : (
        <SignLanguageButton label={name} data-sign-slot={normalizeSectionTitle(text)} onClick={(event) => void open(event)} aria-busy={loading} className={className} />
      )}
      {viewer && (
        <SignVideoViewer
          heading={name.startsWith("شرح") ? name : `شرح ${name}`}
          videos={viewer.row && viewer.key ? [{ key: viewer.key, title: viewer.row.label || text, videoPath: viewer.row.video_path, thumbnailPath: viewer.row.thumbnail_path }] : []}
          initialKey={viewer.key}
          emptyMessage={viewer.error ?? "فيديو لغة الإشارة غير متوفر حاليًا لهذا الجزء."}
          onClose={() => setViewer(null)}
        />
      )}
    </>
  );
}
