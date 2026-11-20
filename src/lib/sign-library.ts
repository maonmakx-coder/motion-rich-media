// Sign-language video library: topics (subjects such as the alphabet, numbers,
// greetings, family, feelings…) and one video per word, sentence or subject.
//
// Storage model (existing Supabase schema, protected by RLS):
// - each video is a row in `sign_videos` whose key starts with LIBRARY_KEY_PREFIX;
//   `page` holds the publication state, `lesson` the topic id, `label` the title;
// - the video file lives in the private `sign-videos` bucket, the cover in `site-media`;
// - the topic list is one JSON row in `site_content` (TOPICS_CONTENT_KEY).
// Only the content administrator can write any of these (RLS + server checks).

export const LIBRARY_PAGE = "sign-language";
export const LIBRARY_HIDDEN_PAGE = "sign-language:hidden";
export const LIBRARY_KEY_PREFIX = "sign-language:video:";
export const TOPICS_CONTENT_KEY = "sign-language:topics";

export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // the sign-videos bucket limit
export const MAX_COVER_BYTES = 5 * 1024 * 1024;
export const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 500;
export const TOPIC_NAME_MAX = 80;

/** Offered to the administrator as a starting point; nothing is created until they add them. */
export const SUGGESTED_TOPICS = ["الحروف الأبجدية", "الأرقام", "التحية والتعارف", "الأسرة", "المشاعر"];

export type SignTopic = { id: string; name: string; description: string };

export type SignVideoDbRow = {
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

export type LibraryVideo = {
  key: string;
  title: string;
  description: string;
  topicId: string;
  published: boolean;
  videoPath: string;
  fileName: string;
  thumbnailPath: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SortOrder = "newest" | "oldest" | "name";

export function isLibraryRow(row: Pick<SignVideoDbRow, "key" | "page">) {
  return row.key.startsWith(LIBRARY_KEY_PREFIX) && (row.page === LIBRARY_PAGE || row.page === LIBRARY_HIDDEN_PAGE);
}

/** Converts a database row; rows without an uploaded file are never shown. */
export function toLibraryVideo(row: SignVideoDbRow): LibraryVideo | null {
  if (!isLibraryRow(row) || !row.video_path) return null;
  return {
    key: row.key,
    title: row.label,
    description: row.description ?? "",
    topicId: row.lesson ?? "",
    published: row.page === LIBRARY_PAGE,
    videoPath: row.video_path,
    fileName: row.file_name ?? "video.mp4",
    thumbnailPath: row.thumbnail_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function parseTopics(value: string | null | undefined): SignTopic[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const topics: SignTopic[] = [];
    for (const item of parsed) {
      if (typeof item !== "object" || item === null) continue;
      const { id, name, description } = item as Record<string, unknown>;
      if (typeof id !== "string" || !id || seen.has(id) || typeof name !== "string" || !name.trim()) continue;
      seen.add(id);
      topics.push({ id, name: name.trim(), description: typeof description === "string" ? description.trim() : "" });
    }
    return topics;
  } catch {
    return [];
  }
}

export function serializeTopics(topics: SignTopic[]) {
  return JSON.stringify(topics.map(({ id, name, description }) => ({ id, name: name.trim(), description: description.trim() })));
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

export function topicName(topics: SignTopic[], topicId: string) {
  return topics.find((topic) => topic.id === topicId)?.name ?? "";
}

export function filterVideos(videos: LibraryVideo[], topics: SignTopic[], query: string, topicId: string | null) {
  const q = normalizeArabic(query);
  return videos.filter((video) => {
    if (topicId && video.topicId !== topicId) return false;
    if (!q) return true;
    return normalizeArabic(`${video.title} ${video.description} ${topicName(topics, video.topicId)}`).includes(q);
  });
}

export function sortVideos(videos: LibraryVideo[], order: SortOrder) {
  const list = [...videos];
  if (order === "name") return list.sort((a, b) => a.title.localeCompare(b.title, "ar"));
  const time = (video: LibraryVideo) => new Date(video.createdAt).getTime() || 0;
  return list.sort((a, b) => (order === "newest" ? time(b) - time(a) : time(a) - time(b)));
}

/** Topics in the administrator's order, each with its videos (alphabetical); empty topics are left out. */
export function groupByTopic(videos: LibraryVideo[], topics: SignTopic[]) {
  const groups: Array<{ topic: SignTopic | null; videos: LibraryVideo[] }> = [];
  for (const topic of topics) {
    const list = videos.filter((video) => video.topicId === topic.id);
    if (list.length > 0) groups.push({ topic, videos: sortVideos(list, "name") });
  }
  const known = new Set(topics.map((topic) => topic.id));
  const others = videos.filter((video) => !known.has(video.topicId));
  if (others.length > 0) groups.push({ topic: null, videos: sortVideos(others, "name") });
  return groups;
}

export function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} ميجابايت`;
  return `${Math.max(1, Math.round(bytes / 1024))} كيلوبايت`;
}

/** Returns an error message, or null when the file can be uploaded. */
export function validateVideoFile(file: Pick<File, "name" | "type" | "size">) {
  const isMp4 = file.name.toLowerCase().endsWith(".mp4") && (file.type === "video/mp4" || file.type === "");
  if (!isMp4) return "يجب أن يكون الفيديو بصيغة MP4.";
  if (file.size <= 0) return "ملف الفيديو فارغ.";
  if (file.size > MAX_VIDEO_BYTES) return `حجم الفيديو ${formatFileSize(file.size)}، والحد الأقصى 50 ميجابايت.`;
  return null;
}

export function validateCoverFile(file: Pick<File, "name" | "type" | "size">) {
  if (!(COVER_TYPES as readonly string[]).includes(file.type)) return "صورة الغلاف يجب أن تكون JPG أو PNG أو WEBP.";
  if (file.size <= 0) return "ملف الصورة فارغ.";
  if (file.size > MAX_COVER_BYTES) return `حجم الصورة ${formatFileSize(file.size)}، والحد الأقصى 5 ميجابايت.`;
  return null;
}

export function newLibraryKey() {
  return `${LIBRARY_KEY_PREFIX}${crypto.randomUUID()}`;
}

export function formatVideoDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" });
}
