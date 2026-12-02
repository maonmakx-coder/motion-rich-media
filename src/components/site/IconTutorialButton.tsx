import { useEffect, useState } from "react";
import type { SignVideoRow } from "@/lib/site.functions";
import { loadPublicSignVideos } from "@/lib/public-sign-videos";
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

/**
 * «شاهد الفيديو» button for a tool of the site. It appears only when the admin saved a video for
 * this tool (no button and no empty space otherwise).
 */
export function IconTutorialButton({ tutorialId, label, className = "" }: IconTutorialButtonProps) {
  const [video, setVideo] = useState<SignVideoRow | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let live = true;
    loadPublicSignVideos()
      .then((videos) => {
        const saved = videos[iconTutorialKey(tutorialId)];
        if (live) setVideo(saved?.page === ICON_TUTORIAL_PAGE && saved.video_path ? saved : null);
      })
      .catch((loadError) => console.error("Icon tutorial lookup failed", loadError));
    return () => {
      live = false;
    };
  }, [tutorialId]);

  if (!video) return null;
  const position = className.split(/\s+/).filter((name) => POSITION_CLASS.test(name)).join(" ");

  return (
    <>
      <SignLanguageButton label={`شرح ${label}`} onClick={() => setOpen(true)} className={position} />
      {open && (
        <SignVideoViewer
          heading={label}
          videos={[{ key: tutorialId, title: video.label || label, videoPath: video.video_path, thumbnailPath: video.thumbnail_path }]}
          initialKey={tutorialId}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
