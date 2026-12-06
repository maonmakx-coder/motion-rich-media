// Browser-side helpers for linking the administrator's sign-language videos to site content.
// Every write is checked again by the server functions and by Supabase RLS / storage policies.
import { supabase } from "@/integrations/supabase/client";
import { saveSignVideo, unlinkSignVideo } from "@/lib/admin.functions";
import { SIGN_LIBRARY_GROUP, SIGN_LIBRARY_PREFIX, SIGN_PAGES_GROUP, type LibraryVideo } from "@/lib/sign-pages";
import { captureVideoFrame } from "@/lib/video-thumbnail";

/** A clear frame of the video (not a black one) as a JPEG cover. */
export async function captureCover(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    return (await captureVideoFrame(url, 960)).blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function validateSignVideo(file: File) {
  const name = file.name.toLowerCase();
  const format = name.endsWith(".mp4") ? "video/mp4" : name.endsWith(".webm") ? "video/webm" : null;
  if (!format || (file.type && file.type !== format)) return "يسمح برفع فيديو MP4 أو WEBM فقط.";
  if (file.size > 50 * 1024 * 1024) return "الحد الأقصى لحجم الفيديو 50 ميجابايت.";
  if (file.size === 0) return "ملف الفيديو فارغ.";
  return null;
}

export type LibraryDetails = { category?: string; description?: string; published?: boolean };

/**
 * Library rows whose page is this value are published content, listed on the «لغة الإشارة» page.
 * Other library rows (page "sign-library", e.g. videos uploaded to explain a page) are only used
 * where they are linked.
 */
export const SIGN_CONTENT_GROUP = "sign-content";

/** Saves a cover picture taken from the video; null when the browser cannot make one. */
export async function uploadCover(file: File): Promise<string | null> {
  try {
    const cover = await captureCover(file);
    const path = `sign-library-covers/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage.from("site-media").upload(path, cover, { contentType: "image/jpeg", upsert: false });
    return error ? null : path;
  } catch (error) {
    console.warn("Cover could not be created", error);
    return null;
  }
}

/** News videos: MP4 or WEBM, up to 50 MB. */
export function validateNewsVideo(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!["mp4", "webm"].includes(extension) || (file.type && !["video/mp4", "video/webm"].includes(file.type))) return "يسمح بفيديو MP4 أو WEBM فقط.";
  if (file.size > 50 * 1024 * 1024) return "الحد الأقصى لحجم الفيديو 50 ميجابايت.";
  if (file.size === 0) return "ملف الفيديو فارغ.";
  return null;
}

/** Stores a video file in the videos storage and returns its path (MP4 unless `validate` allows more). */
export async function uploadVideoFile(file: File, folder = "sign-library", validate: (file: File) => string | null = validateSignVideo) {
  const invalid = validate(file);
  if (invalid) throw new Error(invalid);
  const webm = file.name.toLowerCase().endsWith(".webm");
  const videoPath = `${folder}/${crypto.randomUUID()}.${webm ? "webm" : "mp4"}`;
  const { error } = await supabase.storage.from("sign-videos").upload(videoPath, file, { contentType: webm ? "video/webm" : "video/mp4", upsert: false });
  if (error) throw error;
  return videoPath;
}

/** Uploads a new video into the sign-language video library and returns it. */
export async function uploadLibraryVideo(file: File, title: string, details: LibraryDetails = {}): Promise<LibraryVideo> {
  const videoPath = await uploadVideoFile(file);
  let coverPath: string | null = null;
  try {
    coverPath = await uploadCover(file);
    const sourceKey = `${SIGN_LIBRARY_PREFIX}${crypto.randomUUID()}`;
    await saveSignVideo({
      data: {
        key: sourceKey,
        label: title.trim(),
        description: (details.description ?? "").trim().slice(0, 500),
        lesson: (details.category ?? "").trim().slice(0, 200) || "مكتبة الفيديوهات",
        page: details.published === true ? SIGN_CONTENT_GROUP : SIGN_LIBRARY_GROUP,
        video_path: videoPath,
        file_name: file.name,
        thumbnail_path: coverPath,
      },
    });
    return { videoPath, label: title.trim(), fileName: file.name, thumbnailPath: coverPath, sourceKey };
  } catch (error) {
    await supabase.storage.from("sign-videos").remove([videoPath]);
    if (coverPath) await supabase.storage.from("site-media").remove([coverPath]);
    throw error;
  }
}

/** Links a library video to content (the stored file is shared, not copied). */
export async function linkVideo(key: string, title: string, lesson: string, source: LibraryVideo) {
  await saveSignVideo({
    data: {
      key,
      label: title.trim() || source.label,
      description: "",
      lesson: lesson.slice(0, 200) || "عام",
      page: SIGN_PAGES_GROUP,
      video_path: source.videoPath,
      file_name: source.fileName,
      thumbnail_path: source.thumbnailPath,
    },
  });
}

/** Removes a link; the video stays in the library. */
export async function unlinkVideo(key: string) {
  return unlinkSignVideo({ data: { key } });
}

export type KeyedVideoDetails = { label: string; lesson: string; page: string; description?: string; folder?: string; validate?: (file: File) => string | null };

/**
 * Uploads a video for one key (a place on the site, a lecture, a library subject) with a cover
 * picture. A video already saved there is replaced; its old file is removed only when nothing else
 * uses it. If saving fails, the new files are removed again and nothing changes.
 */
export async function uploadVideoFor(key: string, details: KeyedVideoDetails, file: File) {
  const videoPath = await uploadVideoFile(file, details.folder ?? "sign-pages", details.validate);
  let coverPath: string | null = null;
  try {
    coverPath = await uploadCover(file);
    await saveSignVideo({
      data: {
        key,
        label: details.label.trim().slice(0, 200) || "فيديو",
        description: (details.description ?? "").trim().slice(0, 500),
        lesson: details.lesson.trim().slice(0, 200) || "عام",
        page: details.page,
        video_path: videoPath,
        file_name: file.name,
        thumbnail_path: coverPath,
      },
    });
  } catch (error) {
    await supabase.storage.from("sign-videos").remove([videoPath]);
    if (coverPath) await supabase.storage.from("site-media").remove([coverPath]);
    throw error;
  }
}
