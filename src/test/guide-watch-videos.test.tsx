import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: Record<string, unknown>) => ({ options }),
  Link: ({ children, to, className }: { children: React.ReactNode; to: string; className?: string }) => <a href={to} className={className}>{children}</a>,
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => string }) => select({ location: { pathname: "/guide" } }),
}));
const site = vi.hoisted(() => ({ videos: {} as Record<string, SignVideoRow> }));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: site.videos, content: {} }) }));

import { Route } from "@/routes/guide";
import { resetPublicSignVideos } from "@/lib/public-sign-videos";
import { findLinkableElements, matchTargets, pageVideoKey, targetVideoKey, videosForPage } from "@/lib/sign-pages";

const GuidePage = (Route as unknown as { options: { component: () => React.ReactElement } }).options.component;
const row = (key: string, label: string, file = "video"): SignVideoRow => ({ key, label, page: "sign-pages", description: "", lesson: "", video_path: `sign-library/${file}.mp4`, file_name: "v.mp4", thumbnail_path: null });
const STEPS = ["التنسيق", "اختبارات القدرات", "تجهيز الأوراق", "التسجيل بالكلية", "الالتحاق بالقسم", "بداية الدراسة"];

async function renderGuide() {
  const view = render(<GuidePage />);
  await act(async () => {
    for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return view;
}

async function openVideo(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: `شاهد الترجمة الإشارية: ${name}` }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const dialog = screen.getByRole("dialog");
  const result = { source: dialog.querySelector("video")?.getAttribute("src") ?? null, text: dialog.textContent ?? "" };
  fireEvent.keyDown(document, { key: "Escape" });
  await act(async () => {});
  return result;
}

beforeEach(() => {
  site.videos = {};
  resetPublicSignVideos();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
  globalThis.IntersectionObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  } as unknown as typeof IntersectionObserver;
});

describe("«دليل الطالب الجديد»: «شاهد الترجمة الإشارية ▶» only where the admin saved a video", () => {
  it("shows no button and no empty space for steps without a saved video, and keeps every title", async () => {
    await renderGuide();
    expect(screen.queryAllByRole("button", { name: /^شاهد الترجمة الإشارية:/ })).toHaveLength(0);
    for (const title of [...STEPS, "نظام الفرق", "رحلتك في ست خطوات"]) expect(screen.getByRole("heading", { name: title }).textContent).toBe(title);
    // Only hidden markers remain (display: none), so nothing takes space.
    for (const marker of document.querySelectorAll("[data-sign-slot]")) expect(marker).not.toBeVisible();
  });

  it("shows the button only beside the steps that have a video, and each plays its own video", async () => {
    site.videos = {
      [pageVideoKey("/guide")]: row(pageVideoKey("/guide"), "شرح صفحة دليل الطالب الجديد", "guide-page"),
      [targetVideoKey("/guide", "تجهيز الأوراق")]: row(targetVideoKey("/guide", "تجهيز الأوراق"), "شرح تجهيز الأوراق", "papers"),
      [targetVideoKey("/guide", "بداية الدراسة")]: row(targetVideoKey("/guide", "بداية الدراسة"), "شرح بداية الدراسة", "start"),
    };
    await renderGuide();
    const names = screen.getAllByRole("button", { name: /^شاهد الترجمة الإشارية:/ }).map((button) => button.getAttribute("aria-label"));
    expect(names).toEqual(["شاهد الترجمة الإشارية: شرح دليل الطالب الجديد", "شاهد الترجمة الإشارية: الخطوة ٣: تجهيز الأوراق", "شاهد الترجمة الإشارية: الخطوة ٦: بداية الدراسة"]);
    const papers = screen.getByRole("button", { name: "شاهد الترجمة الإشارية: الخطوة ٣: تجهيز الأوراق" });
    expect(papers).toHaveTextContent("شاهد الترجمة الإشارية");
    expect(papers.className).toContain("bg-gradient-sea");
    expect(papers.closest("div")?.querySelector("h3")?.textContent).toBe("تجهيز الأوراق");

    expect((await openVideo("الخطوة ٣: تجهيز الأوراق")).source).toContain("papers.mp4");
    expect((await openVideo("الخطوة ٦: بداية الدراسة")).source).toContain("start.mp4");
    expect((await openVideo("شرح دليل الطالب الجديد")).source).toContain("guide-page.mp4");
  });

  it("never adds a second floating button for a step that has its own place", async () => {
    const key = targetVideoKey("/guide", "التنسيق");
    site.videos = { [key]: row(key, "شرح التنسيق", "c") };
    await renderGuide();
    expect(screen.getAllByRole("button", { name: /^شاهد الترجمة الإشارية: الخطوة ١/ })).toHaveLength(1);
    const found = videosForPage(site.videos, "/guide");
    expect(matchTargets(document.body, found.targets, found.phrases)).toHaveLength(0);
    // A step whose video was deleted: no button, and no floating one either.
    resetPublicSignVideos();
    site.videos = {};
    expect(findLinkableElements(document.body).some((item) => item.kind === "slot" && item.text === "تجهيز الأوراق")).toBe(true);
  });
});

describe("«عندك سؤال؟»", () => {
  it("has no «شاهد الترجمة الإشارية» button, even with a saved video, and keeps its questions", async () => {
    site.videos = { [targetVideoKey("/guide", "عندك سؤال؟")]: row(targetVideoKey("/guide", "عندك سؤال؟"), "شرح الأسئلة الشائعة", "faq") };
    await renderGuide();
    expect(screen.getByRole("heading", { name: "عندك سؤال؟" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /شاهد الترجمة الإشارية: شرح الأسئلة الشائعة/ })).not.toBeInTheDocument();
  });
});
