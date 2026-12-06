import { useEffect } from "react";
import { startVideoWatchTracking } from "@/lib/video-watch";

/** Records students' real video watching for «متابعة مشاهدة الفيديوهات» (nothing is shown). */
export function VideoWatchTracker() {
  useEffect(() => startVideoWatchTracking(), []);
  return null;
}
