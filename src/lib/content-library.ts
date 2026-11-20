// Content management for the icon tutorial videos (sign-language explanations
// of how to use each icon / tool on the site).
//
// Storage (unchanged, existing schema): one row per icon in `sign_videos`
// (key = icon-tutorial:<icon id>, page = icon-tutorials, lesson = icon group),
// the MP4 in the private `sign-videos` bucket and the cover in `site-media`.
import {
  ICON_TUTORIAL_KEY_PREFIX,
  ICON_TUTORIAL_PAGE,
  ICON_TUTORIAL_TARGETS,
  iconTutorialKey,
  type IconTutorialTarget,
} from "@/lib/icon-tutorials";

export type TutorialRow = {
  key: string;
  label: string;
  description: string;
  lesson: string;
  page: string;
  video_path: string | null;
  file_name: string | null;
  thumbnail_path: string | null;
  created_at: string;
  updated_at: string;
};

export type TutorialRecord = {
  key: string;
  targetId: string;
  target: IconTutorialTarget | null; // null: the icon is no longer in the registry
  title: string;
  description: string;
  videoPath: string;
  fileName: string;
  thumbnailPath: string | null;
  createdAt: string;
  updatedAt: string;
};

export type IconStatus = { target: IconTutorialTarget; record: TutorialRecord | null };

export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // sign-videos bucket limit
export const MAX_COVER_BYTES = 20 * 1024 * 1024; // site-media bucket limit
export const COVER_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export function toRecord(row: TutorialRow): TutorialRecord | null {
  if (row.page !== ICON_TUTORIAL_PAGE || !row.key.startsWith(ICON_TUTORIAL_KEY_PREFIX) || !row.video_path) return null;
  const targetId = row.key.slice(ICON_TUTORIAL_KEY_PREFIX.length);
  return {
    key: row.key,
    targetId,
    target: ICON_TUTORIAL_TARGETS.find((target) => target.id === targetId) ?? null,
    title: row.label,
    description: row.description ?? "",
    videoPath: row.video_path,
    fileName: row.file_name ?? "video.mp4",
    thumbnailPath: row.thumbnail_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Every icon of the site with its linked video (or none), in registry order. */
export function iconStatuses(records: TutorialRecord[]): IconStatus[] {
  const byKey = new Map(records.map((record) => [record.key, record]));
  return ICON_TUTORIAL_TARGETS.map((target) => ({ target, record: byKey.get(iconTutorialKey(target.id)) ?? null }));
}

export function coverage(records: TutorialRecord[]) {
  const statuses = iconStatuses(records);
  const linked = statuses.filter((status) => status.record).length;
  const total = statuses.length;
  const groups = [...new Set(ICON_TUTORIAL_TARGETS.map((target) => target.group))].map((group) => {
    const inGroup = statuses.filter((status) => status.target.group === group);
    return { group, total: inGroup.length, linked: inGroup.filter((status) => status.record).length };
  });
  return { total, linked, missing: total - linked, percent: total ? Math.round((linked / total) * 100) : 0, groups };
}

/** Records whose icon is no longer in the registry (still stored, shown so nothing is lost). */
export function orphanRecords(records: TutorialRecord[]) {
  return records.filter((record) => !record.target);
}

/** Search key: ignores tashkeel, tatweel, case and common Arabic spelling variants. */
export function normalizeArabic(text: string) {
  return text
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export type LibrarySort = "updated" | "created" | "name";

export function searchLibrary(records: TutorialRecord[], query: string, group: string | null, sort: LibrarySort) {
  const q = normalizeArabic(query);
  const list = records.filter((record) => {
    if (group && record.target?.group !== group) return false;
    if (!q) return true;
    return normalizeArabic([record.title, record.description, record.fileName, record.target?.label, record.target?.group, record.target?.area].join(" ")).includes(q);
  });
  const time = (iso: string) => new Date(iso).getTime() || 0;
  if (sort === "name") return list.sort((a, b) => a.title.localeCompare(b.title, "ar"));
  if (sort === "created") return list.sort((a, b) => time(b.createdAt) - time(a.createdAt));
  return list.sort((a, b) => time(b.updatedAt) - time(a.updatedAt));
}

export function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} ميجابايت`;
  return `${Math.max(1, Math.round(bytes / 1024))} كيلوبايت`;
}

/** Returns an error message, or null when the file can be uploaded. */
export function validateVideoFile(file: Pick<File, "name" | "type" | "size">) {
  if (!file.name.toLowerCase().endsWith(".mp4") || (file.type !== "" && file.type !== "video/mp4")) return "يسمح برفع فيديو بصيغة MP4 فقط.";
  if (file.size <= 0) return "ملف الفيديو فارغ.";
  if (file.size > MAX_VIDEO_BYTES) return `حجم الفيديو ${formatFileSize(file.size)}، والحد الأقصى 50 ميجابايت.`;
  return null;
}

export function validateCoverFile(file: Pick<File, "name" | "type" | "size">) {
  if (!COVER_TYPES.includes(file.type)) return "صورة الغلاف يجب أن تكون JPG أو PNG أو WEBP أو AVIF.";
  if (file.size <= 0) return "ملف الصورة فارغ.";
  if (file.size > MAX_COVER_BYTES) return `حجم الصورة ${formatFileSize(file.size)}، والحد الأقصى 20 ميجابايت.`;
  return null;
}

export function formatDateTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("ar-EG", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function csvCell(value: string) {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** CSV export of the saved records (UTF-8 with BOM so Excel shows Arabic correctly). */
export function recordsToCsv(records: TutorialRecord[]) {
  const header = ["المعرّف", "الأيقونة", "مكان الأيقونة", "عنوان الفيديو", "الوصف", "اسم الملف", "مسار الفيديو", "صورة الغلاف", "تاريخ الإضافة", "آخر تحديث"];
  const rows = records.map((record) => [
    record.key,
    record.target?.label ?? "أيقونة غير موجودة في الموقع",
    record.target?.area ?? "",
    record.title,
    record.description,
    record.fileName,
    record.videoPath,
    record.thumbnailPath ?? "",
    record.createdAt,
    record.updatedAt,
  ]);
  return "\uFEFF" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

/** Arabic message for a failed save / delete / move (keeps our own Arabic errors). */
export function saveErrorMessage(error: unknown, fallback = "تعذر رفع الفيديو أو حفظ بياناته. تحقق من الاتصال ثم حاول مرة أخرى.") {
  const text = error instanceof Error ? error.message : "";
  if (text === "تم إلغاء الرفع.") return "تم إلغاء الرفع، ولم يتغير أي شيء في المكتبة.";
  if (/forbidden|unauthorized|jwt|صلاحية/i.test(text)) return "ليست لديك صلاحية مسؤول إدارة المحتوى. سجّل الدخول بحساب المسؤول ثم حاول مرة أخرى.";
  if (/[ء-ي]/.test(text)) return text;
  return fallback;
}
