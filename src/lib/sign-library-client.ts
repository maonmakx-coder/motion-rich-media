// Browser-side data access for the sign-language library. Every write needs the
// content administrator's session: Supabase RLS and the server functions reject
// anyone else, so nothing here relies on hiding buttons for security.
import { supabase } from "@/integrations/supabase/client";
import {
  LIBRARY_HIDDEN_PAGE,
  LIBRARY_KEY_PREFIX,
  LIBRARY_PAGE,
  TOPICS_CONTENT_KEY,
  parseTopics,
  serializeTopics,
  toLibraryVideo,
  type LibraryVideo,
  type SignTopic,
  type SignVideoDbRow,
} from "@/lib/sign-library";

export const CONTENT_ADMIN_EMAIL = "admin@edusp-portal.app";

/** True only for the signed-in content administrator (checked against user_roles). */
export async function isContentAdmin() {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (user?.email?.toLowerCase() !== CONTENT_ADMIN_EMAIL) return false;
  const { data: role } = await supabase.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").maybeSingle();
  return Boolean(role);
}

export async function loadSignLibrary({ includeHidden }: { includeHidden: boolean }) {
  const pages = includeHidden ? [LIBRARY_PAGE, LIBRARY_HIDDEN_PAGE] : [LIBRARY_PAGE];
  const [videosResult, topicsResult] = await Promise.all([
    supabase
      .from("sign_videos")
      .select("key,label,description,lesson,page,video_path,file_name,thumbnail_path,created_at,updated_at")
      .like("key", `${LIBRARY_KEY_PREFIX}%`)
      .in("page", pages)
      .order("created_at", { ascending: false }),
    supabase.from("site_content").select("value").eq("key", TOPICS_CONTENT_KEY).maybeSingle(),
  ]);
  if (videosResult.error) throw videosResult.error;
  if (topicsResult.error) throw topicsResult.error;
  const videos = ((videosResult.data ?? []) as SignVideoDbRow[])
    .map(toLibraryVideo)
    .filter((video): video is LibraryVideo => video !== null);
  return { videos, topics: parseTopics(topicsResult.data?.value) };
}

export async function loadLibraryVideo(key: string) {
  const { data, error } = await supabase
    .from("sign_videos")
    .select("key,label,description,lesson,page,video_path,file_name,thumbnail_path,created_at,updated_at")
    .eq("key", key)
    .maybeSingle();
  if (error) throw error;
  return data ? toLibraryVideo(data as SignVideoDbRow) : null;
}

export async function saveSignTopics(topics: SignTopic[]) {
  const { error } = await supabase
    .from("site_content")
    .upsert({ key: TOPICS_CONTENT_KEY, kind: "json", value: serializeTopics(topics) }, { onConflict: "key" });
  if (error) throw error;
}

export type UploadHandle = { promise: Promise<void>; abort: () => void };

/**
 * Uploads a file to Supabase Storage with real progress reporting (the SDK has
 * no progress events). Uses the administrator's own session token; the bucket
 * policies decide whether the upload is allowed.
 */
export function uploadWithProgress(
  bucket: "sign-videos" | "site-media",
  path: string,
  file: Blob,
  contentType: string,
  onProgress: (fraction: number) => void,
): UploadHandle {
  const xhr = new XMLHttpRequest();
  const promise = (async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
    const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
    if (!token) throw new Error("انتهت جلسة المسؤول. سجّل الدخول مرة أخرى.");
    if (!url || !key) throw new Error("إعدادات التخزين غير مكتملة.");
    await new Promise<void>((resolve, reject) => {
      const encodedPath = path.split("/").map(encodeURIComponent).join("/");
      xhr.open("POST", `${url.replace(/\/+$/, "")}/storage/v1/object/${bucket}/${encodedPath}`);
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.setRequestHeader("apikey", key);
      xhr.setRequestHeader("Content-Type", contentType);
      xhr.setRequestHeader("x-upsert", "false");
      xhr.setRequestHeader("cache-control", "3600");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress(1);
          resolve();
          return;
        }
        let detail = "";
        try {
          detail = String((JSON.parse(xhr.responseText) as { message?: string }).message ?? "");
        } catch {
          /* not JSON */
        }
        const text = detail.toLowerCase();
        reject(
          new Error(
            xhr.status === 413 || text.includes("size")
              ? "حجم الملف أكبر من المسموح به."
              : xhr.status === 401 || xhr.status === 403 || text.includes("security") || text.includes("unauthorized")
                ? "ليست لديك صلاحية رفع الملفات."
                : text.includes("mime") || text.includes("type")
                  ? "نوع الملف غير مسموح به."
                  : "تعذر رفع الملف. حاول مرة أخرى.",
          ),
        );
      };
      xhr.onerror = () => reject(new Error("انقطع الاتصال أثناء الرفع. تحقق من الإنترنت وحاول مرة أخرى."));
      xhr.onabort = () => reject(new Error("تم إلغاء الرفع."));
      xhr.send(file);
    });
  })();
  return { promise, abort: () => xhr.abort() };
}

/** Removes files uploaded for a save that did not complete. */
export async function removeUploadedFiles(bucket: "sign-videos" | "site-media", paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(bucket).remove(paths);
  if (error) console.error("Cleanup of uploaded files failed", error);
}

/** Takes a clear frame from the middle of the video as a JPEG cover. */
export async function captureVideoCover(file: File): Promise<Blob> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.src = objectUrl;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("timeout")), 15000);
      video.addEventListener("error", () => reject(new Error("decode")), { once: true });
      video.addEventListener(
        "loadedmetadata",
        () => {
          const target = Number.isFinite(video.duration) && video.duration > 0 ? Math.min(1, video.duration / 2) : 0;
          const done = () => {
            window.clearTimeout(timer);
            resolve();
          };
          if (target > 0) {
            video.addEventListener("seeked", done, { once: true });
            video.currentTime = target;
          } else if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) done();
          else video.addEventListener("loadeddata", done, { once: true });
        },
        { once: true },
      );
      video.load();
    });
    if (!video.videoWidth || !video.videoHeight) throw new Error("no frame");
    const scale = Math.min(1, 960 / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no blob"))), "image/jpeg", 0.86);
    });
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}
