import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Hand, Link2, Play, X } from "lucide-react";
import { useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";
import {
  KIND_LABELS,
  linkableChain,
  matchTargets,
  pageTitle,
  videosForPage,
  type LinkableElement,
  type LinkableKind,
  type MatchedTarget,
  type PageVideo,
} from "@/lib/sign-pages";
import { isSiteAdmin } from "@/lib/sign-links-client";
import { SignLinkDialog } from "@/components/site/SignLinkDialog";

const TEXT_BLOCKS =
  "h1,h2,h3,h4,h5,h6,p,li,dt,dd,blockquote,figcaption,th,td,label,legend,summary,caption,a,span,strong,em,b,i,small,time,code,div,section,article,header,footer";
const SEMANTIC_TEXT_BLOCKS =
  "h1,h2,h3,h4,h5,h6,p,li,dt,dd,blockquote,figcaption,th,td,label,legend,summary,caption,a,span,strong,em,b,i,small,time,code";

function makeVideoKey(path: string, tag: string, index: number) {
  return `${path}:${tag.toLowerCase()}:${index}`;
}

function SignVideoPlayer({ video }: { video: PageVideo }) {
  const url = mediaUrl("sign-videos", video.row.video_path ?? "");
  const poster = video.row.thumbnail_path ? mediaUrl("site-media", video.row.thumbnail_path) : undefined;
  return (
    <video key={url} src={url} poster={poster} controls autoPlay playsInline preload="auto" className="aspect-video w-full rounded-xl bg-black object-contain">
      عذرًا، متصفحك لا يدعم تشغيل الفيديو.
    </video>
  );
}

function describe(video: PageVideo, page: PageVideo | null) {
  if (video === page) return "شرح الصفحة كاملة";
  if (video.target && video.phrase) return `كلمة أو عبارة: «${video.target}»`;
  if (video.target) return `${video.siteWide ? "في كل الموقع: " : ""}«${video.target}»`;
  return "فيديو لغة إشارة";
}

// ---------------------------------------------------------------------------------------------
// «لغة الإشارة» beside every element that has a linked video.

const INLINE_KINDS = new Set<LinkableKind>(["heading", "text", "item", "label", "cell"]);
const BLOCK_KINDS = new Set<LinkableKind>(["table", "form", "card"]);
const COMPACT_KINDS = new Set<LinkableKind>(["button", "link", "field", "cell", "label", "image", "item"]);

type Box = { x: number; y: number; w: number; h: number };
type Placed = { id: string; match: MatchedTarget; box: Box; compact: boolean; layer: number };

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

/** Where the button of one linked element goes (viewport coordinates), or null if hidden. */
function placeButton(match: MatchedTarget): Omit<Placed, "id" | "match"> | null {
  const { element, kind, video } = match;
  const rect = element.getBoundingClientRect();
  if (!rect.width && !rect.height) return null; // hidden
  if (rect.bottom < -120 || rect.top > window.innerHeight + 120) return null; // far off screen
  const compact = COMPACT_KINDS.has(kind) && !video.phrase;
  // Sizes of the two button styles (the labelled one fits «لغة الإشارة» or a short phrase).
  const w = video.phrase ? Math.min(176, 44 + (video.target?.length ?? 0) * 7) : compact ? 30 : 104;
  const h = compact ? 30 : 32;
  const layer = element.closest("header") ? 45 : 30;
  if (BLOCK_KINDS.has(kind) || (kind === "image" && rect.height > 120)) {
    return { box: { x: rect.left + 8, y: rect.top + 8, w, h }, compact, layer };
  }
  const line = INLINE_KINDS.has(kind) ? lastLineRect(element) ?? rect : rect;
  // Same line, right after the end of the text (its left side in Arabic); a round button when
  // the labelled one does not fit there.
  for (const [width, height, small] of [[w, h, compact], [30, 30, true]] as const) {
    if (line.left - 6 - width > 4) {
      return { box: { x: line.left - 6 - width, y: line.top + line.height / 2 - height / 2, w: width, h: height }, compact: small, layer };
    }
  }
  if (kind === "field" || kind === "button" || kind === "link") {
    return { box: { x: rect.left + 6, y: rect.top + rect.height / 2 - 15, w: 30, h: 30 }, compact: true, layer };
  }
  return { box: { x: line.right - w, y: line.bottom + 4, w, h }, compact, layer };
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

function placePopover(element: HTMLElement): CSSProperties {
  const box = element.getBoundingClientRect();
  const width = Math.min(420, window.innerWidth - 24);
  const height = (width * 9) / 16 + 64;
  let top = box.bottom + 8;
  if (top + height > window.innerHeight - 8 && box.top - height - 8 > 8) top = box.top - height - 8;
  top = Math.max(8, Math.min(top, window.innerHeight - height - 8));
  const left = Math.max(12, Math.min(box.right - width, window.innerWidth - width - 12));
  return { top, left, width };
}

function SignTargets({ targets, phrases, pathname }: { targets: PageVideo[]; phrases: PageVideo[]; pathname: string }) {
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [popover, setPopover] = useState<{ id: string; video: PageVideo; style: CSSProperties } | null>(null);
  const popoverRef = useRef(popover);
  popoverRef.current = popover;
  const returnFocus = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setPopover(null);
    const root = document.querySelector<HTMLElement>("[data-site-content]");
    if (!root || (targets.length === 0 && phrases.length === 0)) {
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
      const layout = (list: Placed[]) => JSON.stringify(list.map((p) => [p.id, Math.round(p.box.x), Math.round(p.box.y)]));
      setPlaced((previous) => (layout(previous) === layout(next) ? previous : next));
      const open = popoverRef.current;
      if (open) {
        const anchor = matches.find((match, index) => `${match.video.key}|${index}` === open.id);
        if (!anchor || !anchor.element.isConnected) setPopover(null);
        else setPopover({ ...open, style: placePopover(anchor.element) });
      }
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    const refresh = () => {
      stale = true;
      schedule();
    };
    measure();
    // Text changes: find the linked content again. Layout changes (style, class, size): re-measure.
    const observer = new MutationObserver((records) => {
      const textChanged = records.some((record) => record.type !== "attributes" || ["aria-label", "alt", "placeholder"].includes(record.attributeName ?? ""));
      if (textChanged) refresh();
      else schedule();
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["aria-label", "alt", "placeholder", "hidden", "class", "style"] });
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

  useEffect(() => {
    if (!popover) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPopover(null);
        returnFocus.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [popover]);

  function play(item: Placed, button: HTMLButtonElement) {
    returnFocus.current = button;
    setPopover({ id: item.id, video: item.match.video, style: placePopover(item.match.element) });
  }

  function close() {
    setPopover(null);
    returnFocus.current?.focus();
  }

  if (typeof document === "undefined" || (placed.length === 0 && !popover)) return null;
  return createPortal(
    <div data-sign-language-ui dir="rtl">
      {placed.map((item) => {
        const { video } = item.match;
        const name = `لغة الإشارة: شرح «${video.target}»`;
        return (
          <button
            key={item.id}
            type="button"
            onClick={(event) => play(item, event.currentTarget)}
            aria-label={name}
            title={name}
            aria-expanded={popover?.id === item.id}
            style={{ position: "fixed", zIndex: item.layer, top: item.box.y, left: item.box.x, width: item.box.w, height: item.box.h }}
            className={
              item.compact
                ? "grid place-items-center rounded-full border-2 border-white bg-gold text-gold-foreground shadow-md ring-1 ring-gold/50 transition hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                : "inline-flex h-8 items-center justify-center gap-1.5 overflow-hidden whitespace-nowrap rounded-full border-2 border-white bg-gold px-2.5 text-xs font-bold text-gold-foreground shadow-md ring-1 ring-gold/50 transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            }
          >
            <Hand className={item.compact ? "size-4" : "size-4 shrink-0"} aria-hidden="true" />
            {!item.compact && <span className="truncate">{video.phrase ? video.target : "لغة الإشارة"}</span>}
          </button>
        );
      })}
      {popover && (
        <div role="dialog" aria-label={`فيديو لغة الإشارة: ${popover.video.title}`} style={{ position: "fixed", zIndex: 65, ...popover.style }} className="space-y-2 rounded-2xl border border-border bg-card p-3 shadow-2xl">
          <div className="flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-foreground"><Hand className="size-4 shrink-0 text-gold" aria-hidden="true" /><span className="truncate">{popover.video.title}</span></p>
            <button type="button" onClick={close} aria-label="إغلاق الفيديو" autoFocus className="grid size-8 shrink-0 place-items-center rounded-full text-foreground hover:bg-muted">
              <X className="size-4" />
            </button>
          </div>
          <SignVideoPlayer video={popover.video} />
        </div>
      )}
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------------------------
// Admin only: click any element of the page to link a library video to it.

function LinkModeLayer({ paused, onPick, onExit }: { paused: boolean; onPick: (chain: LinkableElement[]) => void; onExit: () => void }) {
  const [hover, setHover] = useState<{ rect: DOMRect; label: string } | null>(null);

  useEffect(() => {
    if (paused) {
      setHover(null);
      return;
    }
    const chainFor = (target: EventTarget | null) =>
      target instanceof Element && !target.closest("[data-sign-language-ui]") && target.closest("[data-site-content]") ? linkableChain(target) : [];
    const onMove = (event: PointerEvent) => {
      const first = chainFor(event.target)[0];
      setHover(first ? { rect: first.element.getBoundingClientRect(), label: `${KIND_LABELS[first.kind]}: ${first.text}` } : null);
    };
    const block = (event: Event) => {
      if (chainFor(event.target).length) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const onClick = (event: MouseEvent) => {
      const chain = chainFor(event.target);
      if (!chain.length) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      onPick(chain);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onExit();
    };
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("pointerdown", block, true);
    document.addEventListener("mousedown", block, true);
    document.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerdown", block, true);
      document.removeEventListener("mousedown", block, true);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [paused, onPick, onExit]);

  return createPortal(
    <div data-sign-language-ui dir="rtl">
      <div role="status" className="fixed inset-x-0 top-0 z-[80] flex flex-wrap items-center justify-center gap-3 bg-primary px-4 py-2 text-center text-sm font-semibold text-primary-foreground shadow-lg">
        <Link2 className="size-4" aria-hidden="true" />
        وضع ربط الفيديوهات: اضغط على أي عنوان أو نص أو زر أو خانة أو جدول أو بطاقة لربط فيديو لغة إشارة به.
        <button type="button" onClick={onExit} className="rounded-full bg-gold px-3 py-1 text-xs font-bold text-gold-foreground">إنهاء الربط</button>
      </div>
      {hover && (
        <div className="pointer-events-none fixed z-[79] rounded-md bg-gold/10 outline outline-2 outline-gold" style={{ top: hover.rect.top - 3, left: hover.rect.left - 3, width: hover.rect.width + 6, height: hover.rect.height + 6 }}>
          <span className="absolute -top-6 right-0 max-w-[18rem] truncate rounded bg-gold px-2 py-0.5 text-xs font-bold text-gold-foreground">{hover.label}</span>
        </div>
      )}
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------------------------

export function SignLanguageAssist() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [videos, setVideos] = useState<Record<string, SignVideoRow>>({});
  const [content, setContent] = useState<Record<string, { kind: string; value: string }>>({});
  const [open, setOpen] = useState(false);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [dockWidth, setDockWidth] = useState(0);
  const [admin, setAdmin] = useState(false);
  const [linkMode, setLinkMode] = useState(false);
  const [linkChain, setLinkChain] = useState<LinkableElement[] | null>(null);
  const [notice, setNotice] = useState("");
  const [onPage, setOnPage] = useState<Set<string> | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const loadVideos = useCallback(async () => {
    const data = await getPublicSiteData();
    setVideos(data.videos);
    setContent(data.content);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setOpen(false);
    setPlayingKey(null);
    setLinkChain(null);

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

  // The linking tools are shown to the site administrator only (every save is checked on the server).
  useEffect(() => {
    let live = true;
    const check = () => isSiteAdmin().then((value) => live && setAdmin(value)).catch(() => live && setAdmin(false));
    check();
    const { data } = supabase.auth.onAuthStateChange(() => void check());
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, [pathname]);

  useEffect(() => {
    if (!admin) setLinkMode(false);
  }, [admin]);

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
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setPlayingKey(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const found = useMemo(() => videosForPage(videos, pathname), [videos, pathname]);
  const playing = found.all.find((video) => video.key === playingKey) ?? null;
  const title = pageTitle(pathname);

  // For the administrator: which linked content is currently visible on the page.
  useEffect(() => {
    if (!open || !admin) {
      setOnPage(null);
      return;
    }
    const root = document.querySelector("[data-site-content]");
    setOnPage(root ? new Set(matchTargets(root, found.targets, found.phrases).map((match) => match.video.key)) : null);
  }, [open, admin, found]);

  function openWith(video: PageVideo | null) {
    setDockWidth(dockRef.current?.offsetWidth ?? 0);
    setOpen(true);
    setPlayingKey(video?.key ?? null);
  }

  function close() {
    setOpen(false);
    setPlayingKey(null);
  }

  const exitLinkMode = useCallback(() => setLinkMode(false), []);
  const pick = useCallback((chain: LinkableElement[]) => setLinkChain(chain), []);

  return (
    <>
      <div
        ref={dockRef}
        data-sign-language-ui
        dir="ltr"
        className="fixed left-0 top-[38%] z-[70] flex -translate-y-1/2 flex-col overflow-hidden rounded-r-2xl border border-l-0 border-gold/70 shadow-xl ring-1 ring-gold/20 sm:top-1/2 sm:flex-row"
      >
        <button
          type="button"
          dir="rtl"
          onClick={() => (open ? close() : openWith(found.primary))}
          aria-expanded={open}
          aria-controls={open ? "sign-language-panel" : undefined}
          className="flex w-16 flex-col items-center justify-center gap-0.5 sm:gap-1 bg-primary px-1.5 py-2.5 text-[11px] font-bold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-gold sm:w-[5.5rem] sm:px-2 sm:py-3 sm:text-sm"
        >
          <Hand className="size-5 sm:size-6" aria-hidden="true" />
          <span>لغة الإشارة</span>
        </button>
        {found.primary && (
          <button
            type="button"
            dir="rtl"
            onClick={() => openWith(found.primary)}
            aria-label={`شاهد الفيديو: شرح ${title} بلغة الإشارة`}
            className="flex w-16 flex-col items-center justify-center gap-0.5 sm:gap-1 bg-gold px-1.5 py-2.5 text-[11px] font-bold text-gold-foreground transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-primary sm:w-[5.5rem] sm:px-2 sm:py-3 sm:text-sm"
          >
            <Play className="size-5 fill-current sm:size-6" aria-hidden="true" />
            <span>شاهد الفيديو</span>
          </button>
        )}
        {admin && (
          <button
            type="button"
            dir="rtl"
            onClick={() => {
              setNotice("");
              setLinkMode((value) => !value);
            }}
            aria-pressed={linkMode}
            className="flex w-16 flex-col items-center justify-center gap-0.5 sm:gap-1 bg-card px-1.5 py-2.5 text-[11px] font-bold text-primary transition hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-primary sm:w-[5.5rem] sm:px-2 sm:py-3 sm:text-xs"
          >
            <Link2 className="size-5 sm:size-6" aria-hidden="true" />
            <span>{linkMode ? "إنهاء الربط" : "ربط الفيديوهات"}</span>
          </button>
        )}
      </div>

      {open && (
        <section
          ref={panelRef}
          id="sign-language-panel"
          data-sign-language-ui
          role="dialog"
          aria-labelledby="sign-language-title"
          tabIndex={-1}
          dir="rtl"
          style={{ ["--dock-width" as string]: `${dockWidth}px` }}
          className="fixed inset-x-2 bottom-2 z-[71] max-h-[45vh] overflow-y-auto rounded-2xl border border-border bg-card p-4 shadow-2xl focus:outline-none sm:inset-x-auto sm:bottom-auto sm:left-[calc(var(--dock-width)+0.75rem)] sm:top-1/2 sm:max-h-[85vh] sm:w-[26rem] sm:-translate-y-1/2"
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="sign-language-title" className="text-lg font-bold text-foreground">لغة الإشارة: {title}</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">شرح محتوى هذه الصفحة بلغة الإشارة المصرية</p>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="إغلاق فيديوهات لغة الإشارة"
              className="grid size-9 shrink-0 place-items-center rounded-full text-foreground transition hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
            >
              <X className="size-5" />
            </button>
          </div>

          {playing && (
            <div className="mb-4 space-y-2">
              <p className="text-sm font-bold text-foreground">{playing.title}</p>
              <SignVideoPlayer video={playing} />
            </div>
          )}

          {found.all.length > 0 ? (
            <>
              <h3 className="mb-2 text-sm font-bold text-muted-foreground">فيديوهات هذه الصفحة</h3>
              <ul className="space-y-2">
                {found.all.map((video) => (
                  <li key={video.key}>
                    <button
                      type="button"
                      onClick={() => setPlayingKey(video.key)}
                      aria-current={video.key === playingKey ? "true" : undefined}
                      className={video.key === playingKey ? "flex w-full items-center justify-between gap-3 rounded-xl border border-gold bg-gold/10 px-3 py-2.5 text-right" : "flex w-full items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5 text-right transition hover:border-gold/70 hover:bg-muted"}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground">{video.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">{describe(video, found.page)}</span>
                        {onPage && video.target && !onPage.has(video.key) && (
                          <span className="block text-xs font-semibold text-gold">غير ظاهر حاليًا في الصفحة (تغيّر النص؟) — الربط محفوظ</span>
                        )}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-xs font-bold text-gold-foreground">
                        <Hand className="size-3" aria-hidden="true" /> لغة الإشارة
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {(found.targets.length > 0 || found.phrases.length > 0) && (
                <p className="mt-3 text-xs text-muted-foreground">اضغط زر «لغة الإشارة» بجانب أي عنوان أو نص أو زر في الصفحة لمشاهدة شرحه.</p>
              )}
            </>
          ) : (
            <p role="status" className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
              <Hand className="size-4 shrink-0 text-primary" aria-hidden="true" />
              لم يُضف فيديو شرح بلغة الإشارة لهذه الصفحة بعد.
            </p>
          )}
        </section>
      )}

      <SignTargets targets={found.targets} phrases={found.phrases} pathname={pathname} />

      {admin && linkMode && <LinkModeLayer paused={Boolean(linkChain)} onPick={pick} onExit={exitLinkMode} />}
      {admin && linkChain && (
        <SignLinkDialog
          pathname={pathname}
          chain={linkChain.map(({ kind, text }) => ({ kind, text }))}
          videos={videos}
          onClose={() => setLinkChain(null)}
          onChanged={async (message) => {
            setNotice(message);
            await loadVideos().catch((error) => console.error("Unable to reload sign-language videos", error));
          }}
        />
      )}
      {admin && notice && (
        <p data-sign-language-ui role="status" dir="rtl" className="fixed bottom-4 left-1/2 z-[85] -translate-x-1/2 rounded-full bg-success px-4 py-2 text-sm font-bold text-white shadow-lg">
          {notice}
          <button type="button" onClick={() => setNotice("")} aria-label="إخفاء الرسالة" className="mr-2 align-middle"><X className="inline size-4" /></button>
        </p>
      )}
    </>
  );
}
