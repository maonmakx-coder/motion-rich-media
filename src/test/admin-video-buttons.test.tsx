import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => string }) => select({ location: { pathname: "/guide" } }),
}));
const site = vi.hoisted(() => ({ videos: {} as Record<string, SignVideoRow>, admin: false }));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: site.videos, content: {} }) }));
vi.mock("@/hooks/use-site-admin", () => ({ useIsSiteAdminShared: () => site.admin }));

import { SignSlotButton } from "@/components/site/SignSlotButton";
import { IconTutorialButton } from "@/components/site/IconTutorialButton";
import { resetPublicSignVideos } from "@/lib/public-sign-videos";

const settle = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});

beforeEach(() => {
  site.videos = {};
  site.admin = false;
  resetPublicSignVideos();
});

describe("«شاهد الفيديو» buttons without a video", () => {
  it("are hidden from students and visitors", async () => {
    render(<><SignSlotButton text="الفرقة الأولى" /><IconTutorialButton tutorialId="schedule.reset" label="إظهار كل الجداول" /></>);
    await settle();
    expect(screen.queryByRole("button", { name: /شاهد الفيديو/ })).not.toBeInTheDocument();
  });

  it("are all shown to the administrator, marked, and say where to add the video", async () => {
    site.admin = true;
    render(<><SignSlotButton text="الفرقة الأولى" /><IconTutorialButton tutorialId="schedule.reset" label="إظهار كل الجداول" /></>);
    await settle();
    const buttons = screen.getAllByRole("button", { name: /شاهد الفيديو/ });
    expect(buttons).toHaveLength(2);
    for (const button of buttons) expect(button).toHaveAttribute("data-admin-preview");
    await act(async () => {
      fireEvent.click(buttons[0]!);
    });
    expect(screen.getByRole("dialog")).toHaveTextContent("إدارة فيديوهات لغة الإشارة");
    expect(screen.getByRole("dialog").querySelector("video")).toBeNull();
  });
});
