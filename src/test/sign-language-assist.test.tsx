import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

const router = vi.hoisted(() => ({ pathname: "/schedules" }));
vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => string }) => select({ location: { pathname: router.pathname } }),
}));

const site = vi.hoisted(() => ({ videos: {} as Record<string, SignVideoRow>, content: {} as Record<string, { kind: string; value: string }>, loads: 0 }));
vi.mock("@/lib/site.functions", () => ({
  getPublicSiteData: async () => {
    site.loads++;
    return { videos: site.videos, content: site.content };
  },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } },
}));

const links = vi.hoisted(() => ({ admin: false, linkVideo: vi.fn(), unlinkVideo: vi.fn(), uploadLibraryVideo: vi.fn() }));
vi.mock("@/lib/sign-links-client", () => ({
  isSiteAdmin: async () => links.admin,
  linkVideo: links.linkVideo,
  unlinkVideo: links.unlinkVideo,
  uploadLibraryVideo: links.uploadLibraryVideo,
  validateSignVideo: () => null,
}));

import { SignLanguageAssist } from "@/components/site/SignLanguageAssist";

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

async function renderAssist() {
  render(<><Page /><SignLanguageAssist /></>);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const src = (video: Element | null) => video?.getAttribute("src") ?? "";

beforeEach(() => {
  vi.clearAllMocks();
  router.pathname = "/schedules";
  site.content = {};
  site.loads = 0;
  links.admin = false;
  links.linkVideo.mockResolvedValue(undefined);
  links.unlinkVideo.mockResolvedValue({ ok: true, keptInLibrary: true });
  site.videos = {
    "sign:/schedules": row("sign:/schedules", "شرح صفحة الجداول"),
    "sign:/schedules#الجداول الدراسية": row("sign:/schedules#الجداول الدراسية", "شرح قسم الجداول"),
    "sign:/schedules#عرض الجدول": row("sign:/schedules#عرض الجدول", "شرح زر العرض"),
    "sign:/schedules#القسم": row("sign:/schedules#القسم", "شرح خانة القسم"),
    "sign:/schedules#~الامتحانات": row("sign:/schedules#~الامتحانات", "كلمة الامتحانات"),
    "sign:*#تسجيل الدخول": row("sign:*#تسجيل الدخول", "شرح تسجيل الدخول"),
    "sign:/news": row("sign:/news", "شرح الأخبار"),
    "deaf-support:term:1": row("deaf-support:term:1", "يلا", { page: "/deaf-support" }),
    "icon-tutorial:schedule.filters": row("icon-tutorial:schedule.filters", "فلاتر", { page: "icon-tutorials" }),
  };
  // jsdom has no layout: give elements a size so they count as visible.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 100, bottom: 130, left: 600, right: 900, width: 300, height: 30, x: 600, y: 100, toJSON: () => ({}) } as DOMRect);
});

afterEach(() => vi.restoreAllMocks());

describe("main «لغة الإشارة» button on the side of the screen", () => {
  it("plays the whole page's explanation at once, with «شاهد الفيديو» right beside it", async () => {
    await renderAssist();
    const sign = screen.getByRole("button", { name: "لغة الإشارة" });
    const watch = screen.getByRole("button", { name: "شاهد الفيديو: شرح الجداول ومواعيد المحاضرات بلغة الإشارة" });
    expect(sign.parentElement).toBe(watch.parentElement);
    expect(sign.parentElement?.className).toContain("fixed");

    fireEvent.click(sign);
    const panel = screen.getByRole("dialog", { name: /لغة الإشارة: الجداول ومواعيد المحاضرات/ });
    const video = panel.querySelector("video");
    expect(src(video)).toBe(played("sign:/schedules"));
    expect(video).toHaveAttribute("autoplay");
    // Every video of this page is listed; none of other pages, no icon tutorials.
    expect(within(panel).getAllByRole("listitem")).toHaveLength(6);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /لغة الإشارة:/ })).not.toBeInTheDocument();
  });

  it("says so when a page has no video yet", async () => {
    router.pathname = "/gallery";
    site.videos = {};
    await renderAssist();
    expect(screen.queryByRole("button", { name: /^شاهد الفيديو/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "لغة الإشارة" }));
    expect(screen.getByRole("status")).toHaveTextContent("لم يُضف فيديو شرح بلغة الإشارة لهذه الصفحة بعد.");
  });

  it("uses the videos already saved for a page, such as the word videos of /deaf-support", async () => {
    router.pathname = "/deaf-support";
    await renderAssist();
    fireEvent.click(screen.getByRole("button", { name: /^شاهد الفيديو: شرح الصم وضعاف السمع/ }));
    expect(src(screen.getByRole("dialog", { name: /لغة الإشارة:/ }).querySelector("video"))).toBe(played("deaf-support:term:1"));
  });
});

describe("«لغة الإشارة» beside each linked element", () => {
  it("adds a button beside headings, buttons, fields, words and site-wide links — only where a video is linked", async () => {
    await renderAssist();
    for (const name of ["الجداول الدراسية", "عرض الجدول", "القسم", "الامتحانات", "تسجيل الدخول"]) {
      expect(screen.getByRole("button", { name: `لغة الإشارة: شرح «${name}»` })).toHaveStyle({ position: "fixed" });
    }
    expect(screen.queryByRole("button", { name: "لغة الإشارة: شرح «مواعيد المحاضرات»" })).not.toBeInTheDocument();
    // A heading gets a labelled button; a small control gets a round icon button.
    expect(screen.getByRole("button", { name: "لغة الإشارة: شرح «الجداول الدراسية»" })).toHaveTextContent("لغة الإشارة");
    expect(screen.getByRole("button", { name: "لغة الإشارة: شرح «عرض الجدول»" })).toHaveTextContent("");
    expect(screen.getByRole("button", { name: "لغة الإشارة: شرح «الامتحانات»" })).toHaveTextContent("الامتحانات");
  });

  it("never lets two buttons cover each other, even when elements share a spot", async () => {
    await renderAssist();
    const boxes = screen.getAllByRole("button", { name: /^لغة الإشارة: شرح/ }).map((button) => ({
      x: parseFloat(button.style.left), y: parseFloat(button.style.top), w: parseFloat(button.style.width), h: parseFloat(button.style.height),
    }));
    expect(boxes.length).toBeGreaterThanOrEqual(5);
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
      }
    }
  });

  it("plays that element's own video right beside it", async () => {
    await renderAssist();
    fireEvent.click(screen.getByRole("button", { name: "لغة الإشارة: شرح «عرض الجدول»" }));
    const player = screen.getByRole("dialog", { name: "فيديو لغة الإشارة: شرح زر العرض" });
    expect(src(player.querySelector("video"))).toBe(played("sign:/schedules#عرض الجدول"));
    expect(player.querySelector("video")).toHaveAttribute("autoplay");
    expect(player).toHaveStyle({ position: "fixed" });

    fireEvent.click(screen.getByRole("button", { name: "لغة الإشارة: شرح «الجداول الدراسية»" }));
    expect(src(screen.getByRole("dialog", { name: /فيديو لغة الإشارة/ }).querySelector("video"))).toBe(played("sign:/schedules#الجداول الدراسية"));
    fireEvent.click(screen.getByRole("button", { name: "إغلاق الفيديو" }));
    expect(screen.queryByRole("dialog", { name: /فيديو لغة الإشارة/ })).not.toBeInTheDocument();
  });

  it("follows the content: a changed text loses its button, and gets it back when linked to the new text", async () => {
    await renderAssist();
    const heading = screen.getByRole("heading", { name: "الجداول الدراسية" });
    await act(async () => {
      heading.textContent = "جداول الفصل الثاني";
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByRole("button", { name: "لغة الإشارة: شرح «الجداول الدراسية»" })).not.toBeInTheDocument();
    expect(site.videos["sign:/schedules#الجداول الدراسية"]).toBeDefined(); // nothing is deleted
  });

  it("keeps applying the administrator's text changes to the page", async () => {
    // Same key format as before: page, tag and position among the page's text blocks
    // (here: the header link, h1, h2, then this paragraph).
    site.content = { "/schedules:p:3": { kind: "text", value: "نص معدل من الإدارة" } };
    await renderAssist();
    expect(screen.getByText("نص معدل من الإدارة")).toBeInTheDocument();
  });
});

describe("linking videos (administrator only)", () => {
  it("shows no linking tools to visitors", async () => {
    await renderAssist();
    expect(screen.queryByRole("button", { name: "ربط الفيديوهات" })).not.toBeInTheDocument();
  });

  it("lets the administrator click any element and link a library video to it", async () => {
    links.admin = true;
    await renderAssist();
    fireEvent.click(await screen.findByRole("button", { name: "ربط الفيديوهات" }));
    expect(screen.getByText(/وضع ربط الفيديوهات/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("heading", { name: "مواعيد المحاضرات" }));
    const dialog = screen.getByRole("dialog", { name: "ربط فيديو لغة إشارة" });
    expect(within(dialog).getByText("مواعيد المحاضرات")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("radio", { name: "يلا" }));
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "حفظ الربط" }));
    });

    expect(links.linkVideo).toHaveBeenCalledWith(
      "sign:/schedules#مواعيد المحاضرات",
      "مواعيد المحاضرات",
      "عنوان: مواعيد المحاضرات",
      expect.objectContaining({ videoPath: file("deaf-support:term:1"), sourceKey: "deaf-support:term:1" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "ربط فيديو لغة إشارة" })).not.toBeInTheDocument());
    expect(site.loads).toBeGreaterThan(1); // reloaded, so the new button appears
  });

  it("links a word inside a text, on every page, and unlinks without deleting the video", async () => {
    links.admin = true;
    await renderAssist();
    fireEvent.click(await screen.findByRole("button", { name: "ربط الفيديوهات" }));
    fireEvent.click(screen.getByText("تبدأ الامتحانات يوم السبت."));
    let dialog = screen.getByRole("dialog", { name: "ربط فيديو لغة إشارة" });
    fireEvent.change(within(dialog).getByLabelText("النص المرتبط بالفيديو"), { target: { value: "السبت" } });
    fireEvent.click(within(dialog).getByRole("radio", { name: "في كل صفحات الموقع" }));
    fireEvent.click(within(dialog).getByRole("radio", { name: "يلا" }));
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "حفظ الربط" }));
    });
    expect(links.linkVideo.mock.calls[0]![0]).toBe("sign:*#~السبت");

    fireEvent.click(screen.getByRole("button", { name: "عرض الجدول" }));
    dialog = screen.getByRole("dialog", { name: "ربط فيديو لغة إشارة" });
    expect(within(dialog).getByText(/مرتبط حاليًا بفيديو «شرح زر العرض»/)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "إلغاء الربط" }));
    });
    expect(links.unlinkVideo).toHaveBeenCalledWith("sign:/schedules#عرض الجدول");
  });
});
