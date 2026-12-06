import type { SignVideoRow } from "@/lib/site.functions";

// Videos attached to one lecture of the timetable or one subject of the library. They are stored
// like the other site videos (sign_videos rows, files in the sign-videos storage), keyed by the
// lecture's or library item's id, so they stay with exactly that lecture or subject.
export const LECTURE_VIDEO_PREFIX = "lecture-video:";
export const LECTURE_VIDEOS_GROUP = "lecture-videos";
export const LIBRARY_VIDEO_PREFIX = "library-video:";
export const LIBRARY_VIDEOS_GROUP = "library-videos";
// «فيديو المحاضرة» of a library subject (MP4, with the subject's department and year).
export const LIBRARY_LECTURE_VIDEO_PREFIX = "library-lecture-video:";
export const LIBRARY_LECTURE_VIDEOS_GROUP = "library-lecture-videos";
// «فيديو الامتحان» of one exam of «جداول الامتحانات».
export const EXAM_VIDEO_PREFIX = "exam-video:";
export const EXAM_VIDEOS_GROUP = "exam-videos";
export const NEWS_VIDEO_PREFIX = "news-video:";
export const NEWS_VIDEOS_GROUP = "news-videos";

export const lectureVideoKey = (lectureId: string) => `${LECTURE_VIDEO_PREFIX}${lectureId}`;
export const libraryVideoKey = (libraryItemId: string) => `${LIBRARY_VIDEO_PREFIX}${libraryItemId}`;
export const libraryLectureVideoKey = (libraryItemId: string) => `${LIBRARY_LECTURE_VIDEO_PREFIX}${libraryItemId}`;
export const examVideoKey = (examId: string) => `${EXAM_VIDEO_PREFIX}${examId}`;
export const newsVideoKey = (newsId: string) => `${NEWS_VIDEO_PREFIX}${newsId}`;

/** Keys that belong to one lecture, library subject or news item, not to page content or the sign library. */
export const isContentVideoKey = (key: string) => key.startsWith(LECTURE_VIDEO_PREFIX) || key.startsWith(LIBRARY_VIDEO_PREFIX) || key.startsWith(LIBRARY_LECTURE_VIDEO_PREFIX) || key.startsWith(NEWS_VIDEO_PREFIX) || key.startsWith(EXAM_VIDEO_PREFIX);

/** id → video, for the rows with a stored file whose key starts with `prefix`. */
export function videosById(videos: Record<string, SignVideoRow>, prefix: string) {
  const byId: Record<string, SignVideoRow> = {};
  for (const [key, row] of Object.entries(videos)) {
    if (key.startsWith(prefix) && row.video_path) byId[key.slice(prefix.length)] = row;
  }
  return byId;
}

export function formatFileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} ميجابايت` : `${Math.max(1, Math.round(bytes / 1024))} كيلوبايت`;
}
