import { describe, expect, it } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";
import {
  SIGN_PAGES,
  findSectionHeadings,
  normalizePath,
  pageCoverage,
  pageVideoKey,
  sectionTitlesFromHtml,
  sectionVideoKey,
  videosForPage,
} from "@/lib/sign-pages";

const row = (key: string, overrides: Partial<SignVideoRow> = {}): SignVideoRow => ({
  key,
  label: key,
  page: "sign-pages",
  description: "",
  lesson: "",
  video_path: `sign-pages/${key.length}.mp4`,
  file_name: "v.mp4",
  thumbnail_path: null,
  ...overrides,
});

// The real kinds of rows saved today: word videos of /deaf-support and icon tutorials.
const saved: Record<string, SignVideoRow> = {
  "deaf-support:term:1": row("deaf-support:term:1", { label: "يلا", page: "/deaf-support" }),
  "ا": row("ا", { label: "بلاتن", page: "/deaf-support" }),
  "icon-tutorial:schedule.filters": row("icon-tutorial:schedule.filters", { page: "icon-tutorials" }),
};

describe("sign-language video keys", () => {
  it("normalizes page paths", () => {
    expect(normalizePath("/schedules/")).toBe("/schedules");
    expect(normalizePath("deaf-support")).toBe("/deaf-support");
    expect(normalizePath("/news?x=1#top")).toBe("/news");
    expect(normalizePath("/")).toBe("/");
  });

  it("builds one key per page and per section heading", () => {
    expect(pageVideoKey("/library/")).toBe("sign:/library");
    expect(sectionVideoKey("/library", "  الكتب\u200f   والمراجع ")).toBe("sign:/library#الكتب والمراجع");
    expect(sectionVideoKey("/departments/art-education", "x".repeat(400)).length).toBeLessThanOrEqual(300);
  });

  it("lists every page of the site, including each department", () => {
    const paths = SIGN_PAGES.map((page) => page.path);
    expect(paths).toEqual(expect.arrayContaining(["/", "/departments", "/guide", "/deaf-support", "/schedules", "/library", "/news", "/gallery", "/student", "/departments/art-education"]));
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe("videos for the current page", () => {
  it("puts the whole-page explanation first, then sections, then older page videos", () => {
    const videos = {
      ...saved,
      "sign:/deaf-support": row("sign:/deaf-support", { label: "شرح الصفحة" }),
      "sign:/deaf-support#فيديوهات لغة الإشارة": row("sign:/deaf-support#فيديوهات لغة الإشارة", { label: "شرح القسم" }),
      "sign:/news": row("sign:/news"),
    };
    const found = videosForPage(videos, "/deaf-support");
    expect(found.primary?.key).toBe("sign:/deaf-support");
    expect(found.sections.map((video) => video.section)).toEqual(["فيديوهات لغة الإشارة"]);
    expect(found.other.map((video) => video.title)).toEqual(["بلاتن", "يلا"]);
    expect(found.all.map((video) => video.key)).not.toContain("icon-tutorial:schedule.filters");
    expect(found.all.map((video) => video.key)).not.toContain("sign:/news");
  });

  it("still offers the saved word videos of /deaf-support when no page video exists", () => {
    expect(videosForPage(saved, "/deaf-support").primary?.title).toBe("بلاتن");
    expect(videosForPage(saved, "/schedules").primary).toBeNull();
  });

  it("ignores rows without an uploaded file", () => {
    expect(videosForPage({ "sign:/news": row("sign:/news", { video_path: null }) }, "/news").all).toEqual([]);
  });

  it("reports which pages have explanations", () => {
    const coverage = pageCoverage({ "sign:/news": row("sign:/news"), "sign:/news#آخر الأخبار": row("sign:/news#آخر الأخبار") });
    expect(coverage.find((page) => page.path === "/news")).toMatchObject({ hasPageVideo: true, sectionCount: 1 });
    expect(coverage.find((page) => page.path === "/library")).toMatchObject({ hasPageVideo: false, sectionCount: 0 });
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
      <div data-sign-language-ui><h2>لغة الإشارة: الجداول</h2></div>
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
