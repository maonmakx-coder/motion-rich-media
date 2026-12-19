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
import { resetPublicSignVideos } from "@/lib/public-sign-videos";
import { targetVideoKey } from "@/lib/sign-pages";

const settle = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});

beforeEach(() => {
  site.videos = {};
  site.admin = false;
  resetPublicSignVideos();
});

describe("«شاهد الترجمة الإشارية» buttons without a video", () => {
  it("are hidden from students and visitors", async () => {
    render(<SignSlotButton text="الفرقة الأولى" />);
    await settle();
    expect(screen.queryByRole("button", { name: /شاهد الترجمة الإشارية/ })).not.toBeInTheDocument();
  });

  it("are hidden from the administrator too", async () => {
    site.admin = true;
    render(<SignSlotButton text="الفرقة الأولى" />);
    await settle();
    expect(screen.queryByRole("button", { name: /شاهد الترجمة الإشارية/ })).not.toBeInTheDocument();
  });

  it("are shown to everyone once a video is saved", async () => {
    site.admin = true;
    site.videos = { [targetVideoKey("/guide", "الفرقة الأولى")]: { label: "الفرقة الأولى", video_path: "a.mp4", thumbnail_path: null } as unknown as SignVideoRow };
    render(<SignSlotButton text="الفرقة الأولى" />);
    await settle();
    expect(screen.getAllByRole("button", { name: /شاهد الترجمة الإشارية/ })).toHaveLength(1);
  });
});
