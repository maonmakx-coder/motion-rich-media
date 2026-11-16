import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";

const TEXT_BLOCKS = "h1,h2,h3,h4,h5,h6,p,li,dt,dd,blockquote,figcaption,th,td";

function makeVideoKey(path: string, tag: string, index: number) {
  return `${path}:${tag.toLowerCase()}:${index}`;
}

/**
 * Adds a separate sign-language action to each readable text block on every route.
 * Keys are deterministic per route, element type and document order so the admin
 * can attach an individual MP4 in the sign_videos table.
 */
export function SignLanguageAssist() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [videos, setVideos] = useState<Record<string, SignVideoRow>>({});
  const [content, setContent] = useState<Record<string, { kind: string; value: string }>>({});
  const [activeKey, setActiveKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getPublicSiteData()
      .then((data) => {
        if (!cancelled) { setVideos(data.videos); setContent(data.content); }
      })
      .catch((error) => console.error("Unable to load sign-language videos", error));
    return () => { cancelled = true; };
  }, [pathname]);

  useEffect(() => {
    const root = document.getElementById("main");
    if (!root) return;

    root.querySelectorAll<HTMLButtonElement>("[data-sign-language-action]").forEach((button) => button.remove());

    const blocks = Array.from(root.querySelectorAll<HTMLElement>(TEXT_BLOCKS))
      .filter((element) => {
        if (element.closest("button,script,style,textarea,input,select,[data-sign-language-action]")) return false;
        return (element.textContent ?? "").replace(/\s+/g, " ").trim().length > 0;
      });

    blocks.forEach((element, index) => {
      const key = makeVideoKey(pathname, element.tagName, index);
      const override = content[key];
      if (override?.kind === "text" && element.children.length === 0) element.textContent = override.value;
      const action = document.createElement("button");
      action.type = "button";
      action.dataset.signLanguageAction = "true";
      action.className = "inline-flex align-middle items-center justify-center mx-2 rounded-full border border-gold/70 bg-gold/15 px-2 py-1 text-xs font-semibold text-primary hover:bg-gold/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
      action.setAttribute("aria-label", `شرح بلغة الإشارة: ${(element.textContent ?? "").trim().slice(0, 100)}`);
      action.title = `شرح هذا النص بلغة الإشارة · ${key}`;
      action.textContent = "▶ لغة الإشارة";
      action.addEventListener("click", () => setActiveKey(key));
      const link = element.closest("a");
      if (link) link.after(action);
      else element.append(action);
    });

    return () => {
      root.querySelectorAll("[data-sign-language-action]").forEach((button) => button.remove());
    };
  }, [pathname, content]);

  const activeVideo = activeKey ? videos[activeKey] : undefined;
  const videoUrl = activeVideo?.video_path ? mediaUrl("sign-videos", activeVideo.video_path) : null;
  const downloadUrl = activeVideo?.video_path
    ? mediaUrl("sign-videos", activeVideo.video_path, { download: activeVideo.file_name || "sign-language.mp4" })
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
          <h2 id="sign-language-title" className="text-lg font-bold text-foreground">شرح النص بلغة الإشارة</h2>
          <button type="button" onClick={() => setActiveKey(null)} className="rounded-lg px-3 py-2 text-foreground hover:bg-muted" aria-label="إغلاق">✕</button>
        </div>
        {videoUrl ? (
          <>
            <video key={videoUrl} src={videoUrl} controls autoPlay playsInline preload="metadata" className="max-h-[65vh] w-full rounded-xl bg-black">
              عذرًا، متصفحك لا يدعم تشغيل الفيديو.
            </video>
            {downloadUrl && (
              <a href={downloadUrl} className="mt-4 inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
                تنزيل الفيديو
              </a>
            )}
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-muted/50 p-8 text-center">
            <p className="font-semibold text-foreground">فيديو لغة الإشارة غير متوفر حاليًا</p>
            <p className="mt-2 text-sm text-muted-foreground">يمكن للأدمن إضافة فيديو MP4 مستقل لهذا النص من لوحة الإدارة.</p>
          </div>
        )}
      </section>
    </div>
  ) : null;
}
