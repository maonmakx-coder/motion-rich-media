import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Hand } from "lucide-react";
import { useRouterState } from "@tanstack/react-router";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { matchTargets, pageWindow, videosForPage, type LinkableKind, type MatchedTarget, type PageVideo } from "@/lib/sign-pages";
import { SIGN_BUTTON_SIZE, SignLanguageButton } from "@/components/site/SignLanguageButton";
import { SignVideoViewer, type ViewerVideo } from "@/components/site/SignVideoViewer";

const TEXT_BLOCKS =
  "h1,h2,h3,h4,h5,h6,p,li,dt,dd,blockquote,figcaption,th,td,label,legend,summary,caption,a,span,strong,em,b,i,small,time,code,div,section,article,header,footer";
const SEMANTIC_TEXT_BLOCKS =
  "h1,h2,h3,h4,h5,h6,p,li,dt,dd,blockquote,figcaption,th,td,label,legend,summary,caption,a,span,strong,em,b,i,small,time,code";

function makeVideoKey(path: string, tag: string, index: number) {
  return `${path}:${tag.toLowerCase()}:${index}`;
}

function toViewer(video: PageVideo): ViewerVideo {
  return { key: video.key, title: video.title, videoPath: video.row.video_path, thumbnailPath: video.row.thumbnail_path };
}

type ViewerState = { heading: string; videos: ViewerVideo[]; initialKey: string | null; emptyMessage?: string; description?: string; eyebrow?: string };

// ---------------------------------------------------------------------------------------------
// The small «لغة الإشارة» button beside every element that has a linked video.

const INLINE_KINDS = new Set<LinkableKind>(["heading", "text", "item", "label", "cell"]);
const BLOCK_KINDS = new Set<LinkableKind>(["table", "form", "card"]);
const DIALOGS = "[role='dialog'],[aria-modal='true'],[data-radix-popper-content-wrapper]";

type Box = { x: number; y: number; w: number; h: number };
type Placed = { id: string; match: MatchedTarget; box: Box; layer: number; inDialog: boolean };

/** The last line of an element's own text (not of a dropdown or field inside it). */
function lastLineRect(element: HTMLElement): DOMRect | null {
  try {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let last: Node | null = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.textContent?.trim() && !node.parentElement?.closest("select,option,textarea,[data-sign-language-ui]")) last = node;
    }
    if (!last) return null;
    const range = document.createRange();
    range.selectNodeContents(last);
    const rects = range.getClientRects();
    const line = rects.length ? rects[rects.length - 1] : null;
    return line && line.width ? line : null;
  } catch {
    return null; // no layout information available
  }
}

const CONTENT = "a,button,input,select,textarea,label,[role='button'],[role='link'],h1,h2,h3,h4,h5,h6,p,li,td,th,img";

/** How much of another control or text of the page a button at `box` would cover (0: none). */
function coverage(box: Box, element: HTMLElement) {
  if (typeof document.elementsFromPoint !== "function") return 0;
  let covered = 0;
  const points = [
    [box.x + box.w / 2, box.y + box.h / 2],
    [box.x + 3, box.y + 3],
    [box.x + box.w - 3, box.y + 3],
    [box.x + 3, box.y + box.h - 3],
    [box.x + box.w - 3, box.y + box.h - 3],
  ];
  for (const [x, y] of points) {
    if (x! < 0 || y! < 0 || x! > window.innerWidth || y! > window.innerHeight) continue;
    const hit = document.elementsFromPoint(x!, y!).find((node) => !node.closest("[data-sign-language-ui]"));
    const other = hit?.closest(CONTENT);
    if (other && other !== element && !other.contains(element) && !element.contains(other)) covered++;
  }
  return covered;
}

/** Where the button of one linked element goes (viewport coordinates), or null if hidden. */
function placeButton(match: MatchedTarget): Omit<Placed, "id" | "match"> | null {
  const { element, kind } = match;
  const rect = element.getBoundingClientRect();
  if (!rect.width && !rect.height) return null; // hidden
  if (rect.bottom < -120 || rect.top > window.innerHeight + 120) return null; // far off screen
  const { width: w, height: h } = SIGN_BUTTON_SIZE;
  const inDialog = Boolean(element.closest(DIALOGS));
  // Above the reading-tools bar and the sticky header for their own elements; under them otherwise.
  const layer = inDialog ? 60 : element.closest("header,[role='toolbar']") ? 55 : 30;
  if (BLOCK_KINDS.has(kind) || (kind === "image" && rect.height > 120)) {
    return { box: { x: rect.left + 8, y: rect.top + 8, w, h }, layer, inDialog };
  }
  const line = INLINE_KINDS.has(kind) ? lastLineRect(element) ?? rect : rect;
  const middle = line.top + line.height / 2 - h / 2;
  // Beside the end of the text or control (its left side in Arabic), else on its other side,
  // else under or over it — the first place that does not cover something else on the page.
  const candidates: Box[] = [
    { x: line.left - 6 - w, y: middle, w, h },
    ...(INLINE_KINDS.has(kind) ? [] : [{ x: rect.right + 6, y: middle, w, h }]),
    { x: Math.min(Math.max(rect.left + rect.width / 2 - w / 2, 4), window.innerWidth - w - 4), y: rect.bottom + 4, w, h },
    { x: Math.min(Math.max(rect.left + rect.width / 2 - w / 2, 4), window.innerWidth - w - 4), y: rect.top - h - 4, w, h },
  ].filter((box) => box.x >= 4 && box.x + w <= window.innerWidth - 4 && (box.y >= 4 || rect.top < 0) && box.y + h <= window.innerHeight - 4);
  // The first free place; when every place covers something, the one that covers the least.
  let best: { box: Box; covered: number } | null = null;
  for (const candidate of candidates) {
    const covered = coverage(candidate, element);
    if (covered === 0) return { box: candidate, layer, inDialog };
    if (!best || covered < best.covered) best = { box: candidate, covered };
  }
  return { box: best?.box ?? { x: rect.left + 4, y: rect.top + rect.height / 2 - h / 2, w, h }, layer, inDialog };
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w + 4 && b.x < a.x + a.w + 4 && a.y < b.y + b.h + 4 && b.y < a.y + a.h + 4;

/** Moves buttons that would cover each other: further along the line, or below when there is no room. */
function separate(items: Placed[]) {
  const done: Placed[] = [];
  for (const item of items) {
    const box = { ...item.box };
    for (let tries = 0; tries < 8; tries++) {
      const hit = done.find((other) => overlaps(box, other.box));
      if (!hit) break;
      const left = hit.box.x - box.w - 6;
      if (left > 4) box.x = left;
      else box.y = hit.box.y + hit.box.h + 6;
    }
    done.push({ ...item, box });
  }
  return done;
}

/** True for changes made by the sign-language tools themselves (they must not trigger a re-scan). */
function isOwnChange(record: MutationRecord) {
  const target = record.target instanceof Element ? record.target : record.target.parentElement;
  if (target?.closest("[data-sign-language-ui]")) return true;
  const nodes = [...record.addedNodes, ...record.removedNodes];
  return nodes.length > 0 && nodes.every((node) => node instanceof Element && node.matches("[data-sign-language-ui],[data-sign-language-ui] *"));
}

function SignTargets({ targets, phrases, pathname, onOpen }: { targets: PageVideo[]; phrases: PageVideo[]; pathname: string; onOpen: (video: PageVideo) => void }) {
  const [placed, setPlaced] = useState<Placed[]>([]);

  useEffect(() => {
    const root = document.body;
    if (targets.length === 0 && phrases.length === 0) {
      setPlaced([]);
      return;
    }
    let matches: MatchedTarget[] = [];
    let frame = 0;
    let stale = true;
    const measure = () => {
      frame = 0;
      if (stale) {
        matches = matchTargets(root, targets, phrases);
        stale = false;
      }
      const next = separate(
        matches.flatMap((match, index) => {
          const spot = placeButton(match);
          return spot ? [{ id: `${match.video.key}|${index}`, match, ...spot }] : [];
        }),
      );
      const layout = (list: Placed[]) => JSON.stringify(list.map((p) => [p.id, Math.round(p.box.x), Math.round(p.box.y), p.layer]));
      setPlaced((previous) => (layout(previous) === layout(next) ? previous : next));
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    const refresh = () => {
      stale = true;
      schedule();
    };
    measure();
    // Text changes (pages, menus, windows that open): find the linked content again.
    // Layout changes (style, class, size): re-measure only.
    const observer = new MutationObserver((records) => {
      const relevant = records.filter((record) => !isOwnChange(record));
      if (relevant.length === 0) return;
      if (relevant.some((record) => record.type !== "attributes" || ["aria-label", "alt", "placeholder", "aria-hidden"].includes(record.attributeName ?? ""))) refresh();
      else schedule();
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["aria-label", "alt", "placeholder", "aria-hidden", "hidden", "class", "style"] });
    const resizes = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    resizes?.observe(root);
    window.addEventListener("scroll", schedule, { passive: true, capture: true });
    window.addEventListener("resize", schedule);
    const timer = window.setInterval(refresh, 1000); // e.g. layout settling after images load
    return () => {
      observer.disconnect();
      resizes?.disconnect();
      window.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
      window.clearInterval(timer);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [targets, phrases, pathname]);

  if (typeof document === "undefined" || placed.length === 0) return null;
  const render = (item: Placed) => (
    <SignLanguageButton
      key={item.id}
      label={`شرح «${item.match.video.target}»`}
      onClick={() => onOpen(item.match.video)}
      // Inside a site window (search, file preview…), keep the window open when the button is pressed.
      onPointerDown={item.inDialog ? (event) => event.nativeEvent.stopImmediatePropagation() : undefined}
      style={{ position: "fixed", zIndex: item.layer, top: item.box.y, left: item.box.x, pointerEvents: "auto" }}
    />
  );
  const pageItems = placed.filter((item) => !item.inDialog);
  const windowItems = placed.filter((item) => item.inDialog);
  return (
    <>
      {pageItems.length > 0 && createPortal(<div data-sign-language-ui dir="rtl">{pageItems.map(render)}</div>, document.body)}
      {/* Its own layer, added after a window opens, so the window does not hide it from screen readers. */}
      {windowItems.length > 0 && createPortal(<div data-sign-language-ui dir="rtl">{windowItems.map(render)}</div>, document.body)}
    </>
  );
}

// ---------------------------------------------------------------------------------------------

export function SignLanguageAssist() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [videos, setVideos] = useState<Record<string, SignVideoRow>>({});
  const [content, setContent] = useState<Record<string, { kind: string; value: string }>>({});
  const [viewer, setViewer] = useState<ViewerState | null>(null);

  useEffect(() => {
    let cancelled = false;
    setViewer(null);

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
      // While the page is shown in English («الترجمة»), the Arabic text overrides wait.
      if (document.documentElement.dataset["pageLang"] === "en") return;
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

  const found = useMemo(() => videosForPage(videos, pathname), [videos, pathname]);
  const pageLabel = pageWindow(pathname).label;

  // The window of the current page: its own title and description, and its explanation video.
  function openPage() {
    const info = pageWindow(pathname);
    setViewer({
      heading: info.heading,
      description: info.description,
      eyebrow: "",
      videos: found.all.map(toViewer),
      initialKey: found.primary?.key ?? null,
      emptyMessage: "لم يُضف فيديو شرح لهذا القسم بعد.",
    });
  }

  function openElement(video: PageVideo) {
    setViewer({ heading: video.title, videos: [toViewer(video)], initialKey: video.key });
  }

  return (
    <>
      {/* The one «لغة الإشارة» button of the site: fixed on every page (small, blue, rounded, gold
          edge so it stays clear on any background); it opens the current page's explanation window. */}
      <div data-sign-language-ui className="fixed left-0 top-[38%] z-[70] -translate-y-1/2 overflow-hidden rounded-r-xl border-2 border-l-0 border-gold shadow-lg shadow-black/25 print:hidden sm:top-1/2">
        <button
          type="button"
          dir="rtl"
          onClick={() => (viewer ? setViewer(null) : openPage())}
          aria-haspopup="dialog"
          aria-expanded={Boolean(viewer)}
          aria-label="لغة الإشارة"
          aria-describedby="sign-tab-page"
          className="flex w-11 flex-col items-center justify-center gap-0.5 bg-primary px-1 py-1.5 text-[10px] font-bold leading-tight text-primary-foreground transition hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-gold sm:w-[3.25rem] sm:py-2 sm:text-[11px]"
        >
          <Hand className="size-4" aria-hidden="true" />
          <span className="text-center">لغة الإشارة</span>
          {/* The current page or department, under «لغة الإشارة»; it follows the page automatically. */}
          <span id="sign-tab-page" data-testid="sign-tab-page" className="mt-1 block w-full border-t border-gold/60 pt-1 text-center text-gold dark:text-primary-foreground">{pageLabel}</span>
        </button>
      </div>

      <SignTargets targets={found.targets} phrases={found.phrases} pathname={pathname} onOpen={openElement} />

      {viewer && <SignVideoViewer {...viewer} onClose={() => setViewer(null)} />}
    </>
  );
}
