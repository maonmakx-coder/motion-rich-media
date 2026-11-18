import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryVideo } from "@/lib/sign-library";

const params = vi.hoisted(() => ({ videoKey: "sign-language:video:b" }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: Record<string, unknown>) => ({ options, useParams: () => params }),
  Link: ({ children, to, params: linkParams, className }: { children: React.ReactNode; to: string; params?: Record<string, string>; className?: string }) => (
    <a href={linkParams?.["videoKey"] ? `/sign-language/watch/${linkParams["videoKey"]}` : to} className={className}>
      {children}
    </a>
  ),
}));

const video = (key: string, title: string, topicId: string, published = true): LibraryVideo => ({
  key: `sign-language:video:${key}`, title, description: `شرح ${title}`, topicId, published, videoPath: `sign-language/${key}.mp4`, fileName: `${key}.mp4`, thumbnailPath: `sign-language-covers/${key}.jpg`, createdAt: "2026-11-10T10:00:00Z", updatedAt: "2026-11-10T10:00:00Z",
});
const library = vi.hoisted(() => ({ admin: false, rows: {} as Record<string, LibraryVideo> }));
vi.mock("@/lib/sign-library-client", () => ({
  isContentAdmin: async () => library.admin,
  loadLibraryVideo: async (key: string) => library.rows[key] ?? null,
  loadSignLibrary: async () => ({
    topics: [{ id: "t-family", name: "الأسرة", description: "" }],
    videos: Object.values(library.rows).filter((item) => item.published),
  }),
}));

import { Route } from "@/routes/sign-language_.watch.$videoKey";

const Page = (Route as unknown as { options: { component: () => React.JSX.Element } }).options.component;

async function renderPlayer(key: string) {
  params.videoKey = key;
  render(<Page />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  library.admin = false;
  library.rows = {
    "sign-language:video:b": video("b", "الأم", "t-family"),
    "sign-language:video:c": video("c", "الأب", "t-family"),
    "sign-language:video:h": video("h", "مسودة", "t-family", false),
  };
});

describe("sign-language video player page", () => {
  it("plays the chosen video with its name, description and a way back", async () => {
    await renderPlayer("sign-language:video:b");
    expect(screen.getByRole("heading", { level: 1, name: "الأم" })).toBeInTheDocument();
    expect(screen.getByText("شرح الأم")).toBeInTheDocument();
    expect(screen.getByText("فيديو لغة إشارة")).toBeInTheDocument();
    const player = document.querySelector("video")!;
    expect(player.getAttribute("src")).toBe("/api/public/media/sign-videos/sign-language/b.mp4");
    expect(player.getAttribute("poster")).toBe("/api/public/media/site-media/sign-language-covers/b.jpg");
    expect(player).toHaveAttribute("controls");
    expect(screen.getByRole("link", { name: /الرجوع إلى جميع فيديوهات لغة الإشارة/ })).toHaveAttribute("href", "/sign-language");
  });

  it("has large play, sound and fullscreen controls", async () => {
    await renderPlayer("sign-language:video:b");
    const player = document.querySelector("video")!;
    const play = vi.spyOn(player, "play").mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole("button", { name: /تشغيل/ }));
    expect(play).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /كتم الصوت/ }));
    expect(player.muted).toBe(true);
    expect(screen.getByRole("button", { name: /ملء الشاشة/ })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "مستوى الصوت" })).toBeInTheDocument();
  });

  it("links to the other videos of the same topic", async () => {
    await renderPlayer("sign-language:video:b");
    expect(screen.getByRole("heading", { name: "فيديوهات أخرى في «الأسرة»" })).toBeInTheDocument();
    expect(screen.getByText("الأب")).toBeInTheDocument();
    expect(screen.queryByText("مسودة")).not.toBeInTheDocument();
  });

  it("does not show a hidden video to students, but lets the administrator preview it", async () => {
    await renderPlayer("sign-language:video:h");
    expect(screen.getByText("هذا الفيديو غير متاح حاليًا")).toBeInTheDocument();
    expect(document.querySelector("video")).toBeNull();
  });

  it("lets the content administrator preview a hidden video", async () => {
    library.admin = true;
    await renderPlayer("sign-language:video:h");
    expect(screen.getByRole("heading", { level: 1, name: "مسودة" })).toBeInTheDocument();
    expect(screen.getByText(/مخفي عن الطلاب/)).toBeInTheDocument();
  });
});
