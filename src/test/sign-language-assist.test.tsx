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

// A readable, URL-safe file name per key.
const file = (key: string) => `sign-pages/${key.replace(/[^a-z0-9]+/gi, "-").replace(/-+$/, "")}-${key.length}.mp4`;
const played = (key: string) => `/api/public/media/sign-videos/${file(key)}`;

const row = (key: string, label: string, overrides: Partial<SignVideoRow> = {}): SignVideoRow => ({
  key, label, page: "sign-pages", description: "", lesson: "", video_path: file(key), file_name: "v.mp4", thumbnail_path: null, ...overrides,
});

function Page() {
  return (
    <div data-site-content>
      <main id="main">
        <h1>الجدول الدراسي التفاعلي</h1>
        <section><h2>الجداول الدراسية</h2><p>نص قديم</p></section>
        <section><h2>مواعيد المحاضرات</h2></section>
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
  router.pathname = "/schedules";
  site.content = {};
  site.videos = {
    "sign:/schedules": row("sign:/schedules", "شرح صفحة الجداول"),
    "sign:/schedules#الجداول الدراسية": row("sign:/schedules#الجداول الدراسية", "شرح قسم الجداول"),
    "sign:/news": row("sign:/news", "شرح الأخبار"),
    "icon-tutorial:schedule.filters": row("icon-tutorial:schedule.filters", "فلاتر", { page: "icon-tutorials" }),
  };
  // jsdom has no layout: give headings a size so they count as visible.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 100, bottom: 130, left: 600, right: 900, width: 300, height: 30, x: 600, y: 100, toJSON: () => ({}) } as DOMRect);
});

afterEach(() => vi.restoreAllMocks());

describe("sign-language button beside the screen", () => {
  it("shows «شاهد الفيديو» right beside «لغة الإشارة» and plays the page's explanation at once", async () => {
    await renderAssist();
    const sign = screen.getByRole("button", { name: "لغة الإشارة" });
    const watch = screen.getByRole("button", { name: "شاهد الفيديو: شرح الجداول ومواعيد المحاضرات بلغة الإشارة" });
    expect(sign.parentElement).toBe(watch.parentElement); // same side dock, next to each other
    expect(sign.parentElement?.className).toContain("fixed");

    fireEvent.click(watch);
    const panel = screen.getByRole("dialog", { name: /لغة الإشارة: الجداول ومواعيد المحاضرات/ });
    const video = panel.querySelector("video");
    expect(src(video)).toBe(played("sign:/schedules"));
    expect(video).toHaveAttribute("autoplay");
  });

  it("opens the page's videos with «لغة الإشارة», lets the student pick a section, and closes with Escape", async () => {
    await renderAssist();
    fireEvent.click(screen.getByRole("button", { name: "لغة الإشارة" }));
    const panel = screen.getByRole("dialog", { name: /لغة الإشارة:/ });
    expect(src(panel.querySelector("video"))).toBe(played("sign:/schedules"));
    const items = within(panel).getAllByRole("listitem").map((item) => item.textContent);
    expect(items).toHaveLength(2); // no videos of other pages and no icon tutorials
    expect(items[1]).toContain("القسم: الجداول الدراسية");

    fireEvent.click(within(panel).getByRole("button", { name: /شرح قسم الجداول/ }));
    expect(src(panel.querySelector("video"))).toBe(played("sign:/schedules#الجداول الدراسية"));

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /لغة الإشارة:/ })).not.toBeInTheDocument();
  });

  it("puts «شاهد الفيديو» beside each section heading that has a video, and plays it there", async () => {
    await renderAssist();
    const button = screen.getByRole("button", { name: "شاهد فيديو شرح «الجداول الدراسية» بلغة الإشارة" });
    expect(button.style.position).toBe("absolute");
    expect(button.style.transform).toBe("translate(-100%, -50%)"); // on the same line as the heading
    expect(screen.queryByRole("button", { name: /«مواعيد المحاضرات»/ })).not.toBeInTheDocument(); // no video saved

    fireEvent.click(button);
    const player = screen.getByRole("dialog", { name: "فيديو لغة الإشارة: شرح قسم الجداول" });
    expect(src(player.querySelector("video"))).toBe(played("sign:/schedules#الجداول الدراسية"));
    expect(player.querySelector("video")).toHaveAttribute("autoplay");
    fireEvent.click(within(player).getByRole("button", { name: "إغلاق الفيديو" }));
    expect(screen.queryByRole("dialog", { name: /فيديو لغة الإشارة/ })).not.toBeInTheDocument();
  });

  it("uses the videos already saved for a page, such as the word videos of /deaf-support", async () => {
    router.pathname = "/deaf-support";
    site.videos = { "deaf-support:term:1": row("deaf-support:term:1", "يلا", { page: "/deaf-support" }) };
    await renderAssist();
    fireEvent.click(screen.getByRole("button", { name: /شاهد الفيديو: شرح الصم وضعاف السمع/ }));
    expect(src(screen.getByRole("dialog", { name: /لغة الإشارة:/ }).querySelector("video"))).toBe(played("deaf-support:term:1"));
  });

  it("says so when a page has no video yet, without a watch button", async () => {
    router.pathname = "/gallery";
    await renderAssist();
    expect(screen.queryByRole("button", { name: /^شاهد الفيديو/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "لغة الإشارة" }));
    expect(screen.getByRole("status")).toHaveTextContent("لم يُضف فيديو شرح بلغة الإشارة لهذه الصفحة بعد.");
  });

  it("keeps applying the administrator's text changes to the page", async () => {
    // Same key format as before: page, tag and position among the page's text blocks.
    site.content = { "/schedules:p:2": { kind: "text", value: "نص معدل من الإدارة" } };
    await renderAssist();
    expect(screen.getByText("نص معدل من الإدارة")).toBeInTheDocument();
  });
});
