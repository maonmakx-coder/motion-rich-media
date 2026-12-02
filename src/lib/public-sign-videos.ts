import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";

/** Saved videos are read once for all the buttons of a page, and again after this long. */
const FRESH_MS = 30000;
let cached: { at: number; videos: Promise<Record<string, SignVideoRow>> } | null = null;

/** The site's saved sign-language videos (public data), shared by every button on the page. */
export function loadPublicSignVideos(): Promise<Record<string, SignVideoRow>> {
  if (!cached || Date.now() - cached.at > FRESH_MS) {
    const videos = getPublicSiteData().then((data) => data.videos);
    videos.catch(() => {
      cached = null;
    });
    cached = { at: Date.now(), videos };
  }
  return cached.videos;
}

/** Forget the saved list, so the next read asks the database again. */
export function resetPublicSignVideos() {
  cached = null;
}
