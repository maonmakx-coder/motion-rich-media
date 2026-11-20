import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryVideo } from "@/lib/sign-library";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  Link: ({ children, to, params, className, ...rest }: { children: React.ReactNode; to: string; params?: Record<string, string>; className?: string; [key: string]: unknown }) => (
    <a href={params?.["videoKey"] ? `/sign-language/watch/${params["videoKey"]}` : to} className={className} aria-label={rest["aria-label"] as string | undefined}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/site/Header", () => ({
  navItems: [{ to: "/deaf-support", label: "الصم وضعاف السمع" }],
}));

vi.mock("@/components/sign-language/SignLibraryManager", () => ({
  SignLibraryManager: ({ videos }: { videos: LibraryVideo[] }) => <section aria-label="إضافة فيديو لغة الإشارة">مدير المحتوى ({videos.length})</section>,
}));

vi.mock("@/lib/site.functions", () => ({
  getPublicSiteData: async () => ({
    content: {},
    videos: {
      "deaf-support:term:1": { key: "deaf-support:term:1", label: "التحية", page: "/deaf-support", description: "إشارة التحية", lesson: "عام", video_path: "admin/hello.mp4", file_name: null, thumbnail_path: null },
      "deaf-support:term:3": { key: "deaf-support:term:3", label: "لم يكتمل", page: "/deaf-support", description: "", lesson: "عام", video_path: null, file_name: null, thumbnail_path: null },
      "icon-tutorial:accessibility.font-decrease": { key: "icon-tutorial:accessibility.font-decrease", label: "شرح", page: "icon-tutorials", description: "طريقة تصغير الخط", lesson: "إمكانية الوصول", video_path: "icon-tutorials/font.mp4", file_name: null, thumbnail_path: null },
      // A library video is listed once, in the library sections only.
      "sign-language:video:a": { key: "sign-language:video:a", label: "حرف الألف", page: "sign-language", description: "", lesson: "t-alpha", video_path: "sign-language/a.mp4", file_name: "a.mp4", thumbnail_path: null },
    },
  }),
}));

const library = vi.hoisted(() => ({ admin: false, loadSignLibrary: vi.fn() }));
const video = (key: string, title: string, topicId: string, createdAt: string, published = true): LibraryVideo => ({
  key: `sign-language:video:${key}`, title, description: `شرح ${title}`, topicId, published, videoPath: `sign-language/${key}.mp4`, fileName: `${key}.mp4`, thumbnailPath: null, createdAt, updatedAt: createdAt,
});
vi.mock("@/lib/sign-library-client", () => ({
  isContentAdmin: async () => library.admin,
  loadSignLibrary: library.loadSignLibrary,
}));

vi.mock("@/integrations/supabase/client", () => {
  const missingTable = { data: null, error: { code: "PGRST205", message: "Could not find the table" } };
  const query = { select: () => query, order: () => query, eq: () => query, then: (resolve: (v: unknown) => void) => resolve(missingTable) };
  return { supabase: { from: () => query, auth: { getSession: async () => ({ data: { session: null } }) } } };
});

import { Route } from "@/routes/sign-language";

const Page = (Route as unknown as { options: { component: () => React.JSX.Element } }).options.component;

async function renderPage() {
  render(<Page />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  library.admin = false;
  library.loadSignLibrary.mockImplementation(async ({ includeHidden }: { includeHidden: boolean }) => ({
    topics: [
      { id: "t-alpha", name: "الحروف الأبجدية", description: "" },
      { id: "t-family", name: "الأسرة", description: "أفراد الأسرة" },
      { id: "t-empty", name: "المشاعر", description: "" },
    ],
    videos: [
      video("a", "حرف الألف", "t-alpha", "2026-11-01T10:00:00Z"),
      video("b", "الأم", "t-family", "2026-11-10T10:00:00Z"),
      ...(includeHidden ? [video("h", "مسودة مخفية", "t-family", "2026-11-12T10:00:00Z", false)] : []),
    ],
  }));
});

describe("sign-language page for students", () => {
  it("shows published videos newest first, with no admin tools", async () => {
    await renderPage();
    expect(library.loadSignLibrary).toHaveBeenCalledWith({ includeHidden: false });
    const section = screen.getByRole("region", { name: "فيديوهات لغة الإشارة" });
    const titles = within(section).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(["الأم", "حرف الألف"]);
    expect(within(section).getAllByText("لغة إشارة")).toHaveLength(2); // sign-language badge on every card
    expect(within(section).getByRole("link", { name: "تشغيل فيديو: الأم" })).toHaveAttribute("href", "/sign-language/watch/sign-language:video:b");
    expect(screen.queryByRole("region", { name: "إضافة فيديو لغة الإشارة" })).not.toBeInTheDocument();
    expect(screen.queryByText("مسودة مخفية")).not.toBeInTheDocument();
  });

  it("lists each topic with its own videos and skips empty topics", async () => {
    await renderPage();
    const topics = screen.getByRole("region", { name: "محتوى لغة الإشارة حسب الموضوعات" });
    expect(within(topics).getByRole("heading", { name: "الحروف الأبجدية" })).toBeInTheDocument();
    expect(within(topics).getByRole("heading", { name: "الأسرة" })).toBeInTheDocument();
    expect(within(topics).getByText("أفراد الأسرة")).toBeInTheDocument();
    expect(within(topics).queryByRole("heading", { name: "المشاعر" })).not.toBeInTheDocument();
  });

  it("filters by topic, searches by name and explains when nothing matches", async () => {
    await renderPage();
    const section = screen.getByRole("region", { name: "فيديوهات لغة الإشارة" });
    fireEvent.click(within(section).getByRole("button", { name: /الحروف الأبجدية/ }));
    expect(within(section).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["حرف الألف"]);
    fireEvent.click(within(section).getByRole("button", { name: /كل الموضوعات/ }));

    fireEvent.change(screen.getByPlaceholderText(/ابحث عن موضوع/), { target: { value: "الام" } });
    expect(within(section).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["الأم"]);
    fireEvent.change(screen.getByPlaceholderText(/ابحث عن موضوع/), { target: { value: "غير موجود" } });
    expect(within(section).getByText("لا توجد نتائج مطابقة لبحثك.")).toBeInTheDocument();
  });

  it("keeps the existing site videos and icon explanations, without duplicates", async () => {
    await renderPage();
    const site = screen.getByRole("region", { name: "فيديوهات صفحات الموقع" });
    expect(within(site).getByText("التحية")).toBeInTheDocument();
    expect(within(site).queryByText("لم يكتمل")).not.toBeInTheDocument();
    expect(within(site).queryByText("حرف الألف")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "شرح أيقونات الموقع بلغة الإشارة" })).toHaveTextContent("تصغير حجم الخط");
    fireEvent.click(within(site).getByRole("button", { name: "مشاهدة: التحية" }));
    expect(document.querySelector("video")?.getAttribute("src")).toBe("/api/public/media/sign-videos/admin/hello.mp4");
  });

  it("tells students when no video has been published yet", async () => {
    library.loadSignLibrary.mockResolvedValue({ topics: [], videos: [] });
    await renderPage();
    expect(screen.getByText(/لم تُنشر فيديوهات لغة إشارة بعد/)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "محتوى لغة الإشارة حسب الموضوعات" })).not.toBeInTheDocument();
  });
});

describe("sign-language page for the content administrator", () => {
  it("adds the management section between the videos and the topics, with hidden videos", async () => {
    library.admin = true;
    await renderPage();
    expect(library.loadSignLibrary).toHaveBeenCalledWith({ includeHidden: true });
    const regions = screen.getAllByRole("region").map((region) => region.getAttribute("aria-label") ?? region.querySelector("h2")?.textContent);
    const order = ["فيديوهات لغة الإشارة", "إضافة فيديو لغة الإشارة", "محتوى لغة الإشارة حسب الموضوعات"].map((name) => regions.indexOf(name));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(screen.getByRole("region", { name: "إضافة فيديو لغة الإشارة" })).toHaveTextContent("مدير المحتوى (3)");
    // Students' view of the library stays published-only, even for the admin.
    expect(within(screen.getByRole("region", { name: "فيديوهات لغة الإشارة" })).queryByText("مسودة مخفية")).not.toBeInTheDocument();
  });
});
