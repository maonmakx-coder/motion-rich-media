// «مكتبة فيديوهات الموقع»: every video of the site, read from the one sign_videos table and
// organised by section and by the place where it is shown on the site.
import type { SignVideoRow } from "@/lib/site.functions";
import { GUIDE_PATH, GUIDE_STEPS } from "@/lib/guide-steps";
import { ICON_TUTORIAL_KEY_PREFIX, ICON_TUTORIAL_TARGETS } from "@/lib/icon-tutorials";
import {
  EXAM_VIDEO_PREFIX,
  LECTURE_VIDEO_PREFIX,
  LIBRARY_LECTURE_VIDEO_PREFIX,
  LIBRARY_VIDEO_PREFIX,
  NEWS_VIDEO_PREFIX,
} from "@/lib/content-videos";
import { pageTitle, pageVideoKey, parseSignKey, SIGN_LIBRARY_PREFIX, SITE_WIDE, targetVideoKey } from "@/lib/sign-pages";

export type VideoSectionId =
  | "pages"
  | "elements"
  | "guide-steps"
  | "tools"
  | "deaf-terms"
  | "sign-content"
  | "news"
  | "lectures"
  | "exams"
  | "library-subjects"
  | "uploads"
  | "other";

/** Sections of the library, in the order they are listed. */
export const VIDEO_SECTIONS: { id: VideoSectionId; title: string }[] = [
  { id: "pages", title: "شرح الصفحات كاملة" },
  { id: "elements", title: "عناوين ونصوص الصفحات" },
  { id: "guide-steps", title: "خطوات التقديم «رحلتك في ست خطوات»" },
  { id: "tools", title: "أدوات الموقع" },
  { id: "deaf-terms", title: "مصطلحات الصم وضعاف السمع" },
  { id: "sign-content", title: "صفحة لغة الإشارة" },
  { id: "news", title: "الأخبار" },
  { id: "lectures", title: "فيديوهات المحاضرات" },
  { id: "exams", title: "فيديوهات الامتحانات" },
  { id: "library-subjects", title: "مواد المكتبة التعليمية" },
  { id: "uploads", title: "فيديوهات مرفوعة غير معروضة" },
  { id: "other", title: "أخرى" },
];

export const sectionTitle = (id: VideoSectionId) => VIDEO_SECTIONS.find((section) => section.id === id)?.title ?? "أخرى";

export type LibraryEntry = {
  key: string;
  row: SignVideoRow;
  /** The video's name, exactly as students see it in the player. */
  name: string;
  section: VideoSectionId;
  /** Site page where it is shown (null when it is not shown on a page of its own). */
  path: string | null;
  /** «الرئيسية»، «قسم تكنولوجيا التعليم»، «كل صفحات الموقع»... */
  place: string;
  /** The exact text on the site the video explains, when it explains one. */
  siteText: string | null;
  /** Can be moved to another page or text of the site from the library. */
  movable: boolean;
};

const GUIDE_TITLES = new Set(GUIDE_STEPS.map((step) => step.t));

export function describeVideo(row: SignVideoRow): LibraryEntry {
  const base = { key: row.key, row, name: row.label.trim() || row.file_name || "فيديو" };
  const parsed = parseSignKey(row.key);
  if (parsed) {
    const siteWide = parsed.scope === SITE_WIDE;
    const path = siteWide ? null : parsed.scope || "/";
    const place = siteWide ? "كل صفحات الموقع" : pageTitle(path!);
    if (!parsed.target) return { ...base, section: "pages", path, place, siteText: null, movable: true };
    const section: VideoSectionId = path === GUIDE_PATH && GUIDE_TITLES.has(parsed.target) ? "guide-steps" : "elements";
    return { ...base, section, path, place, siteText: parsed.target, movable: true };
  }
  if (row.key.startsWith(ICON_TUTORIAL_KEY_PREFIX)) {
    const target = ICON_TUTORIAL_TARGETS.find((item) => item.id === row.key.slice(ICON_TUTORIAL_KEY_PREFIX.length));
    return { ...base, section: "tools", path: null, place: target?.area ?? "أدوات الموقع", siteText: target?.label ?? null, movable: false };
  }
  if (row.key.startsWith(NEWS_VIDEO_PREFIX)) return { ...base, section: "news", path: "/news", place: pageTitle("/news"), siteText: row.label, movable: false };
  if (row.key.startsWith(LECTURE_VIDEO_PREFIX)) return { ...base, section: "lectures", path: "/schedules", place: row.lesson || pageTitle("/schedules"), siteText: null, movable: false };
  if (row.key.startsWith(EXAM_VIDEO_PREFIX)) return { ...base, section: "exams", path: "/schedules", place: row.lesson || "جدول الامتحانات", siteText: null, movable: false };
  if (row.key.startsWith(LIBRARY_LECTURE_VIDEO_PREFIX) || row.key.startsWith(LIBRARY_VIDEO_PREFIX)) {
    return { ...base, section: "library-subjects", path: "/library", place: row.lesson || pageTitle("/library"), siteText: null, movable: false };
  }
  if (row.page === "/deaf-support") return { ...base, section: "deaf-terms", path: "/deaf-support", place: pageTitle("/deaf-support"), siteText: row.label, movable: false };
  if (row.page === "sign-content") return { ...base, section: "sign-content", path: "/sign-language", place: pageTitle("/sign-language"), siteText: null, movable: false };
  if (row.key.startsWith(SIGN_LIBRARY_PREFIX)) return { ...base, section: "uploads", path: null, place: "غير معروض في الموقع", siteText: null, movable: true };
  return { ...base, section: "other", path: null, place: row.page, siteText: null, movable: false };
}

const SECTION_ORDER = new Map(VIDEO_SECTIONS.map((section, index) => [section.id, index]));

/** Every video of the site, by section, then page, then name. */
export function buildVideoLibrary(videos: Record<string, SignVideoRow>): LibraryEntry[] {
  return Object.values(videos)
    .filter((row) => row.video_path)
    .map(describeVideo)
    .sort((a, b) => (SECTION_ORDER.get(a.section)! - SECTION_ORDER.get(b.section)!) || a.place.localeCompare(b.place, "ar") || a.name.localeCompare(b.name, "ar"));
}

const normalize = (value: string) => value.normalize("NFKC").replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim().toLowerCase();

/** Search by name (also the text on the site, the page and the file name) and filter by section. */
export function filterVideoLibrary(entries: LibraryEntry[], query: string, section: VideoSectionId | "all") {
  const words = normalize(query).split(" ").filter(Boolean);
  return entries.filter((entry) => {
    if (section !== "all" && entry.section !== section) return false;
    if (!words.length) return true;
    const haystack = normalize([entry.name, entry.siteText ?? "", entry.place, entry.row.file_name ?? ""].join(" "));
    return words.every((word) => haystack.includes(word));
  });
}

/** Where a video is shown: a whole page, or one exact text of a page (or of every page). */
export function placementKey(path: string, text: string) {
  const trimmed = text.trim();
  return trimmed ? targetVideoKey(path, trimmed) : pageVideoKey(path);
}
