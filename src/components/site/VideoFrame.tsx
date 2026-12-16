import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref, type VideoHTMLAttributes } from "react";
import { Maximize, Minimize } from "lucide-react";
import { cn } from "@/lib/utils";

type FullscreenVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void; webkitExitFullscreen?: () => void; webkitDisplayingFullscreen?: boolean };

/** Shows the player on the whole screen, or leaves it (iPhone: the video's own full screen). */
export function toggleFullscreen(frame: HTMLElement | null, video: HTMLVideoElement | null) {
  const v = video as FullscreenVideo | null;
  if (document.fullscreenElement) {
    void document.exitFullscreen().catch(() => undefined);
    return;
  }
  if (v?.webkitDisplayingFullscreen) {
    v.webkitExitFullscreen?.();
    return;
  }
  if (frame?.requestFullscreen) void frame.requestFullscreen().catch(() => v?.webkitEnterFullscreen?.());
  else v?.webkitEnterFullscreen?.();
}

type Props = Omit<VideoHTMLAttributes<HTMLVideoElement>, "className" | "style"> & {
  /** Classes of the frame around the video (rounded corners, a largest width…). */
  className?: string;
  /** The tallest the video may be on the page, e.g. "75vh". */
  maxHeight?: string;
  /** Fill the box it is placed in (a card with a fixed size) instead of taking the video's own shape. */
  fill?: boolean;
  videoRef?: Ref<HTMLVideoElement>;
  frameRef?: Ref<HTMLDivElement>;
  /** Shown over the video (e.g. a big play button). */
  children?: ReactNode;
};

function assign<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref) (ref as { current: T | null }).current = value;
}

/**
 * A video player for the whole site: as large as the page allows in the video's own shape (no wide
 * black bars, never stretched or cropped), with a clear «ملء الشاشة» button inside the video that
 * shows it on the whole screen and, pressed again (or Esc), leaves full screen.
 */
export function VideoFrame({ className, maxHeight = "75vh", fill = false, videoRef, frameRef, children, onLoadedMetadata, onDoubleClick, ...video }: Props) {
  const frame = useRef<HTMLDivElement | null>(null);
  const player = useRef<HTMLVideoElement | null>(null);
  const [ratio, setRatio] = useState(16 / 9);
  const [full, setFull] = useState(false);

  const setFrame = useCallback((node: HTMLDivElement | null) => {
    frame.current = node;
    assign(frameRef, node);
  }, [frameRef]);
  const setVideo = useCallback((node: HTMLVideoElement | null) => {
    player.current = node;
    assign(videoRef, node);
  }, [videoRef]);

  useEffect(() => {
    const update = () => setFull(document.fullscreenElement === frame.current || Boolean((player.current as FullscreenVideo | null)?.webkitDisplayingFullscreen));
    const v = player.current;
    document.addEventListener("fullscreenchange", update);
    v?.addEventListener("webkitbeginfullscreen", update);
    v?.addEventListener("webkitendfullscreen", update);
    return () => {
      document.removeEventListener("fullscreenchange", update);
      v?.removeEventListener("webkitbeginfullscreen", update);
      v?.removeEventListener("webkitendfullscreen", update);
    };
  }, []);

  const toggle = () => toggleFullscreen(frame.current, player.current);

  return (
    <div
      ref={setFrame}
      data-video-frame
      data-fullscreen={full ? "on" : "off"}
      className={cn("relative mx-auto max-w-full overflow-hidden bg-black", fill && "h-full w-full", className)}
      style={fill ? undefined : { aspectRatio: String(ratio), width: `min(100%, calc(${maxHeight} * ${ratio}))` }}
    >
      <video
        ref={setVideo}
        {...video}
        onLoadedMetadata={(event) => {
          const { videoWidth, videoHeight } = event.currentTarget;
          if (videoWidth && videoHeight) setRatio(videoWidth / videoHeight);
          onLoadedMetadata?.(event);
        }}
        onDoubleClick={(event) => {
          onDoubleClick?.(event);
          toggle();
        }}
        className="block h-full w-full object-contain"
      />
      {children}
      <button
        type="button"
        onClick={toggle}
        data-fullscreen-toggle
        aria-label={full ? "الخروج من ملء الشاشة" : "عرض الفيديو بملء الشاشة"}
        className="absolute left-2 top-2 z-10 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-xs font-bold text-white shadow-lg ring-1 ring-white/30 backdrop-blur-sm transition hover:bg-black/85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
      >
        {full ? <Minimize className="size-4" aria-hidden="true" /> : <Maximize className="size-4" aria-hidden="true" />}
        {full ? "خروج" : "ملء الشاشة"}
      </button>
    </div>
  );
}
