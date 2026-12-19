import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

const router = vi.hoisted(() => ({ pathname: "/departments" }));
vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => string }) => select({ location: { pathname: router.pathname } }),
  Link: ({ children, className, params }: { children: React.ReactNode; className?: string; params?: { slug?: string } }) => (
    <a href={`/departments/${params?.slug ?? ""}`} className={className}>{children}</a>
  ),
}));

const site = vi.hoisted(() => ({ videos: {} as Record<string, SignVideoRow> }));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: site.videos, content: {} }) }));

import { DeptCard } from "@/components/site/DeptCard";
import { SignSlotButton } from "@/components/site/SignSlotButton";
import { departments } from "@/lib/site-data";
import { resetPublicSignVideos } from "@/lib/public-sign-videos";
import { findLinkableElements, findSlotVideo, matchTargets, SCHEDULE_VIDEO_KEY, SCHEDULE_VIDEO_TEXT, slotVideoKeys, videosForPage } from "@/lib/sign-pages";

const row = (key: string, label: string, overrides: Partial<SignVideoRow> = {}): SignVideoRow => ({
  key, label, page: "sign-pages", description: "", lesson: "", video_path: `sign-library/${encodeURIComponent(label)}.mp4`, file_name: "v.mp4", thumbnail_path: null, ...overrides,
});

const department = departments[0]!;

async function click(button: HTMLElement) {
  await act(async () => {
    fireEvent.click(button);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  router.pathname = "/departments";
  site.videos = {};
  resetPublicSignVideos();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
});

describe("«لغة الإشارة» inside each department card", () => {
  it("keeps the card (image, name, «استكشف القسم») and adds a small button inside it, outside the card link", async () => {
    site.videos = { [`sign:/departments#${department.name}`]: row(`sign:/departments#${department.name}`, "شرح القسم") };
    render(<DeptCard d={department} />);
    const link = screen.getByRole("link");
    expect(within(link).getByRole("img", { name: department.name })).toBeInTheDocument();
    expect(within(link).getByRole("heading", { name: department.name })).toBeInTheDocument();
    expect(within(link).getByText(/استكشف القسم/)).toBeInTheDocument();
    const button = await screen.findByRole("button", { name: `شاهد الترجمة الإشارية: شرح قسم ${department.name}` });
    expect(link.contains(button)).toBe(false); // no button inside a link
    expect(button).toHaveTextContent("شاهد الترجمة الإشارية");
    expect(button.querySelector(".lucide-play")).not.toBeNull();
    expect(button.className).toContain("absolute");
  });

  it("plays the department's video linked from the admin panel", async () => {
    site.videos = { [`sign:/departments#${department.name}`]: row(`sign:/departments#${department.name}`, "شرح القسم") };
    render(<DeptCard d={department} />);
    await click(await screen.findByRole("button", { name: /شاهد الترجمة الإشارية: شرح قسم/ }));
    const window = screen.getByRole("dialog");
    expect(window.querySelector("video")?.getAttribute("src")).toContain(encodeURIComponent(encodeURIComponent("شرح القسم")));
    expect(window.querySelector("video")).toHaveAttribute("autoplay");
  });

  it("also uses the department page's own explanation, on any page (e.g. the home page)", async () => {
    router.pathname = "/";
    site.videos = { [`sign:/departments/${department.slug}`]: row(`sign:/departments/${department.slug}`, "شرح صفحة القسم") };
    render(<DeptCard d={department} />);
    await click(await screen.findByRole("button", { name: /شاهد الترجمة الإشارية: شرح قسم/ }));
    expect(screen.getByRole("dialog").querySelector("video")).not.toBeNull();
  });

  it("shows no button (and no empty space) when no video is saved for the department", async () => {
    const { container } = render(<DeptCard d={department} />);
    await click(screen.getByRole("link"));
    expect(screen.queryByRole("button", { name: /شاهد الترجمة الإشارية/ })).not.toBeInTheDocument();
    expect(container.querySelector("[data-sign-slot]")).toHaveAttribute("hidden");
  });

  it("covers every department of the site that has a saved video", async () => {
    site.videos = Object.fromEntries(departments.map((d) => [`sign:/departments#${d.name}`, row(`sign:/departments#${d.name}`, `شرح ${d.name}`)]));
    render(<>{departments.map((d) => <DeptCard key={d.slug} d={d} />)}</>);
    expect(await screen.findAllByRole("button", { name: /^شاهد الترجمة الإشارية: شرح قسم / })).toHaveLength(departments.length);
  });
});

describe("«لغة الإشارة» buttons in cards (terms, lecture table)", () => {
  it("opens only the video: the card under it does not flip or open", async () => {
    const onCard = vi.fn();
    site.videos = { "sign:*#المحاضرة": row("sign:*#المحاضرة", "المحاضرة") };
    render(
      <div onClick={onCard}>
        <SignSlotButton text="المحاضرة" label="شرح مصطلح «المحاضرة»" matchLabels />
      </div>,
    );
    await click(await screen.findByRole("button", { name: "شاهد الترجمة الإشارية: شرح مصطلح «المحاضرة»" }));
    expect(onCard).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("uses a word video already saved in the library under the same name", async () => {
    router.pathname = "/deaf-support";
    site.videos = { "deaf-support:term:1": row("deaf-support:term:1", "المحاضرة", { page: "/deaf-support" }) };
    render(<SignSlotButton text="المحاضرة" matchLabels />);
    await click(await screen.findByRole("button", { name: "شاهد الترجمة الإشارية: شرح «المحاضرة»" }));
    expect(screen.getByRole("dialog").querySelector("video")).not.toBeNull();
  });

  it("is listed for linking in the admin panel, and the automatic button is not added twice", () => {
    render(
      <main>
        <h3>الجدول</h3>
        <SignSlotButton text="الجدول" />
        <p>راجع الجدول قبل الامتحان</p>
      </main>,
    );
    expect(findLinkableElements(document.body).filter((item) => item.kind === "slot").map((item) => item.text)).toEqual(["الجدول"]);
    const videos = videosForPage({ "sign:/x#الجدول": row("sign:/x#الجدول", "a"), "sign:/x#~الجدول": row("sign:/x#~الجدول", "b") }, "/x");
    expect(matchTargets(document.body, videos.targets, videos.phrases)).toEqual([]);
  });

  it("looks up this page, extra places, then every page", () => {
    expect(slotVideoKeys("/", "تكنولوجيا التعليم", ["sign:/departments#تكنولوجيا التعليم"])).toEqual(["sign:/#تكنولوجيا التعليم", "sign:/departments#تكنولوجيا التعليم", "sign:*#تكنولوجيا التعليم"]);
    const videos = { "sign:*#المقرر": row("sign:*#المقرر", "المقرر") };
    expect(findSlotVideo(videos, slotVideoKeys("/deaf-support", "المقرر"), "المقرر")?.key).toBe("sign:*#المقرر");
    expect(findSlotVideo({}, slotVideoKeys("/deaf-support", "المقرر"), "المقرر", true)).toBeNull();
  });
});

describe("«مشاهدة الفيديو» under the lecture table", () => {
  const renderWatch = () => render(<SignSlotButton text={SCHEDULE_VIDEO_TEXT} label="شرح جدول المحاضرات" variant="watch" />);

  it("plays the explanation video the administrator uploaded for the timetable", async () => {
    router.pathname = "/schedules";
    expect(SCHEDULE_VIDEO_KEY).toBe("sign:/schedules#جدول المحاضرات");
    site.videos = { [SCHEDULE_VIDEO_KEY]: row(SCHEDULE_VIDEO_KEY, "شرح جدول المحاضرات", { video_path: "sign-pages/table.mp4" }) };
    renderWatch();
    const button = await screen.findByRole("button", { name: "مشاهدة الفيديو: شرح جدول المحاضرات" });
    expect(button).toHaveTextContent("مشاهدة الفيديو");
    await click(button);
    const video = screen.getByRole("dialog").querySelector("video");
    expect(video?.getAttribute("src")).toBe("/api/public/media/sign-videos/sign-pages/table.mp4");
    expect(video).toHaveAttribute("autoplay");
  });

  it("shows no button before a video is uploaded", async () => {
    router.pathname = "/schedules";
    renderWatch();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.queryByRole("button", { name: /مشاهدة الفيديو/ })).not.toBeInTheDocument();
  });

  it("counts as the table's sign-language button (no second automatic button)", () => {
    renderWatch();
    expect(findLinkableElements(document.body).filter((item) => item.kind === "slot").map((item) => item.text)).toEqual([SCHEDULE_VIDEO_TEXT]);
  });
});
