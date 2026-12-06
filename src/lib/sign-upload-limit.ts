// «إضافة فيديو لغة إشارة للكلمة أو الجملة»: MP4 up to 200 MB. The sign-videos storage bucket is
// set to the same limit (docs/course-registration-schema.sql).
export const SIGN_UPLOAD_MAX_MB = 200;
export const SIGN_UPLOAD_MAX_BYTES = SIGN_UPLOAD_MAX_MB * 1024 * 1024;

const sizeInMb = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1);

/** A clear message when the video is over 200 MB (or empty), otherwise null. */
export function signUploadSizeProblem(file: File) {
  if (file.size === 0) return "ملف الفيديو فارغ.";
  if (file.size > SIGN_UPLOAD_MAX_BYTES) {
    return `حجم الفيديو ${sizeInMb(file.size)} ميجابايت، وهو أكبر من الحد المسموح (${SIGN_UPLOAD_MAX_MB} ميجابايت). اختر فيديو أصغر أو قلّل حجمه ثم حاول مرة أخرى.`;
  }
  return null;
}

/** The storage refused the file because of its size (HTTP 413 / «maximum allowed size»). */
export function isStorageSizeError(error: unknown) {
  const details = error as { statusCode?: string | number; status?: number; message?: string } | null;
  const status = String(details?.statusCode ?? details?.status ?? "");
  return status === "413" || /maximum allowed size|payload too large|too large/i.test(details?.message ?? "");
}

export const STORAGE_SIZE_MESSAGE =
  "رفض التخزين الفيديو لأن حجمه أكبر من حد الرفع المضبوط حاليًا في إعدادات التخزين (Supabase Storage). لم يُحفظ شيء ولم يتغيّر أي فيديو قديم.";
