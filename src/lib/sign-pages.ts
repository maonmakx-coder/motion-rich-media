// Sign-language explanations linked to the site's content.
//
// Every video is one of the administrator's own uploads, stored in the existing `sign_videos`
// table. A link is a row whose key says where the video is shown:
//   sign:<path>                  the whole page
//   sign:<path>#<text>           any element on that page whose text is exactly <text>
//                                (a heading, paragraph, button, field, table caption, card...)
//   sign:<path>#~<phrase>        any text on that page that contains the word or phrase
//   sign:*#<text> / sign:*#~...  the same, on every page of the site
// Links follow the content, not a position: if a heading moves, its button moves with it; if its
// text changes, the link stays saved (nothing is deleted) and can be linked to the new text.
// Link rows use page "sign-pages" so they never show up in lists that select videos by page.
// Videos uploaded through the linking tools are kept as library rows ("sign-library:<id>"), and
// links point to the same stored file, so removing a link never removes the video.
import { departments } from "@/lib/site-data";
import type { SignVideoRow } from "@/lib/site.functions";

export const SIGN_KEY_PREFIX = "sign:";
export const SIGN_LIBRARY_PREFIX = "sign-library:";
export const SIGN_PAGES_GROUP = "sign-pages";
export const SIGN_LIBRARY_GROUP = "sign-library";
export const WHOLE_PAGE_LESSON = "الصفحة كاملة";
export const SITE_WIDE = "*";

export type SignPage = { path: string; title: string };

export const SIGN_PAGES: SignPage[] = [
  { path: "/", title: "الرئيسية" },
  { path: "/departments", title: "الأقسام" },
  ...departments.map((department) => ({ path: `/departments/${department.slug}`, title: `قسم ${department.name}` })),
  { path: "/guide", title: "دليل الطالب الجديد" },
  { path: "/course-registration", title: "كيفية تسجيل المواد إلكترونيًا" },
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

/**
 * The «لغة الإشارة» window of each page: its title (changes with the page) and a short, simple
 * description of what the page contains. The page's own explanation video is shown under it.
 */
export function pageWindow(path: string): { heading: string; description: string; label: string } {
  const current = normalizePath(path);
  const department = departments.find((item) => current === `/departments/${item.slug}`);
  if (department) return { heading: `شرح قسم ${department.name}`, description: `تعريف بقسم ${department.name}: الدراسة فيه ومجالاته وما يقدمه للطلاب.`, label: department.name };
  const windows: Record<string, { heading: string; description: string; label: string }> = {
    "/": { heading: "شرح الرئيسية", description: "تعرض الصفحة الرئيسية التعريف بالكلية وآخر الأخبار والمواعيد المهمة، مع الوصول السريع إلى الأقسام والخدمات الطلابية.", label: "الرئيسية" },
    "/departments": { heading: "شرح الأقسام", description: "تعرض الأقسام العلمية في الكلية، ويمكنك فتح أي قسم لمعرفة الدراسة فيه ومجالاته.", label: "الأقسام" },
    "/schedules": { heading: "شرح الجداول", description: "يعرض الجدول الدراسي محاضرات النظري والعملي حسب القسم والفرقة واليوم، مع الموعد واسم المادة والدكتور والقاعة والمكان.", label: "الجداول" },
    "/library": { heading: "شرح المكتبة", description: "تضم المكتبة التعليمية المحاضرات والملخصات والمراجع بصيغة PDF وWord، مع البحث والتصفية حسب القسم والفرقة، والعرض والتنزيل.", label: "المكتبة" },
    "/news": { heading: "شرح الأخبار", description: "تعرض آخر أخبار وإعلانات الكلية؛ اضغط أي خبر لقراءة تفاصيله، أو شاهد الفيديو إن وُجد.", label: "الأخبار" },
    "/deaf-support": { heading: "شرح الصم وضعاف السمع", description: "مساحة خاصة للطلاب الصم وضعاف السمع وطلاب الدمج: معلومات القبول والدمج، وقاموس المصطلحات الجامعية، والتواصل الكتابي مع الإدارة.", label: "الصم وضعاف السمع" },
    "/guide": { heading: "شرح دليل الطالب", description: "يشرح دليل الطالب الجديد خطوات التقديم والأوراق المطلوبة والتنسيق، وما تحتاج معرفته في بداية الدراسة.", label: "دليل الطالب" },
    "/course-registration": { heading: "شرح تسجيل المواد إلكترونيًا", description: "يشرح خطوات تسجيل المواد الدراسية إلكترونيًا: الدخول إلى بوابة الطالب، واختيار المواد، ومراجعتها، ثم تأكيد التسجيل وحفظ الإيصال.", label: "تسجيل المواد" },
    "/student": { heading: "شرح حساب الطالب", description: "من حساب الطالب تسجّل الدخول أو تنشئ حسابًا جديدًا، وتحفظ بياناتك لتخصيص الجدول، وترسل الشكاوى والمقترحات وتتابع الردود.", label: "حساب الطالب" },
    "/gallery": { heading: "شرح معرض الصور", description: "يعرض صور الكلية وأنشطتها وفعالياتها؛ اضغط أي صورة لتكبيرها.", label: "معرض الصور" },
    "/sign-language": { heading: "شرح الدروس المرئية", description: "تضم الدروس والمواد التعليمية المصوّرة التي ينشرها المسؤول، ويمكن مشاهدة كل درس بالضغط عليه.", label: "الدروس المرئية" },
    "/reset-password": { heading: "شرح استعادة كلمة المرور", description: "اكتب بريدك المسجل لتصلك رسالة برمز التحقق، ثم اكتب الرمز واختر كلمة مرور جديدة.", label: "استعادة كلمة المرور" },
    "/admin": { heading: "شرح لوحة المسؤول", description: "من هنا يدير المسؤول محتوى الموقع: الطلاب والحسابات والجداول والمكتبة والأخبار والفيديوهات.", label: "المسؤول" },
  };
  return windows[current] ?? { heading: `شرح ${pageTitle(current)}`, description: "شرح محتوى هذه الصفحة.", label: pageTitle(current) };
}

export function pageTitle(path: string) {
  const normalized = normalizePath(path);
  return SIGN_PAGES.find((page) => page.path === normalized)?.title ?? "هذه الصفحة";
}

/** Text as used in a link key: no invisible marks, single spaces, at most 200 characters. */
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

/** Key of a link to content: exact element text, or a word/phrase inside any text. */
export function targetVideoKey(scope: string, text: string, phrase = false) {
  const where = scope === SITE_WIDE ? SITE_WIDE : normalizePath(scope);
  return `${SIGN_KEY_PREFIX}${where}#${phrase ? "~" : ""}${normalizeSectionTitle(text)}`;
}

/** The explanation video under the lecture table («مشاهدة الفيديو»), uploaded from «المسؤول». */
export const SCHEDULE_VIDEO_TEXT = "جدول المحاضرات";
export const SCHEDULE_VIDEO_KEY = targetVideoKey("/schedules", SCHEDULE_VIDEO_TEXT);

/** Kept for links saved for section headings: same format as an exact-text link. */
export function sectionVideoKey(path: string, heading: string) {
  return targetVideoKey(path, heading);
}

export type ParsedSignKey = { scope: string; target: string | null; phrase: boolean };

export function parseSignKey(key: string): ParsedSignKey | null {
  if (!key.startsWith(SIGN_KEY_PREFIX)) return null;
  const rest = key.slice(SIGN_KEY_PREFIX.length);
  const hash = rest.indexOf("#");
  if (hash < 0) return { scope: rest, target: null, phrase: false };
  const target = rest.slice(hash + 1);
  const phrase = target.startsWith("~");
  return { scope: rest.slice(0, hash), target: phrase ? target.slice(1) : target, phrase };
}

export type PageVideo = {
  key: string;
  title: string;
  /** The linked element text or phrase; null for the whole page and older page videos. */
  target: string | null;
  phrase: boolean;
  siteWide: boolean;
  row: SignVideoRow;
};

/** The saved videos that explain a page: the whole page, linked content, and older page videos. */
export function videosForPage(videos: Record<string, SignVideoRow>, path: string) {
  const current = normalizePath(path);
  const ready = Object.entries(videos).filter(([, row]) => Boolean(row.video_path));
  let page: PageVideo | null = null;
  const targets: PageVideo[] = [];
  const phrases: PageVideo[] = [];
  const other: PageVideo[] = [];

  for (const [key, row] of ready) {
    const parsed = parseSignKey(key);
    if (parsed) {
      const here = parsed.scope === current;
      if (!here && parsed.scope !== SITE_WIDE) continue;
      const video: PageVideo = { key, title: row.label || parsed.target || "شرح بلغة الإشارة", target: parsed.target, phrase: parsed.phrase, siteWide: !here, row };
      if (parsed.target === null) {
        if (here) page = video;
      } else {
        (parsed.phrase ? phrases : targets).push(video);
      }
    } else if (
      !key.startsWith("icon-tutorial:") &&
      !key.startsWith(SIGN_LIBRARY_PREFIX) &&
      (normalizePath(row.page || "") === current || key.startsWith(`${current}:`) || key.startsWith(`${current.slice(1)}:`))
    ) {
      other.push({ key, title: row.label || "شرح بلغة الإشارة", target: null, phrase: false, siteWide: false, row });
    }
  }
  // A link saved for this page wins over a site-wide link for the same text.
  const unique = (list: PageVideo[]) =>
    list.filter((video) => !(video.siteWide && list.some((other) => !other.siteWide && other.target === video.target)));
  const byTitle = (a: PageVideo, b: PageVideo) => a.title.localeCompare(b.title, "ar");
  const linked = unique(targets);
  const words = unique(phrases);
  other.sort(byTitle);
  const all = [...(page ? [page] : []), ...linked, ...words, ...other];
  // The page's explanation: never a site-wide link (those explain shared things like the header).
  const primary = page ?? [...linked, ...words].find((video) => !video.siteWide) ?? other[0] ?? null;
  return { page, targets: linked, phrases: words, other, all, primary };
}

export type LibraryVideo = { videoPath: string; label: string; fileName: string; thumbnailPath: string | null; sourceKey: string };

/** Every stored video once (several links can share one file), for choosing a video to link. */
export function libraryVideos(videos: Record<string, SignVideoRow>): LibraryVideo[] {
  const byFile = new Map<string, LibraryVideo>();
  const rank = (key: string) => (key.startsWith(SIGN_KEY_PREFIX) ? 1 : 0); // prefer the original upload's name
  for (const [key, row] of Object.entries(videos)) {
    if (!row.video_path || key.startsWith("lecture-video:") || key.startsWith("library-lecture-video:") || key.startsWith("news-video:") || key.startsWith("exam-video:")) continue;
    const known = byFile.get(row.video_path);
    if (known && rank(known.sourceKey) <= rank(key)) continue;
    byFile.set(row.video_path, { videoPath: row.video_path, label: row.label || row.file_name || "فيديو لغة إشارة", fileName: row.file_name || "video.mp4", thumbnailPath: row.thumbnail_path, sourceKey: key });
  }
  return [...byFile.values()].sort((a, b) => a.label.localeCompare(b.label, "ar"));
}

// ---------------------------------------------------------------------------------------------
// Page content that can carry a sign-language button.

export type LinkableKind = "heading" | "text" | "item" | "label" | "button" | "link" | "field" | "table" | "cell" | "form" | "image" | "card" | "slot";

export const KIND_LABELS: Record<LinkableKind, string> = {
  heading: "عنوان",
  text: "نص أو معلومة",
  item: "عنصر في قائمة",
  label: "تسمية أو تعليمات",
  button: "زر",
  link: "رابط",
  field: "خانة إدخال",
  table: "جدول",
  cell: "خانة في جدول",
  form: "نموذج",
  image: "صورة",
  card: "بطاقة أو قسم",
  slot: "زر لغة الإشارة",
};

export const LINKABLE_SELECTOR = [
  "h1,h2,h3,h4,h5,h6",
  "p,blockquote,figcaption,dd,dt,summary",
  "li",
  "label,legend,caption",
  "button,[role='button']",
  "a[href]",
  "input:not([type='hidden']),select,textarea",
  "table",
  "th,td",
  "form[aria-label]",
  "img[alt]",
  "section[aria-label],article[aria-label],[data-sign-target]",
].join(",");

const IGNORED_AREAS = "[data-sign-language-ui],[data-no-sign-buttons],script,style,template,[aria-hidden='true']";

export function linkableKind(element: Element): LinkableKind {
  if (element.hasAttribute("data-sign-slot")) return "slot";
  const tag = element.tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) return "heading";
  if (tag === "li") return "item";
  if (tag === "label" || tag === "legend" || tag === "caption") return "label";
  if (tag === "button" || element.getAttribute("role") === "button") return "button";
  if (tag === "a") return "link";
  if (tag === "input" || tag === "select" || tag === "textarea") return "field";
  if (tag === "table") return "table";
  if (tag === "th" || tag === "td") return "cell";
  if (tag === "form") return "form";
  if (tag === "img") return "image";
  if (tag === "section" || tag === "article" || element.hasAttribute("data-sign-target")) return "card";
  return "text";
}

const SKIPPED_TEXT = "select,option,textarea,script,style,template,[data-sign-language-ui]";

/** Text a visitor reads in an element, without the options of a dropdown or a field's content. */
export function visibleText(element: Element): string {
  if (!element.querySelector(SKIPPED_TEXT)) return element.textContent ?? "";
  let text = "";
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest(SKIPPED_TEXT)) text += node.textContent ?? "";
  }
  return text;
}

/** The text that identifies an element for linking (what a visitor reads or hears for it). */
export function elementSignText(element: Element): string {
  const attr = (name: string) => element.getAttribute(name) ?? "";
  let text = "";
  switch (linkableKind(element)) {
    case "slot":
      text = attr("data-sign-slot");
      break;
    case "field": {
      const labels = (element as HTMLInputElement).labels;
      text = (labels && labels[0] ? visibleText(labels[0]) : "") || attr("aria-label") || attr("placeholder") || attr("title");
      break;
    }
    case "table":
      text = (element as HTMLTableElement).caption?.textContent || attr("aria-label");
      break;
    case "image":
      text = attr("alt");
      break;
    case "card":
    case "form":
      text = attr("data-sign-target") || attr("aria-label");
      break;
    case "button":
    case "link":
      text = attr("aria-label") || visibleText(element) || attr("title");
      break;
    default:
      text = visibleText(element);
  }
  return normalizeSectionTitle(text);
}

export type LinkableElement = { element: HTMLElement; kind: LinkableKind; text: string };

/** Elements of the page that can carry a sign-language button, in page order. */
export function findLinkableElements(root: ParentNode): LinkableElement[] {
  const found: LinkableElement[] = [];
  root.querySelectorAll<HTMLElement>(`${LINKABLE_SELECTOR},[data-sign-slot]`).forEach((element) => {
    // A card's own «لغة الإشارة» button (a slot) is listed; the other sign-language tools are not.
    if (!element.hasAttribute("data-sign-slot") && element.closest(IGNORED_AREAS)) return;
    const text = elementSignText(element);
    if (text) found.push({ element, kind: linkableKind(element), text });
  });
  return found;
}

const WORD_CHAR = /[\p{L}\p{N}]/u;

/** True when `text` contains `phrase` as whole words (not inside a longer word). */
export function containsPhrase(text: string, phrase: string) {
  if (!phrase) return false;
  let from = 0;
  for (;;) {
    const at = text.indexOf(phrase, from);
    if (at < 0) return false;
    const before = at > 0 ? text[at - 1]! : "";
    const after = text[at + phrase.length] ?? "";
    if (!WORD_CHAR.test(before) && !WORD_CHAR.test(after)) return true;
    from = at + 1;
  }
}

const PHRASE_HOSTS = new Set<LinkableKind>(["heading", "text", "item", "label", "button", "link", "cell"]);

export type MatchedTarget = { video: PageVideo; element: HTMLElement; kind: LinkableKind };

/**
 * Where each linked video appears on the page. Exact links match elements with the same text,
 * phrase links match the innermost text that contains the phrase. When an element and an element
 * inside it have the same text, only the inner one gets the button.
 */
export function matchTargets(root: ParentNode, targets: PageVideo[], phrases: PageVideo[]): MatchedTarget[] {
  const all = findLinkableElements(root);
  // Content with its own «لغة الإشارة» button (a slot) is explained by that button only.
  const slotTexts = new Set(all.filter((item) => item.kind === "slot").map((item) => item.text));
  const elements = all.filter((item) => item.kind !== "slot");
  targets = targets.filter((video) => !slotTexts.has(video.target ?? ""));
  phrases = phrases.filter((video) => !slotTexts.has(video.target ?? ""));
  const matches: MatchedTarget[] = [];
  const innermost = (list: LinkableElement[]) => list.filter((item) => !list.some((other) => other !== item && item.element.contains(other.element)));

  for (const video of targets) {
    const same = innermost(elements.filter((element) => element.text === video.target));
    // A field named by its <label>: one button, beside the label.
    const shown = same.filter((item) => !(item.kind === "field" && same.some((other) => other.kind === "label" && Array.from((item.element as HTMLInputElement).labels ?? []).includes(other.element as HTMLLabelElement))));
    for (const item of shown) matches.push({ video, element: item.element, kind: item.kind });
  }
  // An element with its own explanation does not also get buttons for the words inside it.
  const explained = new Set(matches.map((match) => match.element));
  for (const video of phrases) {
    const hosts = elements.filter((item) => PHRASE_HOSTS.has(item.kind) && !explained.has(item.element) && containsPhrase(normalizeSectionTitle(visibleText(item.element)), video.target ?? ""));
    for (const item of innermost(hosts)) matches.push({ video, element: item.element, kind: item.kind });
  }
  return matches;
}

/**
 * Keys a card's own «لغة الإشارة» button (slot) looks up, in order: a link to its text on this
 * page, extra keys (for example the department's page), then a link to its text on every page.
 */
export function slotVideoKeys(pathname: string, text: string, extraKeys: string[] = []) {
  return [targetVideoKey(pathname, text), ...extraKeys, targetVideoKey(SITE_WIDE, text)];
}

/** The video for a slot, or a saved word video with exactly this name (for term cards). */
export function findSlotVideo(videos: Record<string, SignVideoRow>, keys: string[], text: string, matchLabels = false) {
  for (const key of keys) {
    const row = videos[key];
    if (row?.video_path) return { key, row };
  }
  if (matchLabels) {
    const name = normalizeSectionTitle(text);
    const entry = Object.entries(videos).find(([key, row]) => row.video_path && !key.startsWith("icon-tutorial:") && !key.startsWith("lecture-video:") && !key.startsWith("library-video:") && !key.startsWith("library-lecture-video:") && !key.startsWith("news-video:") && normalizeSectionTitle(row.label) === name);
    if (entry) return { key: entry[0], row: entry[1] };
  }
  return null;
}

/** Section headings (h2, h3) of a page, in page order, without duplicates. */
export function findSectionHeadings(root: ParentNode) {
  const seen = new Set<string>();
  const headings: { element: HTMLElement; title: string }[] = [];
  root.querySelectorAll<HTMLElement>("h2,h3").forEach((element) => {
    if (element.closest("[data-sign-language-ui],[role='dialog'],[aria-hidden='true'],nav,footer")) return;
    const title = normalizeSectionTitle(element.textContent ?? "");
    if (!title || seen.has(title)) return;
    seen.add(title);
    headings.push({ element, title });
  });
  return headings;
}

export type PageItem = { kind: LinkableKind; text: string; area: "top" | "page" | "bottom" };

/**
 * Everything on a page a video can be linked to, read from its server-rendered HTML (admin panel):
 * the header and main menu, the page's headings, texts, buttons, fields, tables..., and the footer.
 */
export function pageItemsFromHtml(html: string): PageItem[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const seen = new Set<string>();
  const items: PageItem[] = [];
  for (const { element, kind, text } of findLinkableElements(doc.body)) {
    if (seen.has(text)) continue;
    seen.add(text);
    const area = element.closest("#main") ? "page" : element.closest("footer") ? "bottom" : "top";
    items.push({ kind, text, area });
  }
  return items;
}

/** Section headings found in the server-rendered HTML of a page (used by the admin panel). */
export function sectionTitlesFromHtml(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return findSectionHeadings(doc.getElementById("main") ?? doc.body).map((heading) => heading.title);
}

/** Per page: is there a whole-page video, and how many elements or phrases are linked. */
export function pageCoverage(videos: Record<string, SignVideoRow>) {
  return SIGN_PAGES.map((page) => {
    const found = videosForPage(videos, page.path);
    const own = (list: PageVideo[]) => list.filter((video) => !video.siteWide).length;
    return { ...page, hasPageVideo: Boolean(found.page), sectionCount: own(found.targets) + own(found.phrases), otherCount: found.other.length };
  });
}
