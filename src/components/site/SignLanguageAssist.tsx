import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";

// Semantic text blocks plus inline text containers used by the current site.
// Nested matches are collapsed to their outer readable block to avoid duplicate controls.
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
  const [activeKey, setActiveKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setActiveKey(null);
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

  useEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-site-content]");
    if (!root) return;

    const addActions = () => {
      root.querySelectorAll("[data-sign-language-action]").forEach((button) => button.remove());

      const blocks = Array.from(root.querySelectorAll<HTMLElement>(TEXT_BLOCKS)).filter((element) => {
        if (
          element.closest(
            "button,script,style,textarea,input,select,[data-sign-language-action],[aria-hidden='true']",
          )
        ) {
          return false;
        }
        // Generic layout containers get a control only for their own direct text,
        // not merely because they contain paragraphs or headings.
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

        const action = document.createElement("button");
        action.type = "button";
        action.dataset.signLanguageAction = "true";
        action.className =
          "inline-flex align-middle items-center justify-center mx-2 my-1 rounded-full border border-gold/70 bg-gold/15 px-2 py-1 text-xs font-semibold text-primary hover:bg-gold/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
        action.setAttribute(
          "aria-label",
          `شرح النص بلغة الإشارة: ${(element.textContent ?? "").trim().slice(0, 100)}`,
        );
        action.title = `شرح هذا النص بلغة الإشارة · مفتاح الإدارة: ${key}`;
        action.textContent = "▶ لغة الإشارة";
        action.addEventListener("click", () => setActiveKey(key));
        if (element.tagName === "A") element.after(action);
        else element.append(action);
      });
    };

    addActions();

    // Route content can also change without navigation (tabs, accordions, loaded records).
    // Ignore our own added/removed action buttons to prevent an observer loop.
    let frame = 0;
    const observer = new MutationObserver((records) => {
      const hasSiteChange = records.some((record) => {
        if (record.type === "characterData") return true;
        return [...record.addedNodes, ...record.removedNodes].some((node) => {
          if (node.nodeType === Node.TEXT_NODE) return true;
          if (node.nodeType !== Node.ELEMENT_NODE) return false;
          const element = node as Element;
          return !element.matches("[data-sign-language-action]") &&
            !element.closest("[data-sign-language-action]");
        });
      });
      if (!hasSiteChange) return;
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(addActions);
    });

    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      root.querySelectorAll("[data-sign-language-action]").forEach((button) => button.remove());
    };
  }, [pathname, content]);

  useEffect(() => {
    if (!activeKey) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveKey(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeKey]);

  const activeVideo = activeKey ? videos[activeKey] : undefined;
  const videoUrl = activeVideo?.video_path
    ? mediaUrl("sign-videos", activeVideo.video_path)
    : null;
  const downloadUrl = activeVideo?.video_path
    ? mediaUrl("sign-videos", activeVideo.video_path, {
        download: activeVideo.file_name || "sign-language.mp4",
      })
    : null;

  return activeKey ? (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 sm:p-6"
      role="presentation"
      onClick={() => setActiveKey(null)}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="sign-language-title"
        className="w-full max-w-3xl rounded-2xl border border-border bg-background p-4 shadow-2xl sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="sign-language-title" className="text-lg font-bold text-foreground">
            شرح النص بلغة الإشارة
          </h2>
          <button
            type="button"
            onClick={() => setActiveKey(null)}
            className="rounded-lg px-3 py-2 text-foreground hover:bg-muted"
            aria-label="إغلاق"
          >
            ✕
          </button>
        </div>
        {videoUrl ? (
          <>
            <video
              key={videoUrl}
              src={videoUrl}
              controls
              autoPlay
              playsInline
              preload="metadata"
              className="max-h-[65vh] w-full rounded-xl bg-black"
            >
              عذرًا، متصفحك لا يدعم تشغيل الفيديو.
            </video>
            {downloadUrl && (
              <a
                href={downloadUrl}
                className="mt-4 inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                تنزيل الفيديو
              </a>
            )}
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-muted/50 p-8 text-center">
            <p className="font-semibold text-foreground">فيديو لغة الإشارة غير متوفر حاليًا</p>
            <p className="mt-2 text-sm text-muted-foreground">
              يمكن للأدمن رفع فيديو MP4 مستقل لهذا النص من لوحة الإدارة، باستخدام مفتاح الإدارة
              الظاهر عند تمرير المؤشر على زر لغة الإشارة.
            </p>
          </div>
        )}
      </section>
    </div>
  ) : null;
};
