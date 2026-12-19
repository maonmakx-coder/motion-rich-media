import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: Record<string, unknown>) => ({ options }),
  Link: ({ children, to, className, ...rest }: { children: React.ReactNode; to: string; className?: string }) => <a href={to} className={className} {...rest}>{children}</a>,
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => string }) => select({ location: { pathname: "/course-registration" } }),
}));
const site = vi.hoisted(() => ({ videos: {} as Record<string, SignVideoRow>, admin: false }));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: site.videos, content: {} }) }));
vi.mock("@/hooks/use-site-admin", () => ({ useIsSiteAdminShared: () => site.admin }));
vi.mock("@/components/site/CourseRegistrationPanel", () => ({ CourseRegistrationPanel: () => null }));

import { Route } from "@/routes/course-registration";
import { resetPublicSignVideos } from "@/lib/public-sign-videos";
import { targetVideoKey } from "@/lib/sign-pages";

const Page = (Route as unknown as { options: { component: () => React.ReactElement } }).options.component;
const CARDS = ["بيانات الدخول", "موعد التسجيل", "قائمة المواد"];
const row = (text: string, file: string): SignVideoRow => {
  const key = targetVideoKey("/course-registration", text);
  return { key, label: `شرح ${text}`, page: "sign-pages", description: "", lesson: text, video_path: `sign-pages/${file}.mp4`, file_name: "v.mp4", thumbnail_path: null };
};
const card = (title: string) => document.querySelector(`[data-card="${title}"]`)!.parentElement!;

async function renderPage() {
  render(<Page />);
  await act(async () => {
    for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  site.videos = {};
  site.admin = false;
  resetPublicSignVideos();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
  globalThis.IntersectionObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  } as unknown as typeof IntersectionObserver;
});

describe("«جهّز هذه الأشياء»: a «شاهد الترجمة الإشارية» button inside each card", () => {
  it("each card plays its own video, from a button outside the card link", async () => {
    site.videos = Object.fromEntries([row("بيانات الدخول", "login"), row("موعد التسجيل", "date"), row("قائمة المواد", "courses")].map((item) => [item.key, item]));
    await renderPage();
    const sources: string[] = [];
    for (const title of CARDS) {
      const button = within(card(title)).getByRole("button", { name: `شاهد الترجمة الإشارية: شرح «${title}»` });
      expect(button.closest("a")).toBeNull();
      await act(async () => {
        fireEvent.click(button);
      });
      sources.push(screen.getByRole("dialog").querySelector("video")!.getAttribute("src")!);
      fireEvent.keyDown(document, { key: "Escape" });
      await act(async () => {});
    }
    expect(sources.map((src) => src.split("/").pop())).toEqual(["login.mp4", "date.mp4", "courses.mp4"]);
  });

  it("students see no button for a card without a video; the admin sees it marked as needing one", async () => {
    site.videos = { [row("موعد التسجيل", "date").key]: row("موعد التسجيل", "date") };
    await renderPage();
    expect(within(card("بيانات الدخول")).queryByRole("button", { name: /شاهد الترجمة الإشارية/ })).not.toBeInTheDocument();
    expect(within(card("موعد التسجيل")).getByRole("button", { name: /شاهد الترجمة الإشارية/ })).toBeInTheDocument();
  });

  it("shows the administrator every card's button, and says when a video must be added", async () => {
    site.admin = true;
    await renderPage();
    const button = within(card("قائمة المواد")).getByRole("button", { name: "شاهد الترجمة الإشارية: شرح «قائمة المواد»" });
    expect(button).toHaveAttribute("data-admin-preview");
    await act(async () => {
      fireEvent.click(button);
    });
    expect(screen.getByRole("dialog")).toHaveTextContent("إدارة فيديوهات لغة الإشارة");
  });
});
