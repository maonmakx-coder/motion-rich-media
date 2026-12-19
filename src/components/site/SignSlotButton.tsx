import { useEffect, useState, type MouseEvent } from "react";
import { useIsSiteAdminShared } from "@/hooks/use-site-admin";
import { Hand, Play } from "lucide-react";
import { useRouterState } from "@tanstack/react-router";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { loadPublicSignVideos } from "@/lib/public-sign-videos";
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
   * "play": the site's small «شاهد الترجمة الإشارية ▶» button (the same as "icon").
   */
  variant?: "icon" | "watch" | "play";
  /** Show the button only when a video is saved for this content (no button, no space otherwise). */
  onlyWhenSaved?: boolean;
};

/**
 * A card's own «شاهد الترجمة الإشارية» button. It appears only once a video is saved for this content
 * (onlyWhenSaved, the default); with onlyWhenSaved={false} it is always shown and says when no
 * video is available yet.
 */
/** Shown to the administrator when a button has no video yet. */
export const ADMIN_EMPTY_MESSAGE = "لا يوجد فيديو لهذا الجزء بعد، ولا يرى الطلاب هذا الزر. أضف الفيديو من لوحة الإدارة ← «إدارة فيديوهات لغة الإشارة».";

/** Marks a button that only the administrator sees (no video yet). */
const ADMIN_PREVIEW_PROPS = { "data-admin-preview": "", title: "لا يوجد فيديو بعد. يظهر هذا الزر لك فقط لأنك المسؤول." };

export function SignSlotButton({ text, label, extraKeys = [], matchLabels = false, className, variant = "icon", onlyWhenSaved = true }: Props) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [loading, setLoading] = useState(false);
  const [viewer, setViewer] = useState<{ key: string | null; row: SignVideoRow | null; error: string | null } | null>(null);
  const name = label ?? `شرح «${text}»`;
  // onlyWhenSaved: undefined while reading, null when no video is saved.
  const [saved, setSaved] = useState<{ key: string; row: SignVideoRow } | null | undefined>(undefined);
  const extraKeysId = extraKeys.join("\n");
  // The administrator sees every «شاهد الترجمة الإشارية» button, also those still without a video.
  const admin = useIsSiteAdminShared();
  const missing = onlyWhenSaved && !saved;

  useEffect(() => {
    if (!onlyWhenSaved) return;
    let cancelled = false;
    loadPublicSignVideos()
      .then((videos) => {
        if (cancelled) return;
        const found = findSlotVideo(videos, slotVideoKeys(pathname, text, extraKeysId ? extraKeysId.split("\n") : []), text, matchLabels);
        setSaved(found?.row.video_path ? { key: found.key, row: found.row } : null);
      })
      .catch((error) => {
        console.error("Sign-language video lookup failed", error);
        if (!cancelled) setSaved(null);
      });
    return () => {
      cancelled = true;
    };
  }, [onlyWhenSaved, pathname, text, extraKeysId, matchLabels]);

  async function open(event: MouseEvent<HTMLButtonElement>) {
    // The button sits on cards that open a page or flip when pressed: only the video opens.
    event.preventDefault();
    event.stopPropagation();
    if (loading) return;
    if (onlyWhenSaved && saved) {
      setViewer({ key: saved.key, row: saved.row, error: null });
      return;
    }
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

  // No saved video: nothing is shown. The hidden marker keeps the page-wide sign-language tools from
  // adding a second button for this text.
  if (missing && !admin) return <span hidden data-sign-language-ui="" data-sign-slot={normalizeSectionTitle(text)} />;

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
          {...(missing ? ADMIN_PREVIEW_PROPS : {})}
          className={cn(
            missing && "opacity-60",
            "inline-flex min-h-11 items-center gap-2 rounded-full bg-gold px-5 py-2.5 text-sm font-bold text-gold-foreground shadow-md ring-1 ring-gold/60 transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60",
            className,
          )}
        >
          <Hand className="size-4" aria-hidden="true" />
          <Play className="size-3.5 fill-current" aria-hidden="true" />
          {loading ? "جارٍ فتح الفيديو..." : "مشاهدة الفيديو"}
        </button>
      ) : (
        <SignLanguageButton label={name} data-sign-slot={normalizeSectionTitle(text)} {...(missing ? ADMIN_PREVIEW_PROPS : {})} onClick={(event) => void open(event)} aria-busy={loading} className={cn(className, missing && "opacity-60")} />
      )}
      {viewer && (
        <SignVideoViewer
          heading={name.startsWith("شرح") ? name : `شرح ${name}`}
          videos={viewer.row && viewer.key ? [{ key: viewer.key, title: viewer.row.label || text, videoPath: viewer.row.video_path, thumbnailPath: viewer.row.thumbnail_path }] : []}
          initialKey={viewer.key}
          emptyMessage={viewer.error ?? (admin ? ADMIN_EMPTY_MESSAGE : "فيديو لغة الإشارة غير متوفر حاليًا لهذا الجزء.")}
          onClose={() => setViewer(null)}
        />
      )}
    </>
  );
}
