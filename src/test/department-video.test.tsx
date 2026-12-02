import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

const site = vi.hoisted(() => ({ videos: {} as Record<string, SignVideoRow> }));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: site.videos, content: {} }) }));

import { DepartmentVideoButton } from "@/components/site/DepartmentVideoButton";
import { findDepartmentVideo } from "@/lib/department-video";
import { pageVideoKey } from "@/lib/sign-pages";

const row = (key: string, label: string, overrides: Partial<SignVideoRow> = {}): SignVideoRow => ({
  key, label, page: "sign-pages", description: "", lesson: "", video_path: `sign-library/${key}.mp4`, file_name: "v.mp4", thumbnail_path: null, ...overrides,
});

async function click(button: HTMLElement) {
  await act(async () => {
    fireEvent.click(button);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  site.videos = {};
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
});

describe("«فيديو القسم»", () => {
  it("uses the department page video saved in «إدارة الفيديوهات», then a library video named for the department", () => {
    const pageKey = pageVideoKey("/departments/educational-technology");
    const library = row("sign-library:1", "شرح صفحة قسم تكنولوجيا التعليم", { page: "sign-library" });
    expect(findDepartmentVideo({ [pageKey]: row(pageKey, "شرح صفحة قسم تكنولوجيا التعليم"), "sign-library:1": library }, "educational-technology", "تكنولوجيا التعليم")?.key).toBe(pageKey);
    expect(findDepartmentVideo({ "sign-library:1": library }, "educational-technology", "تكنولوجيا التعليم")?.key).toBe("sign-library:1");
    // Another department's video is never used.
    expect(findDepartmentVideo({ "sign-library:1": library }, "music-education", "التربية الموسيقية")).toBeNull();
    // A saved row without a video file does not count.
    expect(findDepartmentVideo({ [pageKey]: row(pageKey, "x", { video_path: null }) }, "educational-technology", "تكنولوجيا التعليم")).toBeNull();
  });

  it("shows a clear «فيديو القسم» button with a play icon that opens the saved video", async () => {
    const pageKey = pageVideoKey("/departments/educational-technology");
    site.videos = { [pageKey]: row(pageKey, "شرح صفحة قسم تكنولوجيا التعليم") };
    render(<DepartmentVideoButton slug="educational-technology" name="تكنولوجيا التعليم" />);
    const button = screen.getByRole("button", { name: /فيديو القسم/ });
    expect(button).toHaveTextContent("فيديو القسم");
    expect(button.querySelector(".lucide-play")).not.toBeNull();
    await click(button);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("فيديو قسم تكنولوجيا التعليم")).toBeInTheDocument();
    expect(dialog.querySelector("video")).not.toBeNull();
  });

  it("never invents a video: says the video is not available yet when none is saved", async () => {
    render(<DepartmentVideoButton slug="music-education" name="التربية الموسيقية" />);
    await click(screen.getByRole("button", { name: /فيديو القسم/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/فيديو هذا القسم غير متوفر حاليًا/)).toBeInTheDocument();
    expect(dialog.querySelector("video")).toBeNull();
  });
});
