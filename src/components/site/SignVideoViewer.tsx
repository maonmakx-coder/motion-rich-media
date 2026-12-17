import { VideoFrame, toggleFullscreen } from "@/components/site/VideoFrame";
import { useEffect, useRef, useState } from "react";
import { Hand, Maximize, Pause, Play, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { createPortal } from "react-dom";
import { mediaUrl } from "@/lib/media";

export type ViewerVideo = { key: string; title: string; videoPath: string | null; thumbnailPath: string | null };

type Props = {
  heading: string;
  videos: ViewerVideo[];
  initialKey: string | null;
  emptyMessage?: string;
  /** Small label above the title; "لغة الإشارة" unless the video is something else (a lecture video). */
  eyebrow?: string;
  /** A short, simple description of what the window explains (shown under the title). */
  description?: string;
  onClose: () => void;
};

type FullscreenVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

/**
 * Sign-language video window: large, centred, responsive on phones and computers, keeping the
 * video's own proportions. Closing it returns the visitor to the same place on the same page.
 */
export function SignVideoViewer({ heading, videos, initialKey, emptyMessage = "لم يُضف فيديو شرح بلغة الإشارة لهذا الجزء بعد.", eyebrow = "لغة الإشارة", description, onClose }: Props) {
  const playable = videos.filter((video) => video.videoPath);
  // Nothing plays until chosen when there is no video for exactly this content.
  const [currentKey, setCurrentKey] = useState(initialKey);
  const [paused, setPaused] = useState(true);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const videoRef = useRef<FullscreenVideo>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const current = playable.find((video) => video.key === currentKey) ?? null;

  // Keep the page where it was: no scrolling behind the window, same position and focus after closing.
  useEffect(() => {
    const scroll = { x: window.scrollX, y: window.scrollY };
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    closeRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      root.style.overflow = previousOverflow;
      window.scrollTo(scroll.x, scroll.y);
      returnFocus?.focus({ preventScroll: true });
    };
  }, []);

  // Start the chosen video right away; if the browser blocks it, the large ▶ button is shown.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !current) return;
    video.volume = volume;
    video.muted = muted;
    const started = video.play?.();
    if (started && typeof started.catch === "function") started.catch(() => setPaused(true));
    // Only when the video changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.key]);

  /** «إعادة»: plays the video again from the start. */
  function restart() {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    void video.play?.()?.catch(() => setPaused(true));
  }

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    // `paused` follows the video's own play/pause events.
    if (paused) {
      // If the browser refuses to start with sound, start without it rather than not at all.
      void video.play?.()?.catch(() => {
        video.muted = true;
        setMuted(true);
        void video.play?.()?.catch(() => setPaused(true));
      });
    } else video.pause();
  }

  function toggleMute() {
    const video = videoRef.current;
    const next = !muted;
    setMuted(next);
    if (video) video.muted = next;
  }

  function changeVolume(value: number) {
    const video = videoRef.current;
    setVolume(value);
    setMuted(value === 0);
    if (video) {
      video.volume = value;
      video.muted = value === 0;
    }
  }

  function fullscreen() {
    toggleFullscreen(playerRef.current, videoRef.current);
  }

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      data-sign-language-ui
      dir="rtl"
      style={{ pointerEvents: "auto" }}
      className="fixed inset-0 z-[100] grid place-items-center overflow-hidden bg-black/70 p-2 sm:p-4"
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sign-video-heading"
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-6xl flex-col gap-3 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-3 shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {eyebrow && <p className="flex items-center gap-1.5 text-xs font-bold text-gold">{eyebrow === "لغة الإشارة" ? <Hand className="size-4" aria-hidden="true" /> : <Play className="size-4 fill-current" aria-hidden="true" />} {eyebrow}</p>}
            <h2 id="sign-video-heading" className="mt-0.5 text-base font-bold text-foreground sm:text-lg">{heading}</h2>
            {description && <p className="mt-1 text-sm leading-7 text-muted-foreground">{description}</p>}
            {current && current.title !== heading && !description && <p className="text-sm text-muted-foreground">{current.title}</p>}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="إغلاق الفيديو والرجوع إلى الصفحة"
            className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-foreground transition hover:bg-muted/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <X className="size-5" />
          </button>
        </div>

        {current?.videoPath ? (
          <>
            <VideoFrame
                frameRef={playerRef}
                videoRef={videoRef}
                className="rounded-xl"
                maxHeight="min(80vh, calc(100dvh - 12rem))"
                key={current.key}
                src={mediaUrl("sign-videos", current.videoPath)}
                poster={current.thumbnailPath ? mediaUrl("site-media", current.thumbnailPath) : undefined}
                controls
                autoPlay
                playsInline
                preload="auto"
                onPlay={() => setPaused(false)}
                onPause={() => setPaused(true)}
                onEnded={() => setPaused(true)}
                onVolumeChange={(event) => {
                  setMuted(event.currentTarget.muted);
                  setVolume(event.currentTarget.volume);
                }}
              >
              {paused && (
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label="تشغيل الفيديو"
                  data-play-overlay
                  className="absolute left-1/2 top-1/2 z-10 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-white/90 bg-gold text-gold-foreground shadow-2xl transition hover:scale-105 sm:size-20"
                >
                  <Play className="size-8 translate-x-0.5 fill-current sm:size-10" aria-hidden="true" />
                </button>
              )}
            </VideoFrame>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={togglePlay} className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground">
                {paused ? <Play className="size-4 fill-current" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
                {paused ? "تشغيل" : "إيقاف مؤقت"}
              </button>
              <button type="button" onClick={restart} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-3 text-sm font-semibold text-foreground hover:bg-muted">
                <RotateCcw className="size-4" aria-hidden="true" /> إعادة
              </button>
              <button type="button" onClick={toggleMute} aria-pressed={muted} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-3 text-sm font-semibold text-foreground hover:bg-muted">
                {muted ? <VolumeX className="size-4" aria-hidden="true" /> : <Volume2 className="size-4" aria-hidden="true" />}
                {muted ? "تشغيل الصوت" : "كتم الصوت"}
              </button>
              <label className="flex h-10 items-center gap-2 text-sm text-muted-foreground">
                <span className="sr-only">مستوى الصوت</span>
                <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} onChange={(event) => changeVolume(Number(event.target.value))} aria-label="مستوى الصوت" className="w-24 accent-gold sm:w-32" />
              </label>
              <button type="button" onClick={fullscreen} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-3 text-sm font-semibold text-foreground hover:bg-muted">
                <Maximize className="size-4" aria-hidden="true" /> ملء الشاشة
              </button>
            </div>
          </>
        ) : (
          <p role="status" className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-4 text-sm text-muted-foreground">
            <Hand className="size-5 shrink-0 text-primary" aria-hidden="true" />
            {emptyMessage}
          </p>
        )}

        {(playable.length > 1 || (!current && playable.length > 0)) && (
          <div>
            <h3 className="mb-2 text-sm font-bold text-muted-foreground">{current ? "فيديوهات أخرى في هذه الصفحة" : "فيديوهات الشرح في هذه الصفحة"}</h3>
            {/* One video only under the player (the page's first video); the others stay saved but are not listed here. */}
            <ul className="flex flex-wrap gap-2" data-other-videos>
              {playable.slice(0, 1).map((video) => (
                <li key={video.key}>
                  <button
                    type="button"
                    onClick={() => setCurrentKey(video.key)}
                    aria-current={video.key === current?.key ? "true" : undefined}
                    className={video.key === current?.key ? "inline-flex max-w-[16rem] items-center gap-1.5 rounded-full border border-gold bg-gold/15 px-3 py-1.5 text-sm font-semibold text-foreground" : "inline-flex max-w-[16rem] items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm text-foreground hover:bg-muted"}
                  >
                    <Play className="size-3 shrink-0 fill-current text-gold" aria-hidden="true" />
                    <span className="truncate">{video.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
