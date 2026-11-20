import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Hand, X } from "lucide-react";
import { useRouterState } from "@tanstack/react-router";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";

const TEXT_BLOCKS =
  "h1,h2,h3,h4,h5,h6,p,li,dt,dd,blockquote,figcaption,th,td,label,legend,summary,caption,a,span,strong,em,b,i,small,time,code,div,section,article,header,footer";
const SEMANTIC_TEXT_BLOCKS =
  "h1,h2,h3,h4,h5,h6,p,li,dt,dd,blockquote,figcaption,th,td,label,legend,summary,caption,a,span,strong,em,b,i,small,time,code";

function makeVideoKey(path: string, tag: string, index: number) {
  return `${path}:${tag.toLowerCase()}:${index}`;
}

export function SignLanguageAssist() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [videos, setVideos] = useState<Record<string, SignVideoRow>>({});
  const [content, setContent] = useState<Record<string, { kind: string; value: string }>>({});
  const [open, setOpen] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  // The panel is rendered inside the page (end of <main>), never over it.
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const main = document.getElementById("main");
    if (!main) return;
    const container = document.createElement("div");
    container.dataset["signLanguagePanel"] = "";
    main.appendChild(container);
    setHost(container);
    return () => {
      container.remove();
      setHost(null);
    };
  }, [open, pathname]);

  useEffect(() => {
    if (host && typeof host.scrollIntoView === "function") host.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [host]);

  useEffect(() => {
    let cancelled = false;
    setOpen(false);
    setSelectedKey(null);

    getPublicSiteData()
      .then((data) => {
        if (!cancelled) {
          setVideos(data.videos);
          setContent(data.content);
        }
      })
      .catch((error) => console.error("Unable to load sign-language videos", error));

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  // Preserve existing admin text overrides, but do not inject a separate button
  // into every text block. The sign-language control is rendered once below.
  useEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-site-content]");
    if (!root) return;

    // Remove any legacy inline controls left by an earlier client-side render.
    root.querySelectorAll("[data-sign-language-action]").forEach((button) => button.remove());

    const applyTextOverrides = () => {
      const blocks = Array.from(root.querySelectorAll<HTMLElement>(TEXT_BLOCKS)).filter((element) => {
        if (
          element.closest(
            "button,script,style,textarea,input,select,[aria-hidden='true']",
          )
        ) {
          return false;
        }

        const isLayoutContainer = /^(DIV|SECTION|ARTICLE|HEADER|FOOTER)$/.test(element.tagName);
        if (
          isLayoutContainer &&
          !Array.from(element.childNodes).some(
            (node) => node.nodeType === Node.TEXT_NODE && Boolean(node.textContent?.trim()),
          )
        ) {
          return false;
        }

        if (element.parentElement?.closest(SEMANTIC_TEXT_BLOCKS)) return false;
        return (element.textContent ?? "").replace(/\s+/g, " ").trim().length > 0;
      });

      blocks.forEach((element, index) => {
        const key = makeVideoKey(pathname, element.tagName, index);
        const override = content[key];
        if (
          override?.kind === "text" &&
          element.children.length === 0 &&
          element.textContent !== override.value
        ) {
          element.textContent = override.value;
        }
      });
    };

    applyTextOverrides();

    let frame = 0;
    const observer = new MutationObserver((records) => {
      const hasSiteChange = records.some((record) => {
        if (record.type === "characterData") return true;
        return [...record.addedNodes, ...record.removedNodes].some(
          (node) => node.nodeType === Node.TEXT_NODE || node.nodeType === Node.ELEMENT_NODE,
        );
      });

      if (!hasSiteChange) return;
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(applyTextOverrides);
    });

    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      root.querySelectorAll("[data-sign-language-action]").forEach((button) => button.remove());
    };
  }, [pathname, content]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setSelectedKey(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // The floating sign-language button is a global library entry, so always
  // show every saved video instead of filtering by the page currently open.
  const pageVideos = Object.entries(videos)
    .filter(([, video]) => Boolean(video.video_path))
    .sort(
      ([, left], [, right]) =>
        left.page.localeCompare(right.page, "ar") ||
        left.lesson.localeCompare(right.lesson, "ar") ||
        left.label.localeCompare(right.label, "ar"),
    );
  const selectedVideo = selectedKey ? videos[selectedKey] : undefined;
  const videoUrl = selectedVideo?.video_path
    ? mediaUrl("sign-videos", selectedVideo.video_path)
    : null;
  const downloadUrl = selectedVideo?.video_path
    ? mediaUrl("sign-videos", selectedVideo.video_path, {
        download: selectedVideo.file_name || "sign-language.mp4",
      })
    : null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSelectedKey(null);
          setOpen((value) => !value);
        }}
        aria-expanded={open}
        aria-controls={open ? "sign-language-panel" : undefined}
        className="fixed bottom-5 left-5 z-[70] inline-flex items-center gap-2 rounded-full border border-gold/70 bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-xl ring-1 ring-gold/20 transition hover:-translate-y-0.5 hover:bg-primary/90 hover:shadow-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
      >
        <Hand className="size-5" aria-hidden="true" />
        <span>لغة الإشارة</span>
      </button>

      {open && host && createPortal(
        <div className="mx-auto w-full max-w-5xl px-4 pb-24 pt-8" dir="rtl">
          <section
            id="sign-language-panel"
            aria-labelledby="sign-language-title"
            className="w-full rounded-2xl border border-border bg-card p-4 shadow-soft sm:p-6"
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 id="sign-language-title" className="text-lg font-bold text-foreground">
                  فيديوهات لغة الإشارة
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  اختر الشرح المطلوب لمشاهدته.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setSelectedKey(null);
                }}
                className="grid size-10 shrink-0 place-items-center rounded-full text-foreground transition hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                aria-label="إغلاق فيديوهات لغة الإشارة"
              >
                <X className="size-5" />
              </button>
            </div>

            {selectedVideo && videoUrl ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-foreground">
                    {selectedVideo.label || "شرح بلغة الإشارة"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSelectedKey(null)}
                    className="rounded-full border border-border px-3 py-2 text-sm font-semibold text-foreground transition hover:bg-muted"
                  >
                    كل الفيديوهات
                  </button>
                </div>
                <video
                  key={videoUrl}
                  src={videoUrl}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                  className="aspect-video max-h-[60vh] w-full rounded-xl bg-black"
                >
                  عذرًا، متصفحك لا يدعم تشغيل الفيديو.
                </video>
                {downloadUrl && (
                  <a
                    href={downloadUrl}
                    className="inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
                  >
                    تنزيل الفيديو
                  </a>
                )}
              </div>
            ) : pageVideos.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {pageVideos.map(([videoKey, video]) => (
                  <button
                    key={videoKey}
                    type="button"
                    disabled={!video.video_path}
                    onClick={() => setSelectedKey(videoKey)}
                    className="flex min-h-16 items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-right transition hover:border-gold/70 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-foreground">
                        {video.label || "شرح بلغة الإشارة"}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {video.page === "icon-tutorials" ? "شرح استخدام الموقع" : "فيديو لغة الإشارة"}
                      </span>
                    </span>
                    <Hand className="size-5 shrink-0 text-primary" aria-hidden="true" />
                  </button>
                ))}
              </div>
            ) : (
              <p role="status" className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
                <Hand className="size-4 shrink-0 text-primary" aria-hidden="true" />
                لا توجد فيديوهات لغة إشارة مضافة لهذه الصفحة حتى الآن.
              </p>
            )}
          </section>
        </div>,
        host,
      )}
    </>
  );
}
