import { useState, type MouseEvent } from "react";
import { useRouterState } from "@tanstack/react-router";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { findSlotVideo, normalizeSectionTitle, slotVideoKeys } from "@/lib/sign-pages";
import { SignLanguageButton } from "@/components/site/SignLanguageButton";
import { SignVideoViewer } from "@/components/site/SignVideoViewer";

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
};

/**
 * A card's own «لغة الإشارة» button: always shown in the card, it plays the video linked to this
 * content, or says the video is not available yet.
 */
export function SignSlotButton({ text, label, extraKeys = [], matchLabels = false, className }: Props) {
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
      <SignLanguageButton label={name} data-sign-slot={normalizeSectionTitle(text)} onClick={(event) => void open(event)} aria-busy={loading} className={className} />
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
