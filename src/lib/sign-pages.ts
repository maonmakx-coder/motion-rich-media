// Sign-language explanations for site pages and their sections.
//
// Videos are the administrator's own uploads, stored in the existing `sign_videos` table:
//   - whole page:  key "sign:<path>"            page "sign-pages"  lesson "الصفحة كاملة"
//   - one section: key "sign:<path>#<heading>"  page "sign-pages"  lesson "<heading>"
// The key alone decides where a video is shown; `page` stays "sign-pages" so these videos never
// appear in lists that select videos by page (such as the word videos of /deaf-support).
// A section is identified by the text of its heading (h2/h3) as shown on the page, so a video
// follows its section wherever it moves on the page. Older videos saved for a page (for example
// the word videos of /deaf-support) are still listed for that page.
import { departments } from "@/lib/site-data";
import type { SignVideoRow } from "@/lib/site.functions";

export const SIGN_KEY_PREFIX = "sign:";
export const WHOLE_PAGE_LESSON = "الصفحة كاملة";
export const SIGN_PAGES_GROUP = "sign-pages";

export type SignPage = { path: string; title: string };

export const SIGN_PAGES: SignPage[] = [
  { path: "/", title: "الرئيسية" },
  { path: "/departments", title: "الأقسام" },
  ...departments.map((department) => ({ path: `/departments/${department.slug}`, title: `قسم ${department.name}` })),
  { path: "/guide", title: "دليل الطالب الجديد" },
  { path: "/deaf-support", title: "الصم وضعاف السمع" },
  { path: "/schedules", title: "الجداول ومواعيد المحاضرات" },
  { path: "/library", title: "المكتبة والكتب والمراجع" },
  { path: "/news", title: "الأخبار والإعلانات" },
  { path: "/gallery", title: "معرض الصور" },
  { path: "/student", title: "حساب الطالب" },
  { path: "/sign-language", title: "لغة الإشارة" },
];

export function normalizePath(path: string) {
  const clean = `/${path.trim().split(/[?#]/)[0]!.split("/").filter(Boolean).join("/")}`;
  return clean === "" ? "/" : clean;
}

export function pageTitle(path: string) {
  const normalized = normalizePath(path);
  return SIGN_PAGES.find((page) => page.path === normalized)?.title ?? "هذه الصفحة";
}

/** Heading text as used in a section key: no invisible marks, single spaces. */
export function normalizeSectionTitle(text: string) {
  return text
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

export function pageVideoKey(path: string) {
  return `${SIGN_KEY_PREFIX}${normalizePath(path)}`;
}

export function sectionVideoKey(path: string, heading: string) {
  return `${SIGN_KEY_PREFIX}${normalizePath(path)}#${normalizeSectionTitle(heading)}`;
}

export type PageVideo = { key: string; title: string; section: string | null; row: SignVideoRow };

/** The saved videos that explain a page: the whole page, its sections, and older page videos. */
export function videosForPage(videos: Record<string, SignVideoRow>, path: string) {
  const current = normalizePath(path);
  const sectionPrefix = `${SIGN_KEY_PREFIX}${current}#`;
  const ready = Object.entries(videos).filter(([, row]) => Boolean(row.video_path));
  const toVideo = ([key, row]: [string, SignVideoRow], section: string | null): PageVideo => ({
    key,
    title: row.label || (section ?? "شرح بلغة الإشارة"),
    section,
    row,
  });

  const pageEntry = ready.find(([key]) => key === pageVideoKey(current));
  const page = pageEntry ? toVideo(pageEntry, null) : null;
  const sections = ready
    .filter(([key]) => key.startsWith(sectionPrefix))
    .map((entry) => toVideo(entry, entry[0].slice(sectionPrefix.length)));
  const other = ready
    .filter(([key, row]) =>
      !key.startsWith(SIGN_KEY_PREFIX) &&
      !key.startsWith("icon-tutorial:") &&
      (normalizePath(row.page || "") === current || key.startsWith(`${current}:`) || key.startsWith(`${current.slice(1)}:`)))
    .map((entry) => toVideo(entry, null))
    .sort((a, b) => a.title.localeCompare(b.title, "ar"));

  const all = [...(page ? [page] : []), ...sections, ...other];
  return { page, sections, other, all, primary: all[0] ?? null };
}

const IGNORED_HEADING_AREAS = "[data-sign-language-ui],[role='dialog'],[aria-hidden='true'],nav,footer";

/** Section headings (h2, h3) of a page, in page order, without duplicates. */
export function findSectionHeadings(root: ParentNode) {
  const seen = new Set<string>();
  const headings: { element: HTMLElement; title: string }[] = [];
  root.querySelectorAll<HTMLElement>("h2,h3").forEach((element) => {
    if (element.closest(IGNORED_HEADING_AREAS)) return;
    const title = normalizeSectionTitle(element.textContent ?? "");
    if (!title || seen.has(title)) return;
    seen.add(title);
    headings.push({ element, title });
  });
  return headings;
}

/** Section headings found in the server-rendered HTML of a page (used by the admin panel). */
export function sectionTitlesFromHtml(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return findSectionHeadings(doc.getElementById("main") ?? doc.body).map((heading) => heading.title);
}

/** Per page: is there a whole-page video, and how many sections have one. */
export function pageCoverage(videos: Record<string, SignVideoRow>) {
  return SIGN_PAGES.map((page) => {
    const found = videosForPage(videos, page.path);
    return { ...page, hasPageVideo: Boolean(found.page), sectionCount: found.sections.length, otherCount: found.other.length };
  });
}
