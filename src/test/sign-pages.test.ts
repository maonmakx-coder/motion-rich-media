import { beforeEach, describe, expect, it } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";
import {
  SIGN_PAGES,
  containsPhrase,
  elementSignText,
  findSectionHeadings,
  libraryVideos,
  matchTargets,
  normalizePath,
  pageCoverage,
  pageItemsFromHtml,
  pageVideoKey,
  parseSignKey,
  sectionTitlesFromHtml,
  targetVideoKey,
  videosForPage,
} from "@/lib/sign-pages";

const row = (key: string, overrides: Partial<SignVideoRow> = {}): SignVideoRow => ({
  key,
  label: key,
  page: "sign-pages",
  description: "",
  lesson: "",
  video_path: `sign-library/${key.length}.mp4`,
  file_name: "v.mp4",
  thumbnail_path: null,
  ...overrides,
});

// The real kinds of rows saved today: word videos of /deaf-support and icon tutorials.
const saved: Record<string, SignVideoRow> = {
  "deaf-support:term:1": row("deaf-support:term:1", { label: "يلا", page: "/deaf-support", video_path: "admin/yalla.mp4" }),
  "ا": row("ا", { label: "بلاتن", page: "/deaf-support", video_path: "admin/b.mp4" }),
  "icon-tutorial:schedule.filters": row("icon-tutorial:schedule.filters", { page: "icon-tutorials", video_path: "icon-tutorials/f.mp4" }),
};

describe("link keys", () => {
  it("normalizes page paths", () => {
    expect(normalizePath("/schedules/")).toBe("/schedules");
    expect(normalizePath("deaf-support")).toBe("/deaf-support");
    expect(normalizePath("/news?x=1#top")).toBe("/news");
    expect(normalizePath("/")).toBe("/");
  });

  it("builds keys for a page, an element text, a phrase, and the whole site", () => {
    expect(pageVideoKey("/library/")).toBe("sign:/library");
    expect(targetVideoKey("/library", "  الكتب\u200f   والمراجع ")).toBe("sign:/library#الكتب والمراجع");
    expect(targetVideoKey("/library", "مرجع", true)).toBe("sign:/library#~مرجع");
    expect(targetVideoKey("*", "تسجيل الدخول")).toBe("sign:*#تسجيل الدخول");
    expect(targetVideoKey("/departments/art-education", "x".repeat(400)).length).toBeLessThanOrEqual(300);
  });

  it("reads keys back", () => {
    expect(parseSignKey("sign:/news")).toEqual({ scope: "/news", target: null, phrase: false });
    expect(parseSignKey("sign:/news#آخر الأخبار")).toEqual({ scope: "/news", target: "آخر الأخبار", phrase: false });
    expect(parseSignKey("sign:*#~الامتحانات")).toEqual({ scope: "*", target: "الامتحانات", phrase: true });
    expect(parseSignKey("deaf-support:term:1")).toBeNull();
  });

  it("lists every page of the site, including each department", () => {
    const paths = SIGN_PAGES.map((page) => page.path);
    expect(paths).toEqual(expect.arrayContaining(["/", "/departments", "/guide", "/deaf-support", "/schedules", "/library", "/news", "/gallery", "/student", "/departments/art-education"]));
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe("videos for the current page", () => {
  const videos = {
    ...saved,
    "sign:/deaf-support": row("sign:/deaf-support", { label: "شرح الصفحة" }),
    "sign:/deaf-support#فيديوهات لغة الإشارة": row("sign:/deaf-support#فيديوهات لغة الإشارة", { label: "شرح القسم" }),
    "sign:/deaf-support#~الإشارة": row("sign:/deaf-support#~الإشارة", { label: "كلمة الإشارة" }),
    "sign:*#تسجيل الدخول": row("sign:*#تسجيل الدخول", { label: "عام" }),
    "sign:*#فيديوهات لغة الإشارة": row("sign:*#فيديوهات لغة الإشارة", { label: "عام للقسم" }),
    "sign:/news": row("sign:/news"),
    "sign-library:1": row("sign-library:1", { label: "فيديو في المكتبة", page: "sign-library" }),
  };

  it("puts the page explanation first, then linked content, words, and older page videos", () => {
    const found = videosForPage(videos, "/deaf-support");
    expect(found.primary?.key).toBe("sign:/deaf-support");
    expect(found.targets.map((video) => [video.target, video.siteWide])).toEqual([["فيديوهات لغة الإشارة", false], ["تسجيل الدخول", true]]);
    expect(found.phrases.map((video) => video.target)).toEqual(["الإشارة"]);
    expect(found.other.map((video) => video.title)).toEqual(["بلاتن", "يلا"]);
    const keys = found.all.map((video) => video.key);
    expect(keys).not.toContain("icon-tutorial:schedule.filters");
    expect(keys).not.toContain("sign:/news");
    expect(keys).not.toContain("sign-library:1"); // library videos show only where they are linked
    expect(keys).not.toContain("sign:*#فيديوهات لغة الإشارة"); // the page's own link wins
  });

  it("shows site-wide links on every page", () => {
    expect(videosForPage(videos, "/library").targets.map((video) => video.target)).toEqual(["تسجيل الدخول", "فيديوهات لغة الإشارة"]);
  });

  it("still offers the saved word videos of /deaf-support when no page video exists", () => {
    expect(videosForPage(saved, "/deaf-support").primary?.title).toBe("بلاتن");
    expect(videosForPage(saved, "/schedules").primary).toBeNull();
  });

  it("ignores rows without an uploaded file", () => {
    expect(videosForPage({ "sign:/news": row("sign:/news", { video_path: null }) }, "/news").all).toEqual([]);
  });

  it("reports which pages have explanations", () => {
    const coverage = pageCoverage({ "sign:/news": row("sign:/news"), "sign:/news#آخر الأخبار": row("sign:/news#آخر الأخبار"), "sign:*#بحث": row("sign:*#بحث") });
    expect(coverage.find((page) => page.path === "/news")).toMatchObject({ hasPageVideo: true, sectionCount: 1 });
    expect(coverage.find((page) => page.path === "/library")).toMatchObject({ hasPageVideo: false, sectionCount: 0 });
  });

  it("lists each stored video once in the library, under its original name", () => {
    const list = libraryVideos({
      ...saved,
      "sign:/news#الأخبار": row("sign:/news#الأخبار", { label: "رابط", video_path: "admin/yalla.mp4" }),
    });
    expect(list.map((video) => video.label)).toEqual(["بلاتن", "يلا", "icon-tutorial:schedule.filters"]);
    expect(list.find((video) => video.videoPath === "admin/yalla.mp4")?.sourceKey).toBe("deaf-support:term:1");
  });
});

describe("page content", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div data-site-content>
        <header><a href="/student">تسجيل الدخول</a></header>
        <main id="main">
          <h2>الجداول الدراسية</h2>
          <p>اختر القسم ثم اضغط عرض لمعرفة مواعيد الامتحانات والمحاضرات.</p>
          <ul><li><a href="/x">مواعيد المحاضرات</a></li></ul>
          <form aria-label="نموذج الشكوى">
            <label for="mail">البريد الإلكتروني</label><input id="mail" />
            <input placeholder="رقم الهاتف" />
            <label>نوع المحاضرة<select><option>نظري</option><option>عملي</option></select></label>
            <button type="submit">إرسال</button>
            <button aria-label="إغلاق النافذة">×</button>
          </form>
          <table><caption>جدول الفرقة الأولى</caption><tr><th>اليوم</th><td>السبت</td></tr></table>
          <img src="a.jpg" alt="مبنى الكلية" />
          <p>الامتحانات\u200cالالكترونية</p>
        </main>
        <div data-sign-language-ui><button>لغة الإشارة</button></div>
      </div>`;
  });

  const el = (selector: string) => document.querySelector(selector)!;

  it("identifies every kind of element by what a visitor reads", () => {
    expect(elementSignText(el("h2"))).toBe("الجداول الدراسية");
    expect(elementSignText(el("#mail"))).toBe("البريد الإلكتروني");
    expect(elementSignText(el("input[placeholder]"))).toBe("رقم الهاتف");
    expect(elementSignText(el("button[aria-label]"))).toBe("إغلاق النافذة");
    expect(elementSignText(el("table"))).toBe("جدول الفرقة الأولى");
    expect(elementSignText(el("img"))).toBe("مبنى الكلية");
    expect(elementSignText(el("form"))).toBe("نموذج الشكوى");
    // A label around a dropdown: the options are not part of its text.
    expect(elementSignText(el("form label:not([for])"))).toBe("نوع المحاضرة");
    expect(elementSignText(el("form label select"))).toBe("نوع المحاضرة");
  });

  it("matches links by content, keeps the innermost element, and skips the sign-language tools", () => {
    const videos = videosForPage({
      "sign:*#تسجيل الدخول": row("sign:*#تسجيل الدخول"),
      "sign:/schedules#مواعيد المحاضرات": row("sign:/schedules#مواعيد المحاضرات"),
      "sign:/schedules#البريد الإلكتروني": row("sign:/schedules#البريد الإلكتروني"),
      "sign:/schedules#لغة الإشارة": row("sign:/schedules#لغة الإشارة"),
      "sign:/schedules#~الامتحانات": row("sign:/schedules#~الامتحانات"),
    }, "/schedules");
    const matches = matchTargets(document, videos.targets, videos.phrases).map((match) => [match.video.target, match.element.tagName, match.kind]);
    expect(matches).toEqual(expect.arrayContaining([
      ["تسجيل الدخول", "A", "link"],
      ["مواعيد المحاضرات", "A", "link"], // not the <li> around it
      ["البريد الإلكتروني", "LABEL", "label"], // a field named by its label: one button, beside the label
      ["الامتحانات", "P", "text"],
    ]));
    expect(matches.filter(([target]) => target === "مواعيد المحاضرات")).toHaveLength(1);
    expect(matches.filter(([target]) => target === "البريد الإلكتروني")).toHaveLength(1);
    expect(matches.some(([target]) => target === "لغة الإشارة")).toBe(false);
  });

  it("follows content when it moves, and stops showing (without deleting the link) when its text changes", () => {
    const videos = videosForPage({ "sign:/schedules#الجداول الدراسية": row("sign:/schedules#الجداول الدراسية") }, "/schedules");
    const main = el("main");
    main.appendChild(el("h2")); // the heading moves to the end of the page
    expect(matchTargets(document, videos.targets, [])[0]?.element).toBe(main.lastElementChild);
    el("h2").textContent = "جداول العام الجديد";
    expect(matchTargets(document, videos.targets, [])).toEqual([]);
    expect(videos.targets).toHaveLength(1);
  });

  it("gives an element with its own explanation no extra buttons for the words inside it", () => {
    const videos = videosForPage({
      "sign:/schedules#الجداول الدراسية": row("sign:/schedules#الجداول الدراسية"),
      "sign:/schedules#~الجداول": row("sign:/schedules#~الجداول"),
    }, "/schedules");
    expect(matchTargets(document, videos.targets, videos.phrases).map((match) => [match.video.key, match.element.tagName])).toEqual([["sign:/schedules#الجداول الدراسية", "H2"]]);
  });

  it("finds a word or phrase only as whole words", () => {
    expect(containsPhrase("مواعيد الامتحانات والمحاضرات", "الامتحانات")).toBe(true);
    expect(containsPhrase("الامتحانات\u200cالالكترونية", "الامتحانات")).toBe(true);
    expect(containsPhrase("والامتحانات", "الامتحانات")).toBe(false);
  });

  it("lists everything on a page for the admin panel: menu, content and footer", () => {
    const items = pageItemsFromHtml(`<html><body>
      <div role="toolbar"><button aria-label="تكبير الخط">+</button></div>
      <header><nav><a href="/news">الأخبار</a></nav><button aria-label="بحث في الموقع">بحث</button></header>
      <main id="main"><h2>الجداول الدراسية</h2><label>القسم<select><option>الكل</option></select></label><button>عرض</button><a href="/news">الأخبار</a></main>
      <footer><a href="/contact">تواصل معنا</a></footer>
    </body></html>`);
    expect(items).toEqual([
      { kind: "button", text: "تكبير الخط", area: "top" },
      { kind: "link", text: "الأخبار", area: "top" },
      { kind: "button", text: "بحث في الموقع", area: "top" },
      { kind: "heading", text: "الجداول الدراسية", area: "page" },
      { kind: "label", text: "القسم", area: "page" },
      { kind: "button", text: "عرض", area: "page" },
      { kind: "link", text: "تواصل معنا", area: "bottom" },
    ]);
  });
});

describe("section headings", () => {
  const html = `<!doctype html><html><body>
    <nav><h2>قائمة</h2></nav>
    <main id="main">
      <h1>عنوان الصفحة</h1>
      <section><h2> الجداول   الدراسية </h2><h3>الفرقة الأولى</h3></section>
      <h2>الجداول الدراسية</h2>
      <div role="dialog"><h2>نافذة</h2></div>
      <div data-sign-language-ui><h2>شاهد الترجمة الإشارية: الجداول</h2></div>
      <h3></h3>
    </main>
    <footer><h2>تواصل معنا</h2></footer>
  </body></html>`;

  it("reads the page's section headings in order, once each, without menus or dialogs", () => {
    expect(sectionTitlesFromHtml(html)).toEqual(["الجداول الدراسية", "الفرقة الأولى"]);
  });

  it("finds the same headings in the live page", () => {
    document.body.innerHTML = html.replace(/<!doctype html><html><body>|<\/body><\/html>/g, "");
    expect(findSectionHeadings(document.getElementById("main")!).map((heading) => heading.title)).toEqual(["الجداول الدراسية", "الفرقة الأولى"]);
  });
});
