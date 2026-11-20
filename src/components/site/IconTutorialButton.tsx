import { useState } from "react";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { ICON_TUTORIAL_PAGE, iconTutorialKey } from "@/lib/icon-tutorials";
import { SignLanguageButton } from "@/components/site/SignLanguageButton";
import { SignVideoViewer } from "@/components/site/SignVideoViewer";

type IconTutorialButtonProps = {
  tutorialId: string;
  label: string;
  /** Only its positioning classes are kept: the button looks the same everywhere. */
  className?: string;
};

const POSITION_CLASS = /^(absolute|relative|-?translate-[xy]-.+|-?(left|right|top|bottom|inset)-.+|self-.+|order-.+|-?m[lrtbxy]?-.+)$/;

/** «لغة الإشارة» button for a tool of the site, showing the video saved for it in the admin panel. */
export function IconTutorialButton({ tutorialId, label, className = "" }: IconTutorialButtonProps) {
  const [loading, setLoading] = useState(false);
  const [viewer, setViewer] = useState<{ video: SignVideoRow | null; error: string | null } | null>(null);

  async function open() {
    if (loading) return;
    setLoading(true);
    try {
      const data = await getPublicSiteData();
      const saved = data.videos[iconTutorialKey(tutorialId)];
      setViewer({ video: saved?.page === ICON_TUTORIAL_PAGE && saved.video_path ? saved : null, error: null });
    } catch (loadError) {
      console.error("Icon tutorial lookup failed", loadError);
      setViewer({ video: null, error: "تعذر تحميل شرح هذا الجزء حاليًا. حاول مرة أخرى." });
    } finally {
      setLoading(false);
    }
  }

  const position = className.split(/\s+/).filter((name) => POSITION_CLASS.test(name)).join(" ");
  const video = viewer?.video;

  return (
    <>
      <SignLanguageButton label={`شرح ${label}`} onClick={() => void open()} aria-busy={loading} className={position} />
      {viewer && (
        <SignVideoViewer
          heading={label}
          videos={video ? [{ key: tutorialId, title: video.label || label, videoPath: video.video_path, thumbnailPath: video.thumbnail_path }] : []}
          initialKey={video ? tutorialId : null}
          emptyMessage={viewer.error ?? "لم يُضف فيديو شرح بلغة الإشارة لهذا الجزء بعد."}
          onClose={() => setViewer(null)}
        />
      )}
    </>
  );
}
