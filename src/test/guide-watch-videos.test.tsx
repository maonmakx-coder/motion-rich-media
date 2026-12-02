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
import { findLinkableElements, matchTargets, pageVideoKey, targetVideoKey, videosForPage } from "@/lib/sign-pages";

const GuidePage = (Route as unknown as { options: { component: () => React.ReactElement } }).options.component;
const row = (key: string, label: string, file = "video"): SignVideoRow => ({ key, label, page: "sign-pages", description: "", lesson: "", video_path: `sign-library/${file}.mp4`, file_name: "v.mp4", thumbnail_path: null });
const STEPS = ["التنسيق", "اختبارات القدرات", "تجهيز الأوراق", "التسجيل بالكلية", "الالتحاق بالقسم", "بداية الدراسة"];

async function openVideo(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: `شاهد الفيديو: ${name}` }));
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
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
  globalThis.IntersectionObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  } as unknown as typeof IntersectionObserver;
});

describe("«دليل الطالب الجديد»: small blue «شاهد الفيديو ▶» buttons", () => {
  it("adds a button beside the page title, the six steps and «نظام الفرق», without changing any title", () => {
    render(<GuidePage />);
    const names = ["شرح دليل الطالب الجديد", "شرح خطوات التقديم الست", "شرح نظام الفرق الدراسية", ...STEPS.map((t, i) => `الخطوة ${(i + 1).toLocaleString("ar-EG")}: ${t}`)];
    for (const name of names) {
      const button = screen.getByRole("button", { name: `شاهد الفيديو: ${name}` });
      expect(button).toHaveTextContent("شاهد الفيديو");
      expect(button.querySelector(".lucide-play")).not.toBeNull();
      expect(button.className).toContain("bg-gradient-sea");
    }
    for (const title of [...STEPS, "نظام الفرق", "رحلتك في ست خطوات"]) expect(screen.getByRole("heading", { name: title }).textContent).toBe(title);
    // No duplicate floating sign-language buttons for titles that have their own button.
    const key = targetVideoKey("/guide", "نظام الفرق");
    const found = videosForPage({ [key]: row(key, "x") }, "/guide");
    expect(matchTargets(document.body, found.targets, found.phrases)).toHaveLength(0);
    expect(findLinkableElements(document.body).filter((item) => item.text === "نظام الفرق").map((item) => item.kind)).toContain("slot");
  });

  it("opens the saved guide video from the title button, and each step's own video", async () => {
    site.videos = {
      [pageVideoKey("/guide")]: row(pageVideoKey("/guide"), "شرح صفحة دليل الطالب الجديد", "guide-page"),
      [targetVideoKey("/guide", "تجهيز الأوراق")]: row(targetVideoKey("/guide", "تجهيز الأوراق"), "شرح تجهيز الأوراق", "papers"),
    };
    render(<GuidePage />);
    const guide = await openVideo("شرح دليل الطالب الجديد");
    expect(guide.source).toContain("guide-page.mp4");
    const papers = await openVideo("الخطوة ٣: تجهيز الأوراق");
    expect(papers.source).toContain("papers.mp4");
    // A step without its own video never plays the guide video.
    const first = await openVideo("الخطوة ١: التنسيق");
    expect(first.source).toBeNull();
    expect(first.text).toContain("غير متوفر حاليًا");
  });
});
