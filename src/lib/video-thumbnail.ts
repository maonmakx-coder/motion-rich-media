// Real thumbnails for videos: a frame taken from the video itself. Frames are taken only once the
// browser has really painted them (a frame read too early is black), at several moments, keeping
// the first that is not dark.

/** Average brightness (0–255) under which a picture counts as black. */
export const DARK_LIMIT = 18;

function nextPaintedFrame(video: HTMLVideoElement) {
  return new Promise<void>((resolve) => {
    const withCallback = video as HTMLVideoElement & { requestVideoFrameCallback?: (callback: () => void) => number };
    const timer = window.setTimeout(resolve, 400);
    if (typeof withCallback.requestVideoFrameCallback === "function") {
      withCallback.requestVideoFrameCallback(() => {
        window.clearTimeout(timer);
        resolve();
      });
    } else {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        window.clearTimeout(timer);
        window.setTimeout(resolve, 60);
      }));
    }
  });
}

/** Average brightness of a picture or video frame, from a small copy. */
export function brightnessOf(source: CanvasImageSource) {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 18;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return 0;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
  return sum / (data.length / 4);
}

function waitFor(video: HTMLVideoElement, event: string, timeout: number) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), timeout);
    const fail = () => {
      window.clearTimeout(timer);
      reject(new Error("video could not be read"));
    };
    video.addEventListener("error", fail, { once: true });
    video.addEventListener(event, () => {
      window.clearTimeout(timer);
      video.removeEventListener("error", fail);
      resolve();
    }, { once: true });
  });
}

/**
 * A JPEG frame of the video at `src` (a file's object URL, or the site's media address). Returns
 * the first frame that is not dark among a few moments of the video, else the brightest one.
 */
export async function captureVideoFrame(src: string, maxWidth = 640): Promise<{ blob: Blob; brightness: number }> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  // The media address may answer with a link to the storage server: read it as CORS so the
  // frame can be copied to a picture.
  if (!src.startsWith("blob:")) video.crossOrigin = "anonymous";
  video.src = src;
  try {
    if (video.readyState < 2) await waitFor(video, "loadeddata", 20000);
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const moments = duration ? [...new Set([Math.min(1, duration / 2), duration * 0.25, duration * 0.5, duration * 0.75].map((t) => Math.round(t * 100) / 100))] : [0];
    let best: { canvas: HTMLCanvasElement; brightness: number } | null = null;
    for (const moment of moments) {
      if (Math.abs(video.currentTime - moment) > 0.01) {
        const seeked = waitFor(video, "seeked", 15000);
        video.currentTime = moment;
        await seeked;
      }
      await nextPaintedFrame(video);
      if (!video.videoWidth || !video.videoHeight) continue;
      const scale = Math.min(1, maxWidth / video.videoWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
      const brightness = brightnessOf(canvas);
      if (!best || brightness > best.brightness) best = { canvas, brightness };
      if (brightness >= DARK_LIMIT) break;
    }
    if (!best) throw new Error("no frame");
    const picked = best;
    const blob = await new Promise<Blob>((resolve, reject) => picked.canvas.toBlob((result) => (result ? resolve(result) : reject(new Error("no picture"))), "image/jpeg", 0.85));
    return { blob, brightness: picked.brightness };
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

/** Whether the picture at `src` is missing or (almost) black. */
export function isMissingOrDark(src: string) {
  return new Promise<boolean>((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        resolve(brightnessOf(image) < DARK_LIMIT);
      } catch {
        resolve(false); // cannot be read: keep it
      }
    };
    image.onerror = () => resolve(true);
    image.src = src;
  });
}
