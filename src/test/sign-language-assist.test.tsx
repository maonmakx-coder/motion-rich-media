import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

const router = vi.hoisted(() => ({ pathname: "/schedules" }));
vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => string }) => select({ location: { pathname: router.pathname } }),
}));

const site = vi.hoisted(() => ({ videos: {} as Record<string, SignVideoRow>, content: {} as Record<string, { kind: string; value: string }> }));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: site.videos, content: site.content }) }));

import { SignLanguageAssist } from "@/components/site/SignLanguageAssist";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

// A readable, URL-safe file name per key.
const file = (key: string) => `sign-library/${key.replace(/[^a-z0-9]+/gi, "-").replace(/-+$/, "")}-${key.length}.mp4`;
const played = (key: string) => `/api/public/media/sign-videos/${file(key)}`;

const row = (key: string, label: string, overrides: Partial<SignVideoRow> = {}): SignVideoRow => ({
  key, label, page: "sign-pages", description: "", lesson: "", video_path: file(key), file_name: "v.mp4", thumbnail_path: null, ...overrides,
});

function Page() {
  return (
    <div data-site-content>
      <header><a href="/student">تسجيل الدخول</a></header>
      <main id="main">
        <h1>الجدول الدراسي التفاعلي</h1>
        <section><h2>الجداول الدراسية</h2><p>نص قديم</p></section>
        <section><h2>مواعيد المحاضرات</h2><p>تبدأ الامتحانات يوم السبت.</p></section>
        <form aria-label="البحث في الجدول">
          <label htmlFor="dept">القسم</label>
          <select id="dept"><option>الكل</option></select>
          <button type="submit">عرض الجدول</button>
        </form>
      </main>
    </div>
  );
}

async function renderAssist(extra?: React.ReactNode) {
  render(<><Page />{extra}<SignLanguageAssist /></>);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const viewer = () => screen.getByRole("dialog", { name: /.+/ });
const src = (element: Element | null) => element?.querySelector("video")?.getAttribute("src") ?? "";

beforeEach(() => {
  router.pathname = "/schedules";
  site.content = {};
  site.videos = {
    "sign:/schedules": row("sign:/schedules", "شرح صفحة الجداول"),
    "sign:/schedules#الجداول الدراسية": row("sign:/schedules#الجداول الدراسية", "شرح قسم الجداول"),
    "sign:/schedules#عرض الجدول": row("sign:/schedules#عرض الجدول", "شرح زر العرض"),
    "sign:/schedules#القسم": row("sign:/schedules#القسم", "شرح خانة القسم"),
    "sign:/schedules#~الامتحانات": row("sign:/schedules#~الامتحانات", "كلمة الامتحانات"),
    "sign:*#تسجيل الدخول": row("sign:*#تسجيل الدخول", "شرح تسجيل الدخول"),
    "sign:*#بحث سريع": row("sign:*#بحث سريع", "شرح البحث"),
    "sign:/news": row("sign:/news", "شرح الأخبار"),
    "deaf-support:term:1": row("deaf-support:term:1", "يلا", { page: "/deaf-support" }),
    "icon-tutorial:schedule.filters": row("icon-tutorial:schedule.filters", "فلاتر", { page: "icon-tutorials" }),
  };
  // jsdom has no layout or media playback.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 100, bottom: 130, left: 600, right: 900, width: 300, height: 30, x: 600, y: 100, toJSON: () => ({}) } as DOMRect);
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLMediaElement) {
    this.dispatchEvent(new Event("play"));
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (this: HTMLMediaElement) {
    this.dispatchEvent(new Event("pause"));
  });
});

afterEach(() => vi.restoreAllMocks());

describe("the main «لغة الإشارة» button on the side of the screen", () => {
  it("is the only button there: no «ربط الفيديوهات» and nothing in its place", async () => {
    await renderAssist();
    const sign = screen.getByRole("button", { name: "لغة الإشارة" });
    expect(sign.parentElement?.className).toContain("fixed");
    expect(sign.parentElement?.querySelectorAll("button")).toHaveLength(1);
    expect(screen.queryByText("ربط الفيديوهات")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /ربط/ })).not.toBeInTheDocument();
  });

  it("opens the page's explanation at once in a large window, with the page's other videos", async () => {
    await renderAssist();
    fireEvent.click(screen.getByRole("button", { name: "لغة الإشارة" }));
    const window = viewer();
    expect(window).toHaveAttribute("aria-modal", "true");
    expect(within(window).getByRole("heading", { name: "شرح الجداول" })).toBeInTheDocument();
    expect(window).toHaveTextContent("يعرض الجدول الدراسي محاضرات النظري والعملي"); // a short description of the page
    expect(within(window).queryByText("لغة الإشارة")).not.toBeInTheDocument(); // the phrase is not repeated inside
    expect(src(window)).toBe(played("sign:/schedules"));
    expect(window.querySelector("video")).toHaveAttribute("autoplay");
    expect(window.querySelector("video")?.className).toContain("object-contain"); // never cropped or stretched
    // Other videos of this page (not of other pages, not icon tutorials).
    const others = within(window).getAllByRole("listitem").map((item) => item.textContent);
    expect(others).toEqual(expect.arrayContaining(["شرح صفحة الجداول", "شرح قسم الجداول", "شرح زر العرض", "كلمة الامتحانات", "شرح تسجيل الدخول"]));
    expect(others.join()).not.toContain("شرح الأخبار");
    fireEvent.click(within(window).getByRole("button", { name: "شرح زر العرض" }));
    expect(src(viewer())).toBe(played("sign:/schedules#عرض الجدول"));
  });

  it("uses the videos already saved for a page, such as the word videos of /deaf-support", async () => {
    router.pathname = "/deaf-support";
    await renderAssist();
    fireEvent.click(screen.getByRole("button", { name: "لغة الإشارة" }));
    expect(src(viewer())).toBe(played("deaf-support:term:1"));
  });

  it("does not play another part's video as if it were the page's explanation", async () => {
    router.pathname = "/library"; // only site-wide links (menu, header) apply here
    await renderAssist();
    fireEvent.click(screen.getByRole("button", { name: "لغة الإشارة" }));
    const window = viewer();
    expect(window.querySelector("video")).toBeNull();
    expect(within(window).getByRole("status")).toHaveTextContent("لم يُضف فيديو شرح لهذا القسم بعد.");
    fireEvent.click(within(window).getByRole("button", { name: "شرح تسجيل الدخول" }));
    expect(src(viewer())).toBe(played("sign:*#تسجيل الدخول"));
  });

  it("says so when a page has no video yet", async () => {
    router.pathname = "/gallery";
    site.videos = {};
    await renderAssist();
    fireEvent.click(screen.getByRole("button", { name: "لغة الإشارة" }));
    expect(within(viewer()).getByRole("status")).toHaveTextContent("لم يُضف فيديو شرح لهذا القسم بعد.");
  });
});

describe("the page name under «لغة الإشارة» on the side button", () => {
  const names: Array<[string, string]> = [["/", "الرئيسية"], ["/schedules", "الجداول"], ["/library", "المكتبة"], ["/news", "الأخبار"], ["/departments/art-education", "التربية الفنية"]];
  for (const [path, name] of names) {
    it(`${path} → «${name}»`, async () => {
      router.pathname = path;
      await renderAssist();
      const button = screen.getByRole("button", { name: "لغة الإشارة" });
      const label = within(button).getByTestId("sign-tab-page");
      expect(label).toHaveTextContent(name);
      expect(label.textContent).not.toContain("لغة الإشارة"); // the phrase is not repeated in the name
      expect(button).toHaveAccessibleDescription(name);
    });
  }
});

describe("the window's title follows the current page", () => {
  const pages: Array<[string, string]> = [
    ["/", "شرح الرئيسية"],
    ["/departments", "شرح الأقسام"],
    ["/schedules", "شرح الجداول"],
    ["/library", "شرح المكتبة"],
    ["/news", "شرح الأخبار"],
    ["/deaf-support", "شرح الصم وضعاف السمع"],
    ["/guide", "شرح دليل الطالب"],
    ["/student", "شرح حساب الطالب"],
  ];
  for (const [path, heading] of pages) {
    it(`${path} → «${heading}», with a description`, async () => {
      router.pathname = path;
      await renderAssist();
      fireEvent.click(screen.getByRole("button", { name: "لغة الإشارة" }));
      const window = viewer();
      expect(within(window).getByRole("heading", { level: 2 })).toHaveTextContent(heading);
      expect(window.querySelector("h2 + p")?.textContent?.length).toBeGreaterThan(20);
    });
  }
});

describe("the video window", () => {
  it("has play/pause, volume and full-screen controls", async () => {
    const fullscreen = vi.fn(() => Promise.resolve());
    HTMLElement.prototype.requestFullscreen = fullscreen;
    await renderAssist();
    fireEvent.click(screen.getByRole("button", { name: "لغة الإشارة" }));
    const window = viewer();
    const video = window.querySelector("video")!;
    expect(video).toHaveAttribute("controls");
    expect(within(window).queryByRole("button", { name: "تشغيل الفيديو" })).not.toBeInTheDocument(); // already playing

    fireEvent.click(within(window).getByRole("button", { name: "إيقاف مؤقت" }));
    expect(within(window).getByRole("button", { name: "تشغيل الفيديو" })).toBeInTheDocument(); // the large ▶
    fireEvent.click(within(window).getByRole("button", { name: "تشغيل الفيديو" }));
    expect(within(window).getByRole("button", { name: "إيقاف مؤقت" })).toBeInTheDocument();

    fireEvent.click(within(window).getByRole("button", { name: "كتم الصوت" }));
    expect(video.muted).toBe(true);
    fireEvent.change(within(window).getByLabelText("مستوى الصوت"), { target: { value: "0.4" } });
    expect(video.volume).toBeCloseTo(0.4);
    expect(video.muted).toBe(false);

    fireEvent.click(within(window).getByRole("button", { name: "ملء الشاشة" }));
    expect(fullscreen).toHaveBeenCalled();
  });

  it("returns to the same place on the page when closed", async () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    Object.defineProperty(window, "scrollY", { configurable: true, value: 640 });
    await renderAssist();
    const sign = screen.getByRole("button", { name: "لغة الإشارة" });
    sign.focus();
    fireEvent.click(sign);
    expect(document.documentElement.style.overflow).toBe("hidden"); // the page does not move behind the window
    fireEvent.click(within(viewer()).getByRole("button", { name: "إغلاق الفيديو والرجوع إلى الصفحة" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(scrollTo).toHaveBeenLastCalledWith(0, 640);
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.activeElement).toBe(sign);

    fireEvent.click(sign);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
  });
});

describe("the small «لغة الإشارة» button beside each linked element", () => {
  it("appears beside headings, buttons, fields, words and menu links — only where a video is linked", async () => {
    await renderAssist();
    for (const name of ["الجداول الدراسية", "عرض الجدول", "القسم", "الامتحانات", "تسجيل الدخول"]) {
      expect(screen.getByRole("button", { name: `شاهد الفيديو: شرح «${name}»` })).toHaveStyle({ position: "fixed" });
    }
    expect(screen.queryByRole("button", { name: "شاهد الفيديو: شرح «مواعيد المحاضرات»" })).not.toBeInTheDocument();
  });

  it("looks the same everywhere: a small blue «شاهد الفيديو ▶» button, no question mark", async () => {
    await renderAssist();
    const buttons = screen.getAllByRole("button", { name: /^شاهد الفيديو: شرح/ });
    for (const button of buttons) {
      expect(button.className).toBe(buttons[0]!.className);
      expect(button).toHaveTextContent("شاهد الفيديو");
      expect(button.className).toContain("bg-gradient-sea");
      expect(button.querySelector(".lucide-play")).not.toBeNull();
      expect(button.querySelector(".lucide-circle-help, .lucide-circle-question-mark")).toBeNull();
      expect(button.className).toContain("h-7");
    }
  });

  it("never lets two buttons cover each other, even when elements share a spot", async () => {
    await renderAssist();
    const boxes = screen.getAllByRole("button", { name: /^شاهد الفيديو: شرح/ }).map((button) => ({ x: parseFloat(button.style.left), y: parseFloat(button.style.top), w: 104, h: 28 }));
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
    }
  });

  it("opens that element's own video in the window", async () => {
    await renderAssist();
    fireEvent.click(screen.getByRole("button", { name: "شاهد الفيديو: شرح «عرض الجدول»" }));
    const window = viewer();
    expect(within(window).getByRole("heading", { name: "شرح زر العرض" })).toBeInTheDocument();
    expect(src(window)).toBe(played("sign:/schedules#عرض الجدول"));
    expect(window.querySelector("video")).toHaveAttribute("autoplay");
  });

  it("works inside the site's windows too, without closing them", async () => {
    const dialog = (
      <div role="dialog" aria-modal="true" aria-label="البحث">
        <button type="button">بحث سريع</button>
      </div>
    );
    await renderAssist(dialog);
    const button = screen.getByRole("button", { name: "شاهد الفيديو: شرح «بحث سريع»" });
    expect(Number(button.style.zIndex)).toBeGreaterThan(50);
    const outside = vi.fn();
    document.addEventListener("pointerdown", outside);
    fireEvent.pointerDown(button);
    expect(outside).not.toHaveBeenCalled(); // the site window does not see an outside click
    document.removeEventListener("pointerdown", outside);
  });

  it("opens the video over a site window (like search) without closing that window", async () => {
    const onOpenChange = vi.fn();
    await renderAssist(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>البحث</DialogTitle>
          <button type="button">بحث سريع</button>
        </DialogContent>
      </Dialog>,
    );
    const button = await screen.findByRole("button", { name: "شاهد الفيديو: شرح «بحث سريع»" });
    fireEvent.pointerDown(button);
    fireEvent.click(button);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByRole("dialog", { name: "شرح البحث" })).toBeInTheDocument(); // the video window
    expect(screen.getByRole("dialog", { name: "البحث" })).toBeInTheDocument(); // the search window stays
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it("follows the content: a changed text loses its button, nothing is deleted", async () => {
    await renderAssist();
    const heading = screen.getByRole("heading", { name: "الجداول الدراسية" });
    await act(async () => {
      heading.textContent = "جداول الفصل الثاني";
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByRole("button", { name: "شاهد الفيديو: شرح «الجداول الدراسية»" })).not.toBeInTheDocument();
    expect(site.videos["sign:/schedules#الجداول الدراسية"]).toBeDefined();
  });

  it("keeps applying the administrator's text changes to the page", async () => {
    // Same key format as before: page, tag and position among the page's text blocks
    // (here: the header link, h1, h2, then this paragraph).
    site.content = { "/schedules:p:3": { kind: "text", value: "نص معدل من الإدارة" } };
    await renderAssist();
    expect(screen.getByText("نص معدل من الإدارة")).toBeInTheDocument();
  });
});
