import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleHelp, LoaderCircle, PlayCircle, X } from "lucide-react";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";
import { ICON_TUTORIAL_PAGE, iconTutorialKey } from "@/lib/icon-tutorials";

type IconTutorialButtonProps = {
  tutorialId: string;
  label: string;
  className?: string;
};

// Only one icon's sign-language video is open at a time.
const OPEN_EVENT = "icon-tutorial:open";

/**
 * Finds where the inline video goes: right after the nearest block that holds
 * the icon (a card body, a form row, the top toolbar row…). Inline wrappers,
 * flex rows and grid cells are skipped so the panel gets its own full-width
 * line inside the icon's own section instead of being squeezed into a row.
 */
export function findTutorialAnchor(button: HTMLElement): HTMLElement {
  let anchor: HTMLElement = button;
  while (anchor.parentElement && anchor.parentElement !== document.body) {
    const parent = anchor.parentElement;
    const display = window.getComputedStyle(parent).display;
    const inlineTag = /^(P|LABEL|SPAN|A|BUTTON|H[1-6]|LI|DT|DD|SUMMARY)$/.test(parent.tagName);
    if (inlineTag || display.startsWith("inline") || display.includes("flex") || display.includes("grid")) {
      anchor = parent;
      continue;
    }
    break;
  }
  return anchor;
}

export function IconTutorialButton({ tutorialId, label, className = "" }: IconTutorialButtonProps) {
  const instanceId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState(false);
  const [video, setVideo] = useState<SignVideoRow | null>(null);
  const [error, setError] = useState("");
  const open = host !== null;
  const panelId = `icon-tutorial-${instanceId.replace(/:/g, "")}`;

  function close() {
    setHost(null); // the cleanup effect below removes the inserted container
  }

  async function loadVideo() {
    if (checked || loading) return;
    setLoading(true);
    setError("");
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

  function toggle() {
    if (open) {
      close();
      return;
    }
    const button = buttonRef.current;
    if (!button) return;
    window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: instanceId }));
    const anchor = findTutorialAnchor(button);
    const container = document.createElement("div");
    container.dataset["iconTutorialPanel"] = tutorialId;
    // Full row in grid parents; normal block flow everywhere else.
    container.style.gridColumn = "1 / -1";
    container.style.width = "100%";
    anchor.insertAdjacentElement("afterend", container);
    setHost(container);
    void loadVideo();
  }

  // Close when another icon opens its video, and on Escape.
  useEffect(() => {
    if (!open) return;
    const onOtherOpen = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== instanceId) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener(OPEN_EVENT, onOtherOpen);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(OPEN_EVENT, onOtherOpen);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, instanceId]);

  // Bring the panel into view without jumping the page around.
  useEffect(() => {
    if (host && typeof host.scrollIntoView === "function") host.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [host]);

  // Remove the inserted container if the icon itself goes away.
  useEffect(() => () => host?.remove(), [host]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        className={className || "grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"}
        aria-label={`شرح الأيقونة: ${label}`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={`شرح استخدام: ${label}`}
      >
        <CircleHelp className="size-4" aria-hidden="true" />
      </button>

      {host &&
        createPortal(
          <section
            id={panelId}
            dir="rtl"
            aria-label={`شرح بلغة الإشارة: ${label}`}
            className="my-3 w-full rounded-2xl border border-border bg-card p-3 text-start text-foreground shadow-soft sm:p-4"
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-gold">شرح بلغة الإشارة</p>
                <h3 className="mt-0.5 text-sm font-bold text-foreground sm:text-base">{label}</h3>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="إغلاق شرح الأيقونة"
                className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            {loading ? (
              <p className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                جارٍ تحميل الفيديو...
              </p>
            ) : error ? (
              <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm text-foreground">{error}</p>
            ) : video?.video_path ? (
              <div className="space-y-2">
                <div className="mx-auto w-full max-w-2xl overflow-hidden rounded-xl bg-black">
                  <video
                    key={video.video_path}
                    src={mediaUrl("sign-videos", video.video_path)}
                    poster={video.thumbnail_path ? mediaUrl("site-media", video.thumbnail_path) : undefined}
                    controls
                    playsInline
                    preload="metadata"
                    className="aspect-video max-h-[60vh] w-full"
                  >
                    عذرًا، متصفحك لا يدعم تشغيل الفيديو.
                  </video>
                </div>
                {video.label && video.label !== label && <p className="text-sm font-semibold text-foreground">{video.label}</p>}
                {video.description && <p className="whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{video.description}</p>}
              </div>
            ) : (
              <p role="status" className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
                <PlayCircle className="size-4 shrink-0 text-gold" aria-hidden="true" />
                لم تتم إضافة فيديو لهذه الأيقونة بعد.
              </p>
            )}
          </section>,
          host,
        )}
    </>
  );
}
