import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Contrast, Moon, Pause, Search, Sun, ZoomIn, ZoomOut } from "lucide-react";
import type { SignVideoRow } from "@/lib/site.functions";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { storage: { from: () => ({}) } } }));
vi.mock("@/lib/admin.functions", () => ({ saveSignVideo: vi.fn(), deleteSignVideo: vi.fn() }));

import { IconTutorialManager } from "@/components/admin/IconTutorialManager";
import { ICON_TUTORIAL_TARGETS, getIconTutorialTarget } from "@/lib/icon-tutorials";
import { toolIcons } from "@/lib/icon-tutorial-icons";

describe("«مكتبة الفيديوهات وربط الأيقونات»: a real icon for every tool", () => {
  it("uses the requested Lucide icons", () => {
    const icon = (id: string) => toolIcons(getIconTutorialTarget(id)!);
    expect(icon("accessibility.font-increase")).toEqual([ZoomIn]);
    expect(icon("accessibility.font-decrease")).toEqual([ZoomOut]);
    expect(icon("accessibility.high-contrast")).toEqual([Contrast]);
    expect(icon("accessibility.theme")).toEqual([Sun, Moon]);
    expect(icon("accessibility.reduce-motion")).toEqual([Pause]);
    expect(icon("header.search")).toEqual([Search]);
    for (const target of ICON_TUTORIAL_TARGETS) expect(toolIcons(target).length).toBeGreaterThan(0);
  });

  it("shows every tool's icon in the same tile, with or without a linked video, and no question marks", () => {
    const linked: SignVideoRow = { key: "icon-tutorial:accessibility.font-decrease", label: "شرح", page: "icon-tutorials", description: "", lesson: "إمكانية الوصول", video_path: "icon-tutorials/a.mp4", file_name: "a.mp4", thumbnail_path: "icon-tutorial-thumbnails/a.jpg" };
    const { container } = render(<IconTutorialManager videos={{ [linked.key]: linked }} onRefresh={vi.fn(async () => {})} />);
    const tiles = container.querySelectorAll("[data-tool-icon]");
    expect(tiles).toHaveLength(ICON_TUTORIAL_TARGETS.length);
    const classes = new Set([...tiles].map((tile) => tile.className));
    expect(classes.size).toBe(1); // same background, corners and size for all
    for (const tile of tiles) expect(tile.querySelector("svg")).not.toBeNull();
    const list = screen.getByText("مكتبة الفيديوهات وربط الأيقونات").closest("div")!.parentElement!;
    expect(list.querySelector(".lucide-circle-help, .lucide-circle-question-mark")).toBeNull();

    const decrease = container.querySelector('[data-tool-icon="accessibility.font-decrease"]')!;
    expect(decrease.querySelector(".lucide-zoom-out")).not.toBeNull(); // linked: still the tool's icon
    expect(within(decrease as HTMLElement).getByTitle("فيديو مربوط")).toBeInTheDocument();
    const theme = container.querySelector('[data-tool-icon="accessibility.theme"]')!;
    expect(theme.querySelector(".lucide-sun")).not.toBeNull();
    expect(theme.querySelector(".lucide-moon")).not.toBeNull();
    expect(within(theme as HTMLElement).queryByTitle("فيديو مربوط")).toBeNull();
  });
});
