import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

const router = vi.hoisted(() => ({ pathname: "/departments/educational-technology" }));
vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => string }) => select({ location: { pathname: router.pathname } }),
}));
const site = vi.hoisted(() => ({ videos: {} as Record<string, SignVideoRow> }));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: site.videos, content: {} }) }));

import { SignSlotButton } from "@/components/site/SignSlotButton";
import { resetPublicSignVideos } from "@/lib/public-sign-videos";
import { findLinkableElements, matchTargets, pageVideoKey, targetVideoKey, videosForPage } from "@/lib/sign-pages";

const SECTIONS = ["نبذة عن القسم", "أهداف القسم", "من المواد الدراسية", "طبيعة الدراسة", "مجالات العمل"];
const row = (key: string, label: string): SignVideoRow => ({ key, label, page: "sign-pages", description: "", lesson: "", video_path: `sign-library/${encodeURIComponent(label)}.mp4`, file_name: "v.mp4", thumbnail_path: null });

// The same section header as on the department page: the title, then its own small video button.
function Sections({ slug }: { slug: string }) {
  return (
    <main id="main">
      {SECTIONS.map((title) => (
        <div key={title}>
          <div className="flex items-center gap-3">
            <h2>{title}</h2>
            <SignSlotButton text={title} label={`${title} – قسم تكنولوجيا التعليم`} extraKeys={title === "نبذة عن القسم" ? [pageVideoKey(`/departments/${slug}`)] : []} />
          </div>
        </div>
      ))}
    </main>
  );
}

async function press(button: HTMLElement) {
  await act(async () => {
    fireEvent.click(button);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  router.pathname = "/departments/educational-technology";
  site.videos = {};
  resetPublicSignVideos();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
});

describe("department sections: one small video button beside each title, each with its own video", () => {
  it("shows the same small ▶ button beside every section title that has a video, outside the heading text", async () => {
    const path = "/departments/educational-technology";
    site.videos = Object.fromEntries(SECTIONS.map((title) => [targetVideoKey(path, title), row(targetVideoKey(path, title), `شرح ${title}`)]));
    render(<Sections slug="educational-technology" />);
    for (const title of SECTIONS) {
      const button = await screen.findByRole("button", { name: `شاهد الترجمة الإشارية: ${title} – قسم تكنولوجيا التعليم` });
      expect(button.querySelector(".lucide-play")).not.toBeNull();
      expect(button.className).toContain("h-7");
      // The heading keeps exactly its text, so the admin's link to it stays the same.
      expect(screen.getByRole("heading", { name: title }).textContent).toBe(title);
    }
  });

  it("opens only the video saved for that section on that department's page", async () => {
    const path = "/departments/educational-technology";
    site.videos = {
      [targetVideoKey(path, "أهداف القسم")]: row(targetVideoKey(path, "أهداف القسم"), "شرح أهداف القسم"),
      [targetVideoKey(path, "مجالات العمل")]: row(targetVideoKey(path, "مجالات العمل"), "شرح مجالات العمل"),
      // Another department's video for the same title is never used here.
      [targetVideoKey("/departments/music-education", "طبيعة الدراسة")]: row(targetVideoKey("/departments/music-education", "طبيعة الدراسة"), "طبيعة الدراسة – موسيقى"),
      // The department's existing page video explains «نبذة عن القسم» only.
      [pageVideoKey(path)]: row(pageVideoKey(path), "شرح صفحة قسم تكنولوجيا التعليم"),
    };
    render(<Sections slug="educational-technology" />);
    const open = async (title: string) => {
      await press(await screen.findByRole("button", { name: `شاهد الترجمة الإشارية: ${title} – قسم تكنولوجيا التعليم` }));
      const dialog = screen.getByRole("dialog");
      const source = dialog.querySelector("video")?.getAttribute("src") ?? null;
      const text = dialog.textContent ?? "";
      fireEvent.keyDown(document, { key: "Escape" });
      await act(async () => {});
      return { source, text };
    };
    const goals = await open("أهداف القسم");
    const careers = await open("مجالات العمل");
    const about = await open("نبذة عن القسم");
    expect(goals.source).toBeTruthy();
    expect(careers.source).toBeTruthy();
    expect(about.source).toBeTruthy();
    expect(new Set([goals.source, careers.source, about.source]).size).toBe(3);
    // No video saved for this section on this page: no button at all.
    expect(screen.queryByRole("button", { name: /طبيعة الدراسة/ })).not.toBeInTheDocument();
    expect(within(document.body).queryByRole("dialog")).toBeNull();
  });

  it("does not add a second floating button for a section that already has its own button", () => {
    const path = "/departments/educational-technology";
    const videos = { [targetVideoKey(path, "أهداف القسم")]: row(targetVideoKey(path, "أهداف القسم"), "شرح أهداف القسم") };
    render(<Sections slug="educational-technology" />);
    const found = videosForPage(videos, path);
    expect(found.targets).toHaveLength(1);
    expect(matchTargets(document.body, found.targets, found.phrases)).toHaveLength(0);
    expect(findLinkableElements(document.body).filter((item) => item.text === "أهداف القسم").map((item) => item.kind)).toEqual(["heading", "slot"]);
  });
});
