import { useEffect, useState } from "react";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { NEWS_VIDEO_PREFIX, videosById } from "@/lib/content-videos";

/** news item id → its video (saved with «فيديو الخبر (اختياري)»). */
export function useNewsVideos(refreshKey: unknown = null) {
  const [videos, setVideos] = useState<Record<string, SignVideoRow>>({});
  useEffect(() => {
    let live = true;
    getPublicSiteData()
      .then((data) => {
        if (live) setVideos(videosById(data.videos, NEWS_VIDEO_PREFIX));
      })
      .catch((error) => console.error("News videos could not be loaded", error));
    return () => {
      live = false;
    };
  }, [refreshKey]);
  return videos;
}
