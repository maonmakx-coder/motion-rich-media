import { useEffect, useState } from "react";
import { CircleHelp, LoaderCircle, PlayCircle, X } from "lucide-react";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";
import { ICON_TUTORIAL_PAGE, iconTutorialKey } from "@/lib/icon-tutorials";

type IconTutorialButtonProps = {
  tutorialId: string;
  label: string;
  className?: string;
};

export function IconTutorialButton({ tutorialId, label, className = "" }: IconTutorialButtonProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState(false);
  const [video, setVideo] = useState<SignVideoRow | null>(null);
  const [error, setError] = useState("");

  async function showTutorial() {
    setOpen(true);
    setError("");
    if (checked || loading) return;

    setLoading(true);
    try {
      const data = await getPublicSiteData();
      const saved = data.videos[iconTutorialKey(tutorialId)];
      setVideo(saved?.page === ICON_TUTORIAL_PAGE && saved.video_path ? saved : null);
      setChecked(true);
    } catch (loadError) {
      console.error("Icon tutorial lookup failed", loadError);
      setError("تعذر تحميل شرح هذه الأيقونة حاليًا. حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => void showTutorial()}
        className={className || "grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"}
        aria-label={`شرح الأيقونة: ${label}`}
        title={`شرح استخدام: ${label}`}
      >
        <CircleHelp className="size-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-3 sm:p-6"
          role="presentation"
          onClick={() => setOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="icon-tutorial-title"
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-border bg-background p-4 shadow-2xl sm:p-6"
            onClick={(event) => event.stopPropagation()}
            dir="rtl"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-gold">دليل استخدام الموقع بلغة الإشارة</p>
                <h2 id="icon-tutorial-title" className="mt-1 text-lg font-bold text-foreground">شرح: {label}</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق شرح الأيقونة" className="grid size-10 shrink-0 place-items-center rounded-full border border-border text-foreground hover:bg-muted">
                <X className="size-5" />
              </button>
            </div>

            {loading ? (
              <div className="flex min-h-48 items-center justify-center gap-3 text-muted-foreground">
                <LoaderCircle className="size-5 animate-spin" />
                جارٍ تحميل الفيديو التعليمي...
              </div>
            ) : error ? (
              <p role="status" className="rounded-xl bg-muted p-5 text-sm text-foreground">{error}</p>
            ) : video?.video_path ? (
              <div className="space-y-3">
                <video
                  key={video.video_path}
                  src={mediaUrl("sign-videos", video.video_path)}
                  poster={video.thumbnail_path ? mediaUrl("site-media", video.thumbnail_path) : undefined}
                  controls
                  playsInline
                  preload="metadata"
                  className="aspect-video max-h-[70vh] w-full rounded-xl bg-black"
                >
                  عذرًا، متصفحك لا يدعم تشغيل الفيديو.
                </video>
                <h3 className="font-bold text-foreground">{video.label}</h3>
                {video.description && <p className="whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{video.description}</p>}
                <p className="text-xs text-muted-foreground">شرح بلغة الإشارة المصرية</p>
              </div>
            ) : (
              <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/40 p-6 text-center">
                <PlayCircle className="size-10 text-gold" />
                <p className="mt-3 font-semibold text-foreground">لم تتم إضافة فيديو لهذه الأيقونة بعد</p>
                <p className="mt-1 max-w-md text-sm leading-6 text-muted-foreground">سيظهر هنا الفيديو التعليمي فور ربطه بالأيقونة من قسم «إدارة المحتوى» في لوحة المسؤول.</p>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
