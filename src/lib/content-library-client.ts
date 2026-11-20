// Browser-side data access for the content management section (icon tutorial
// videos). Every write is checked again on the server and by Supabase RLS /
// storage policies, so only the site's content administrator can change data.
import { supabase } from "@/integrations/supabase/client";
import { saveSignVideo } from "@/lib/admin.functions";
import { ICON_TUTORIAL_KEY_PREFIX, ICON_TUTORIAL_PAGE, iconTutorialKey, type IconTutorialTarget } from "@/lib/icon-tutorials";
import { toRecord, type TutorialRecord, type TutorialRow } from "@/lib/content-library";
import { captureVideoCover, removeUploadedFiles, uploadWithProgress, type UploadHandle } from "@/lib/sign-library-client";

export async function loadTutorialRecords(): Promise<TutorialRecord[]> {
  const { data, error } = await supabase
    .from("sign_videos")
    .select("key,label,description,lesson,page,video_path,file_name,thumbnail_path,created_at,updated_at")
    .eq("page", ICON_TUTORIAL_PAGE)
    .like("key", `${ICON_TUTORIAL_KEY_PREFIX}%`)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as TutorialRow[]).map(toRecord).filter((record): record is TutorialRecord => record !== null);
}

export type SavePhase = "video" | "cover" | "saving";

export type SaveTutorialInput = {
  target: IconTutorialTarget;
  existing: TutorialRecord | null;
  title: string;
  description: string;
  videoFile: File | null;
  coverFile: File | null;
  onProgress: (phase: SavePhase, fraction: number) => void;
  /** Receives the running upload so the form can cancel it. */
  onUpload: (handle: UploadHandle | null) => void;
};

function coverPath(file: File) {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-80);
  return `icon-tutorial-thumbnails/${crypto.randomUUID()}-${safeName}`;
}

/**
 * Uploads the files and saves (or replaces) the icon's video record. Files
 * uploaded for a save that fails are removed again; the replaced files of a
 * successful save are removed by the server.
 */
export async function saveTutorialVideo(input: SaveTutorialInput) {
  const { target, existing, videoFile, coverFile, onProgress, onUpload } = input;
  const uploadedVideos: string[] = [];
  const uploadedImages: string[] = [];
  let videoPath = existing?.videoPath ?? "";
  let fileName = existing?.fileName ?? "icon-tutorial.mp4";
  // undefined keeps the saved cover; null clears it.
  let thumbnailPath: string | null | undefined = undefined;

  const upload = async (bucket: "sign-videos" | "site-media", path: string, file: Blob, type: string, phase: SavePhase) => {
    const handle = uploadWithProgress(bucket, path, file, type, (fraction) => onProgress(phase, fraction));
    onUpload(handle);
    try {
      await handle.promise;
    } finally {
      onUpload(null);
    }
    (bucket === "sign-videos" ? uploadedVideos : uploadedImages).push(path);
  };

  try {
    if (videoFile) {
      const path = `icon-tutorials/${crypto.randomUUID()}.mp4`;
      onProgress("video", 0);
      await upload("sign-videos", path, videoFile, "video/mp4", "video");
      videoPath = path;
      fileName = videoFile.name;
      // A new video must not keep the old video's cover.
      thumbnailPath = null;
      if (!coverFile) {
        try {
          onProgress("cover", 0);
          const cover = await captureVideoCover(videoFile);
          const autoPath = `icon-tutorial-thumbnails/${crypto.randomUUID()}.jpg`;
          await upload("site-media", autoPath, cover, "image/jpeg", "cover");
          thumbnailPath = autoPath;
        } catch (error) {
          if (error instanceof Error && error.message === "تم إلغاء الرفع.") throw error;
          console.warn("Automatic cover could not be created", error);
        }
      }
    }
    if (coverFile) {
      const path = coverPath(coverFile);
      onProgress("cover", 0);
      await upload("site-media", path, coverFile, coverFile.type, "cover");
      thumbnailPath = path;
    }
    if (!videoPath) throw new Error("اختر ملف فيديو MP4 لهذه الأيقونة.");

    onProgress("saving", 1);
    await saveSignVideo({
      data: {
        key: iconTutorialKey(target.id),
        label: input.title.trim(),
        description: input.description.trim(),
        lesson: target.group,
        page: ICON_TUTORIAL_PAGE,
        video_path: videoPath,
        file_name: fileName,
        ...(thumbnailPath !== undefined ? { thumbnail_path: thumbnailPath } : {}),
      },
    });
  } catch (error) {
    await Promise.all([removeUploadedFiles("sign-videos", uploadedVideos), removeUploadedFiles("site-media", uploadedImages)]);
    throw error;
  }
}
