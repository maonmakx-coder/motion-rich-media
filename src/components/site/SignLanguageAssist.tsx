import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Hand, Play, X } from "lucide-react";
import { useRouterState } from "@tanstack/react-router";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";
import { findSectionHeadings, pageTitle, videosForPage, type PageVideo } from "@/lib/sign-pages";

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

/** Where the end of a heading's text is on the page (document coordinates), or null if hidden. */
function headingTextBox(element: HTMLElement) {
  const box = element.getBoundingClientRect();
  if (!box.width && !box.height) return null;
  let line: DOMRect | null = null;
  try {
    const range = document.createRange();
    range.selectNodeContents(element);
    const rects = range.getClientRects();
    const last = rects.length ? rects[rects.length - 1] : null;
    if (last && last.width) line = last;
  } catch {
    /* Range geometry is not available */
  }
  const rect = line ?? box;
  return { top: rect.top + window.scrollY, bottom: rect.bottom + window.scrollY, left: rect.left + window.scrollX, right: rect.right + window.scrollX, height: rect.height };
}

type Anchor = { video: PageVideo; style: { top: number; left: number; transform: string } };

const WATCH_BUTTON_WIDTH = 124;

/** «شاهد الفيديو» right beside the heading of every section that has a saved video. */
function SectionWatchButtons({ sections, pathname }: { sections: PageVideo[]; pathname: string }) {
  const [anchors, setAnchors] = useState<Anchor[]>([]);
  const [popover, setPopover] = useState<{ video: PageVideo; top: number; left: number; width: number } | null>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setPopover(null);
    const main = document.getElementById("main");
    if (!main || sections.length === 0) {
      setAnchors([]);
      return;
    }
    const bySection = new Map(sections.map((video) => [video.section, video]));
    let frame = 0;
    const measure = () => {
      frame = 0;
      const next = findSectionHeadings(main).flatMap(({ element, title }): Anchor[] => {
        const video = bySection.get(title);
        const box = video ? headingTextBox(element) : null;
        if (!video || !box) return [];
        // Beside the end of the heading text (its left side in Arabic); under it when there is no room.
        const beside = box.left - 8 - WATCH_BUTTON_WIDTH > window.scrollX + 8;
        return [{
          video,
          style: beside
            ? { top: box.top + box.height / 2, left: box.left - 8, transform: "translate(-100%, -50%)" }
            : { top: box.bottom + 6, left: box.right, transform: "translate(-100%, 0)" },
        }];
      });
      setAnchors((previous) => (JSON.stringify(previous.map((a) => [a.video.key, a.style])) === JSON.stringify(next.map((a) => [a.video.key, a.style])) ? previous : next));
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    measure();
    const observer = new MutationObserver(schedule);
    observer.observe(main, { childList: true, subtree: true, characterData: true });
    window.addEventListener("resize", schedule);
    // Headings can move after images load or entrance animations finish.
    const timer = window.setInterval(schedule, 1000);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.clearInterval(timer);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [sections, pathname]);

  useEffect(() => {
    if (!popover) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function close() {
    setPopover(null);
    returnFocus.current?.focus();
  }

  function play(anchor: Anchor, button: HTMLButtonElement) {
    returnFocus.current = button;
    const width = Math.min(420, window.innerWidth - 32);
    const rect = button.getBoundingClientRect();
    const minLeft = window.scrollX + 16;
    const maxLeft = window.scrollX + window.innerWidth - width - 16;
    const left = Math.max(minLeft, Math.min(rect.right + window.scrollX - width, maxLeft));
    setPopover({ video: anchor.video, top: rect.bottom + window.scrollY + 8, left, width });
  }

  if (typeof document === "undefined" || (anchors.length === 0 && !popover)) return null;
  return createPortal(
    <div data-sign-language-ui dir="rtl">
      {anchors.map((anchor) => (
        <button
          key={anchor.video.key}
          type="button"
          onClick={(event) => play(anchor, event.currentTarget)}
          aria-label={`شاهد فيديو شرح «${anchor.video.section}» بلغة الإشارة`}
          aria-expanded={popover?.video.key === anchor.video.key}
          style={{ position: "absolute", ...anchor.style }}
          className="z-30 inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border border-gold/70 bg-gold px-3 text-xs font-bold text-gold-foreground shadow-sm transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Play className="size-3.5 fill-current" aria-hidden="true" /> شاهد الفيديو
        </button>
      ))}
      {popover && (
        <div
          role="dialog"
          aria-label={`فيديو لغة الإشارة: ${popover.video.title}`}
          style={{ position: "absolute", top: popover.top, left: popover.left, width: popover.width }}
          className="z-[65] space-y-3 rounded-2xl border border-border bg-card p-3 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-sm font-bold text-foreground">{popover.video.title}</p>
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

export function SignLanguageAssist() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [videos, setVideos] = useState<Record<string, SignVideoRow>>({});
  const [content, setContent] = useState<Record<string, { kind: string; value: string }>>({});
  const [open, setOpen] = useState(false);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [dockWidth, setDockWidth] = useState(0);
  const dockRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let cancelled = false;
    setOpen(false);
    setPlayingKey(null);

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

  const found = videosForPage(videos, pathname);
  const playing = found.all.find((video) => video.key === playingKey) ?? null;
  const title = pageTitle(pathname);

  function openWith(video: PageVideo | null) {
    setDockWidth(dockRef.current?.offsetWidth ?? 0);
    setOpen(true);
    setPlayingKey(video?.key ?? null);
  }

  function close() {
    setOpen(false);
    setPlayingKey(null);
  }

  return (
    <>
      <div
        ref={dockRef}
        data-sign-language-ui
        dir="ltr"
        className="fixed left-0 top-1/2 z-[70] flex -translate-y-1/2 overflow-hidden rounded-r-2xl border border-l-0 border-gold/70 shadow-xl ring-1 ring-gold/20"
      >
        <button
          type="button"
          dir="rtl"
          onClick={() => (open ? close() : openWith(found.primary))}
          aria-expanded={open}
          aria-controls={open ? "sign-language-panel" : undefined}
          className="flex w-[4.75rem] flex-col items-center justify-center gap-1 bg-primary px-2 py-3 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-gold sm:w-[5.5rem] sm:text-sm"
        >
          <Hand className="size-6" aria-hidden="true" />
          <span>لغة الإشارة</span>
        </button>
        {found.primary && (
          <button
            type="button"
            dir="rtl"
            onClick={() => openWith(found.primary)}
            aria-label={`شاهد الفيديو: شرح ${title} بلغة الإشارة`}
            className="flex w-[4.75rem] flex-col items-center justify-center gap-1 bg-gold px-2 py-3 text-xs font-bold text-gold-foreground transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-primary sm:w-[5.5rem] sm:text-sm"
          >
            <Play className="size-6 fill-current" aria-hidden="true" />
            <span>شاهد الفيديو</span>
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
          className="fixed inset-x-2 top-[calc(50%+3rem)] z-[70] max-h-[calc(50vh-3.5rem)] overflow-y-auto rounded-2xl border border-border bg-card p-4 shadow-2xl focus:outline-none sm:inset-x-auto sm:left-[calc(var(--dock-width)+0.75rem)] sm:top-1/2 sm:max-h-[85vh] sm:w-[26rem] sm:-translate-y-1/2"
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
                        <span className="block truncate text-xs text-muted-foreground">
                          {video === found.page ? "شرح الصفحة كاملة" : video.section ? `القسم: ${video.section}` : "فيديو لغة إشارة"}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-xs font-bold text-gold-foreground">
                        <Play className="size-3 fill-current" aria-hidden="true" /> شاهد الفيديو
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {found.sections.length > 0 && (
                <p className="mt-3 text-xs text-muted-foreground">يمكنك أيضًا الضغط على «شاهد الفيديو» بجانب عنوان أي قسم في الصفحة لمشاهدة شرحه.</p>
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

      <SectionWatchButtons sections={found.sections} pathname={pathname} />
    </>
  );
}
