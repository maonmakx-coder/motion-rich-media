import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

const search = vi.hoisted(() => ({ value: {} as { newsId?: string } }));
const navigate = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options, useSearch: () => search.value }),
  useNavigate: () => navigate,
  Link: ({ children, className, to, search: params, "aria-label": label }: { children: React.ReactNode; className?: string; to?: string; search?: { newsId?: string }; "aria-label"?: string }) => (
    <a href={params?.newsId ? `${to}?newsId=${params.newsId}` : to} className={className} aria-label={label} onClick={(event) => event.preventDefault()}>{children}</a>
  ),
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => string }) => select({ location: { pathname: "/" } }),
}));
vi.mock("@/components/site/Header", () => ({ navItems: [] }));

const db = vi.hoisted(() => ({ tables: {} as Record<string, unknown[]>, uploads: [] as Array<[string, string, string | undefined]> }));
const studentScope = vi.hoisted(() => ({ value: { state: "admin", userId: "admin-id" } as unknown }));
vi.mock("@/hooks/use-student-scope", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-student-scope")>()),
  useStudentScope: () => ({ scope: studentScope.value, reload: async () => undefined }),
}));
vi.mock("@/integrations/supabase/client", () => {
  const builder = (table: string) => {
    const query: Record<string, unknown> = {};
    Object.assign(query, {
      select: () => query,
      order: () => query,
      eq: () => query,
      then: (resolve: (value: unknown) => void) => resolve({ data: db.tables[table] ?? [], error: null }),
    });
    return query;
  };
  const channel = { on: () => channel, subscribe: () => channel };
  return {
    supabase: {
      from: builder,
      channel: () => channel,
      removeChannel: async () => undefined,
      storage: { from: (bucket: string) => ({ upload: async (path: string, _file: File, options?: { contentType?: string }) => (db.uploads.push([bucket, path, options?.contentType]), { error: null }) }) },
    },
  };
});
const site = vi.hoisted(() => ({ videos: {} as Record<string, SignVideoRow>, content: {} as Record<string, { value: string }> }));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: site.videos, content: site.content }) }));
vi.mock("@/lib/admin.functions", () => ({ saveSignVideo: vi.fn(), unlinkSignVideo: vi.fn() }));
const authAccounts = vi.hoisted(() => ({ listAuthAccounts: vi.fn() }));
vi.mock("@/lib/auth-accounts.functions", () => authAccounts);

import { AuthAccountsTable } from "@/components/admin/AuthAccountsTable";
import { AuthAccountsSection } from "@/components/admin/AuthAccountsSection";
import { Footer } from "@/components/site/Footer";
import { emailLink, mapsLink, phoneLink } from "@/lib/contact-links";
import { uploadVideoFile, validateNewsVideo } from "@/lib/sign-links-client";
import { Route as NewsRoute } from "@/routes/news";
import { Route as LibraryRoute } from "@/routes/library";

const flush = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});

beforeEach(() => {
  db.tables = {};
  db.uploads = [];
  site.videos = {};
  site.content = {};
  search.value = {};
});

describe("«حسابات المستخدمين المسجلة في Auth»", () => {
  const accounts = [
    { id: "a", email: "old@example.com", full_name: "", created_at: "2026-11-01T10:00:00Z", last_sign_in_at: null },
    { id: "b", email: "new@example.com", full_name: "طالبة جديدة", created_at: "2026-11-20T10:00:00Z", last_sign_in_at: "2026-11-21T08:30:00Z" },
    { id: "b", email: "new@example.com", full_name: "طالبة جديدة", created_at: "2026-11-20T10:00:00Z", last_sign_in_at: "2026-11-21T08:30:00Z" },
  ];

  it("shows every account in one table, one row each, newest first", () => {
    render(<AuthAccountsTable accounts={accounts} />);
    expect(screen.getAllByRole("table")).toHaveLength(1);
    const table = screen.getByRole("table", { name: "حسابات المستخدمين المسجلة" });
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["#", "الاسم", "البريد الإلكتروني", "تاريخ التسجيل", "آخر تسجيل دخول"]);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2); // the same account is listed once
    expect(rows[0]).toHaveTextContent("طالبة جديدة");
    expect(rows[0]).toHaveTextContent("new@example.com");
    expect(rows[1]).toHaveTextContent("old@example.com");
    expect(rows[1]).toHaveTextContent("لم يسجل الدخول بعد");
    // Each account stays on one line.
    for (const cell of within(rows[0]!).getAllByRole("cell")) expect(cell.className).toContain("whitespace-nowrap");
  });
});

describe("«حسابات المستخدمين المسجلة في Auth» as its own section", () => {
  it("loads the accounts by itself (admin-only server function) and shows them in one table", async () => {
    authAccounts.listAuthAccounts.mockResolvedValue([
      { id: "1", email: "a@example.com", full_name: "أحمد", created_at: "2026-11-01T10:00:00Z", last_sign_in_at: null },
      { id: "2", email: "b@example.com", full_name: "منى", created_at: "2026-11-02T10:00:00Z", last_sign_in_at: "2026-11-21T10:00:00Z" },
    ]);
    render(<AuthAccountsSection />);
    await flush();
    expect(authAccounts.listAuthAccounts).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { name: /حسابات المستخدمين المسجلة في Auth/ })).toBeInTheDocument();
    expect(screen.getByTestId("auth-accounts-count")).toHaveTextContent("2");
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(3);
    expect(document.body.textContent).not.toMatch(/password|كلمة المرور:/i);
  });

  it("says when the accounts cannot be loaded, and tries again on «تحديث»", async () => {
    authAccounts.listAuthAccounts.mockReset();
    authAccounts.listAuthAccounts.mockRejectedValueOnce(new Error("Forbidden")).mockResolvedValueOnce([]);
    render(<AuthAccountsSection />);
    await flush();
    expect(screen.getByRole("alert")).toHaveTextContent("تعذر تحميل حسابات المستخدمين");
    await act(async () => {
      screen.getByRole("button", { name: /تحديث/ }).click();
    });
    await flush();
    expect(authAccounts.listAuthAccounts).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("footer contact details", () => {
  it("builds the map, phone and email links from the saved details", () => {
    expect(mapsLink(" 14 شارع محمد أمين شهيب – مصطفى كامل، الإسكندرية ")).toBe(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("14 شارع محمد أمين شهيب – مصطفى كامل، الإسكندرية")}`);
    expect(phoneLink("03 5454313")).toBe("tel:035454313");
    expect(phoneLink("+20 3 545-4313")).toBe("tel:+2035454313");
    expect(emailLink(" spedu@alexu.edu.eg ")).toBe("mailto:spedu@alexu.edu.eg");
  });

  it("makes the address, phone and email clickable (fax stays text), keeping the details and their order", async () => {
    site.content = { "contact.address": { value: "عنوان محفوظ" }, "contact.phone": { value: "03 1111111" }, "contact.fax": { value: "03 2222222" }, "contact.email": { value: "info@example.com" } };
    render(<Footer />);
    await flush();
    const items = screen.getByText("عنوان محفوظ").closest("ul")!.querySelectorAll("li");
    expect([...items].map((item) => item.textContent?.trim())).toEqual(["عنوان محفوظ", "03 1111111", "03 2222222", "info@example.com"]);
    const address = screen.getByRole("link", { name: /فتح موقع الكلية على خرائط Google/ });
    expect(address).toHaveAttribute("href", mapsLink("عنوان محفوظ"));
    expect(address).toHaveAttribute("target", "_blank");
    expect(address).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("link", { name: "اتصال بالرقم 03 1111111" })).toHaveAttribute("href", "tel:031111111");
    expect(screen.getByRole("link", { name: "info@example.com" })).toHaveAttribute("href", "mailto:info@example.com");
    expect(screen.getByText("03 2222222").closest("a")).toBeNull();
    expect(screen.queryByRole("link", { name: /03 2222222/ })).not.toBeInTheDocument();
  });
});

describe("news video", () => {
  it("accepts MP4 and WEBM up to 50 MB", () => {
    expect(validateNewsVideo(new File(["x"], "a.mp4", { type: "video/mp4" }))).toBeNull();
    expect(validateNewsVideo(new File(["x"], "a.webm", { type: "video/webm" }))).toBeNull();
    expect(validateNewsVideo(new File(["x"], "a.mov", { type: "video/quicktime" }))).toBe("يسمح بفيديو MP4 أو WEBM فقط.");
    const big = new File(["x"], "big.mp4", { type: "video/mp4" });
    Object.defineProperty(big, "size", { value: 50 * 1024 * 1024 + 1 });
    expect(validateNewsVideo(big)).toBe("الحد الأقصى لحجم الفيديو 50 ميجابايت.");
  });

  it("stores a WEBM news video as WEBM", async () => {
    const path = await uploadVideoFile(new File(["x"], "clip.webm", { type: "video/webm" }), "news-videos", validateNewsVideo);
    expect(path).toMatch(/^news-videos\/.+\.webm$/);
    expect(db.uploads).toEqual([["sign-videos", path, "video/webm"]]);
  });

  const Page = (NewsRoute as unknown as { options: { component: () => React.JSX.Element } }).options.component;
  const news = (id: string, image: string | null) => ({ id, title: `خبر ${id}`, body: "تفاصيل", tag: "عام", published_on: "2026-11-21", urgent: false, image_path: image, published: true });
  const video = (key: string): SignVideoRow => ({ key, label: "فيديو", page: "news-videos", description: "", lesson: "عام", video_path: "news-videos/v.webm", file_name: "v.webm", thumbnail_path: null });

  it("details page: the picture stays as it is, and a small «▶ مشاهدة الفيديو» under the title opens the video", async () => {
    db.tables["news_items"] = [news("1", null), news("2", "news/p.jpg"), news("3", "news/only.jpg")];
    site.videos = { "news-video:1": video("news-video:1"), "news-video:2": video("news-video:2") };
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());

    search.value = { newsId: "2" }; // picture and video
    const first = render(<Page />);
    await flush();
    let article = screen.getByRole("heading", { name: "خبر 2" }).closest("article")!;
    expect(article.querySelector("img")?.getAttribute("src")).toBe("/api/public/media/site-media/news/p.jpg");
    expect(article.querySelector("video")).toBeNull(); // no big video in the news card
    const heading = within(article).getByRole("heading", { name: "خبر 2" });
    const button = within(article).getByRole("button", { name: "مشاهدة فيديو الخبر: خبر 2" });
    expect(button).toHaveTextContent("مشاهدة الفيديو");
    expect(button.querySelector(".lucide-play")).not.toBeNull();
    expect(heading.nextElementSibling).toBe(button); // right under the title
    fireEvent.click(button);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("فيديو الخبر");
    const player = dialog.querySelector("video")!;
    expect(player).toHaveAttribute("src", "/api/public/media/sign-videos/news-videos/v.webm");
    expect(player).toHaveAttribute("controls");
    first.unmount();

    search.value = { newsId: "1" }; // video, no picture: the default picture as before
    const second = render(<Page />);
    await flush();
    article = screen.getByRole("heading", { name: "خبر 1" }).closest("article")!;
    expect(article.querySelector("img")).not.toBeNull();
    expect(within(article).getByRole("button", { name: "مشاهدة فيديو الخبر: خبر 1" })).toBeInTheDocument();
    second.unmount();

    search.value = { newsId: "3" }; // picture only: unchanged, no button
    render(<Page />);
    await flush();
    article = screen.getByRole("heading", { name: "خبر 3" }).closest("article")!;
    expect(article.querySelector("img")?.getAttribute("src")).toBe("/api/public/media/site-media/news/only.jpg");
    expect(within(article).queryByRole("button", { name: /مشاهدة فيديو الخبر/ })).not.toBeInTheDocument();
  });

  it("news cards: a small «▶ مشاهدة الفيديو» under the title opens the video directly; the card still opens the news item", async () => {
    vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
    db.tables["news_items"] = [news("1", null), news("2", "news/p.jpg")];
    site.videos = { "news-video:1": video("news-video:1") };
    search.value = {};
    render(<Page />);
    await flush();
    const link = screen.getByRole("link", { name: "فتح تفاصيل الخبر: خبر 1" });
    expect(link).toHaveAttribute("href", "/news?newsId=1");
    const card = link.parentElement!;
    const button = within(card).getByRole("button", { name: "مشاهدة فيديو الخبر: خبر 1" });
    expect(link.contains(button)).toBe(false); // not a button inside a link
    expect(within(card).getByRole("heading", { name: "خبر 1" }).nextElementSibling).toBe(button);
    expect(within(card).getByText("اقرأ المزيد")).toBeInTheDocument();
    expect(within(screen.getByRole("link", { name: "فتح تفاصيل الخبر: خبر 2" }).parentElement!).queryByRole("button", { name: /مشاهدة فيديو الخبر/ })).not.toBeInTheDocument();
    fireEvent.click(button);
    expect(navigate).not.toHaveBeenCalled(); // no need to open the news item
    expect(screen.getByRole("dialog").querySelector("video")).toHaveAttribute("src", "/api/public/media/sign-videos/news-videos/v.webm");
    // No small sign-language (hand + play) buttons in the news section.
    expect(document.querySelectorAll("section [data-sign-language-ui]")).toHaveLength(0);
  });
});

describe("library page after deletions", () => {
  it("shows what the database holds even when it is empty (no sample files come back)", async () => {
    db.tables["library_items"] = [];
    const Page = (LibraryRoute as unknown as { options: { component: () => React.JSX.Element } }).options.component;
    render(<Page />);
    await flush();
    // (Cards leaving with their exit animation may still be in the page for a moment.)
    expect(screen.getByText("لا توجد ملفات بعد في مكتبتك.")).toBeInTheDocument();
  });
});
