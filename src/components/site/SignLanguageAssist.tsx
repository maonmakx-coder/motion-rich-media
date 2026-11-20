import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Hand, X } from "lucide-react";
import { useRouterState } from "@tanstack/react-router";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";

const TEXT_BLOCKS =
  "h1,h2,h3,h4,h5,h6,p,li,dt,dd,blockquote,figcaption,th,td,label,legend,summary,caption,a,span,strong,em,b,i,small,time,code,div,section,article,header,footer,button,input,select,textarea";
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
      const isControl = (element: HTMLElement) =>
        ["BUTTON", "INPUT", "SELECT", "TEXTAREA"].includes(element.tagName);
      const getElementLabel = (element: HTMLElement) => {
        if (["INPUT", "SELECT", "TEXTAREA"].includes(element.tagName)) {
          const associatedLabel = element.closest("label")?.textContent;
          return (associatedLabel || element.getAttribute("aria-label") || element.getAttribute("placeholder") || element.getAttribute("title") || "").replace(/\s+/g, " ").trim();
        }
        return (element.textContent || element.getAttribute("aria-label") || element.getAttribute("title") || "").replace(/\s+/g, " ").trim();
      };

      const blocks = Array.from(root.querySelectorAll<HTMLElement>(TEXT_BLOCKS)).filter((element) => {
        if (
          element.closest(
            "script,style,[aria-hidden='true'],[data-sign-language-action],[data-sign-language-toggle],[data-sign-language-panel],[data-sign-language-inline-video],[data-icon-tutorial-panel]",
          )
        ) {
          return false;
        }
        // Keep a control as one explainable target; skip nested spans/icons inside it.
        if (!isControl(element) && element.parentElement?.closest("button")) return false;
        if (element.matches('[aria-label^="شرح الأيقونة"]')) return false;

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
        return Boolean(getElementLabel(element));
      });

      const expectedVideoKeys = new Set<string>();
      blocks.forEach((element, index) => {
        const key = makeVideoKey(pathname, element.tagName, index);
        const override = content[key];
        const video = videos[key];

        if (
          override?.kind === "text" &&
          !isControl(element) &&
          element.children.length === 0 &&
          element.textContent !== override.value
        ) {
          element.textContent = override.value;
        }

        if (!video?.video_path) return;
        expectedVideoKeys.add(key);
        const existingAction = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-sign-language-action]"))
          .find((action) => action.dataset["signVideoKey"] === key);
        if (existingAction) return;

        const videoPath = video.video_path;
        const videoLabel = video.label || getElementLabel(element);
        const action = document.createElement("button");
        action.type = "button";
        action.dataset["signLanguageAction"] = "";
        action.dataset["signVideoKey"] = key;
        action.className = "my-1 inline-flex items-center gap-1 rounded-lg border border-primary/40 px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";
        action.textContent = "شاهد الفيديو";
        action.setAttribute("aria-label", `شاهد فيديو لغة الإشارة: ${videoLabel}`);
        action.addEventListener("click", () => {
          root.querySelectorAll("[data-sign-language-inline-video]").forEach((panel) => panel.remove());

          const panel = document.createElement("section");
          panel.dataset["signLanguageInlineVideo"] = "";
          panel.dir = "rtl";
          panel.className = "my-3 w-full rounded-2xl border border-border bg-card p-3 shadow-soft sm:p-4";

          const heading = document.createElement("div");
          heading.className = "mb-3 flex items-center justify-between gap-3";
          const title = document.createElement("h3");
          title.className = "text-sm font-bold text-foreground";
          title.textContent = videoLabel;

          const close = document.createElement("button");
          close.type = "button";
          close.className = "rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted";
          close.textContent = "إغلاق الفيديو";

          const player = document.createElement("video");
          player.src = mediaUrl("sign-videos", videoPath);
          player.controls = true;
          player.autoplay = true;
          player.playsInline = true;
          player.preload = "metadata";
          player.className = "aspect-video max-h-[60vh] w-full rounded-xl bg-black";

          close.addEventListener("click", () => {
            player.pause();
            panel.remove();
          });
          heading.append(title, close);
          panel.append(heading, player);

          const panelAnchor = action.parentElement === element ? element : action;
          panelAnchor.insertAdjacentElement("afterend", panel);
          void player.play().catch((error: unknown) => {
            console.warn("Browser prevented automatic playback; use the video play control.", error);
          });
        });

        // Keep the action on the same heading/text line when the target supports
        // inline content; otherwise place it immediately after that exact target.
        if (/^(H[1-6]|P|LI|TD|TH|FIGCAPTION)$/.test(element.tagName) && element.children.length === 0) {
          element.appendChild(action);
        } else {
          element.insertAdjacentElement("afterend", action);
        }
      });

      root.querySelectorAll<HTMLButtonElement>("[data-sign-language-action]").forEach((action) => {
        if (!expectedVideoKeys.has(action.dataset["signVideoKey"] || "")) action.remove();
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
  }, [pathname, content, videos]);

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

  const matchingPageVideos = Object.entries(videos).filter(
    ([key, video]) => Boolean(video.video_path) && (key.startsWith(`${pathname}:`) || video.page === pathname),
  );
  const pageVideos = pathname === "/sign-language" && matchingPageVideos.length === 0
    ? Object.entries(videos).filter(([, video]) => Boolean(video.video_path))
    : matchingPageVideos;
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
        data-sign-language-toggle=""
        onClick={async () => {
          if (open) {
            setOpen(false);
            setSelectedKey(null);
            return;
          }

          setSelectedKey(null);
          setOpen(true);
          try {
            const latest = await getPublicSiteData();
            setVideos(latest.videos);
            setContent(latest.content);
            const matches = Object.entries(latest.videos).filter(
              ([key, video]) => Boolean(video.video_path) && (key.startsWith(`${pathname}:`) || video.page === pathname),
            );
            const available = pathname === "/sign-language" && matches.length === 0
              ? Object.entries(latest.videos).filter(([, video]) => Boolean(video.video_path))
              : matches;
            if (available.length === 1) setSelectedKey(available[0]![0]);
          } catch (error) {
            console.error("Unable to refresh sign-language videos", error);
          }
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
                        {video.video_path ? "اضغط لمشاهدة الفيديو" : "الفيديو غير متاح حاليًا"}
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
