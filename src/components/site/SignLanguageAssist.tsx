import { useEffect, useState } from "react";
import { Hand } from "lucide-react";
import { Link, useRouterState } from "@tanstack/react-router";
import { getPublicSiteData } from "@/lib/site.functions";

const TEXT_BLOCKS =
  "h1,h2,h3,h4,h5,h6,p,li,dt,dd,blockquote,figcaption,th,td,label,legend,summary,caption,a,span,strong,em,b,i,small,time,code,div,section,article,header,footer";
const SEMANTIC_TEXT_BLOCKS =
  "h1,h2,h3,h4,h5,h6,p,li,dt,dd,blockquote,figcaption,th,td,label,legend,summary,caption,a,span,strong,em,b,i,small,time,code";

function makeVideoKey(path: string, tag: string, index: number) {
  return `${path}:${tag.toLowerCase()}:${index}`;
}

export function SignLanguageAssist() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [content, setContent] = useState<Record<string, { kind: string; value: string }>>({});

  useEffect(() => {
    let cancelled = false;
    getPublicSiteData()
      .then((data) => {
        if (!cancelled) setContent(data.content);
      })
      .catch((error) => console.error("Unable to load site content overrides", error));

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

  // The sign-language button opens the page with every saved sign-language video.
  if (pathname === "/sign-language") return null;

  return (
    <Link
      to="/sign-language"
      aria-label="فيديوهات لغة الإشارة"
      className="fixed bottom-5 left-5 z-[70] inline-flex items-center gap-2 rounded-full border border-gold/70 bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-xl ring-1 ring-gold/20 transition hover:-translate-y-0.5 hover:bg-primary/90 hover:shadow-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
    >
      <Hand className="size-5" aria-hidden="true" />
      <span>لغة الإشارة</span>
    </Link>
  );
}
