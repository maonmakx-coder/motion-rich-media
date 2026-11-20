import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }) }));

const db = vi.hoisted(() => ({ profiles: [] as unknown[], filters: [] as string[] }));
vi.mock("@/integrations/supabase/client", () => {
  const query = {
    select: () => query,
    or: (filter: string) => (db.filters.push(`or:${filter}`), query),
    order: () => query,
    then: (resolve: (value: unknown) => void) => resolve({ data: db.profiles, error: null }),
  };
  return { supabase: { from: (table: string) => (db.filters.push(`from:${table}`), query), storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({ error: null }) }) } } };
});

const server = vi.hoisted(() => ({ saveSignVideo: vi.fn(), deleteSignVideo: vi.fn() }));
vi.mock("@/lib/admin.functions", () => server);
const links = vi.hoisted(() => ({ uploadLibraryVideo: vi.fn() }));
vi.mock("@/lib/sign-links-client", () => ({
  SIGN_CONTENT_GROUP: "sign-content",
  uploadLibraryVideo: links.uploadLibraryVideo,
  validateSignVideo: (file: File) => (file.name.endsWith(".mp4") ? null : "يسمح برفع فيديو MP4 فقط."),
}));
const site = vi.hoisted(() => ({ videos: {} as Record<string, SignVideoRow> }));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: site.videos, content: {} }) }));

import { AdminStudentsPanel } from "@/components/admin/AdminStudentsPanel";
import { SignContentManager } from "@/components/admin/SignContentManager";
import { Route as SignLanguageRoute } from "@/routes/sign-language";

const flush = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});

const row = (key: string, label: string, overrides: Partial<SignVideoRow> = {}): SignVideoRow => ({
  key, label, page: "sign-content", description: "", lesson: "عام", video_path: `sign-library/${key.length}.mp4`, file_name: "v.mp4", thumbnail_path: null, ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  db.filters = [];
  db.profiles = [
    { id: "1", full_name: "أحمد علي", email: "ahmed@example.com", department: "educational-technology", study_year: "0", created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-20T09:30:00Z" },
    { id: "2", full_name: "منى حسن", email: "mona@example.com", department: "art-education", study_year: "2", created_at: "2026-11-02T10:00:00Z", updated_at: "2026-11-19T09:30:00Z" },
    { id: "3", full_name: "مدير الموقع", email: "admin@edusp-portal.app", department: "art-education", study_year: "1", created_at: "2026-11-02T10:00:00Z", updated_at: "2026-11-19T09:30:00Z" },
  ];
  server.saveSignVideo.mockResolvedValue({ ok: true });
  server.deleteSignVideo.mockResolvedValue({ ok: true });
  links.uploadLibraryVideo.mockResolvedValue({});
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("«المسؤول»: students who saved their timetable details", () => {
  it("lists the students who saved a department or year, with their count and save date", async () => {
    render(<AdminStudentsPanel />);
    await flush();
    expect(db.filters).toEqual(["from:profiles", "or:department.not.is.null,study_year.not.is.null"]);
    expect(screen.getByTestId("students-total")).toHaveTextContent("2"); // the admin account is not a student
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("أحمد علي");
    expect(rows[0]).toHaveTextContent("تكنولوجيا التعليم");
    expect(rows[0]).toHaveTextContent("الفرقة الأولى");
    expect(rows[0]).toHaveTextContent(/2026|٢٠٢٦/);
    expect(screen.queryByText("مدير الموقع")).not.toBeInTheDocument();
  });

  it("searches by name and filters by department and year", async () => {
    render(<AdminStudentsPanel />);
    await flush();
    fireEvent.change(screen.getByPlaceholderText(/ابحث باسم الطالب/), { target: { value: "منى" } });
    expect(screen.getByTestId("students-shown")).toHaveTextContent("1");
    fireEvent.change(screen.getByPlaceholderText(/ابحث باسم الطالب/), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("فلترة حسب القسم"), { target: { value: "educational-technology" } });
    expect(screen.getByTestId("students-shown")).toHaveTextContent("1");
    fireEvent.change(screen.getByLabelText("فلترة حسب الفرقة الدراسية"), { target: { value: "2" } });
    expect(screen.getByText("لا يوجد طلاب مطابقون للبحث أو الفلاتر.")).toBeInTheDocument();
  });
});

describe("«المسؤول»: sign-language content management", () => {
  const videos = {
    "sign-library:a": row("sign-library:a", "التحية", { lesson: "مصطلحات", description: "إشارة التحية" }),
    "sign-library:b": row("sign-library:b", "مسودة", { page: "sign-library" }),
    "deaf-support:term:1": row("deaf-support:term:1", "يلا", { page: "/deaf-support" }),
  };

  it("adds content with title, category, description and video, then refreshes the library", async () => {
    const onRefresh = vi.fn(async () => {});
    render(<SignContentManager videos={videos} onRefresh={onRefresh} />);
    fireEvent.change(screen.getByLabelText("عنوان المحتوى"), { target: { value: "المحاضرة" } });
    fireEvent.change(screen.getByLabelText("القسم / التصنيف"), { target: { value: "مصطلحات جامعية" } });
    fireEvent.change(screen.getByLabelText("شرح أو وصف المحتوى"), { target: { value: "الدرس في القاعة" } });
    const file = new File([new Uint8Array(10)], "lecture.mp4", { type: "video/mp4" });
    fireEvent.change(screen.getByLabelText(/رفع ملف الفيديو/), { target: { files: [file] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "إضافة المحتوى" }));
    });
    expect(links.uploadLibraryVideo).toHaveBeenCalledWith(file, "المحاضرة", { title: "المحاضرة", category: "مصطلحات جامعية", description: "الدرس في القاعة", published: true });
    expect(onRefresh).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("تمت إضافة «المحاضرة» إلى مكتبة إدارة المحتوى.");
  });

  it("lists only content items in the library and edits, hides or deletes them", async () => {
    render(<SignContentManager videos={videos} onRefresh={vi.fn(async () => {})} />);
    const library = screen.getByRole("list", { name: "مكتبة إدارة المحتوى" });
    expect(within(library).getAllByRole("listitem")).toHaveLength(2);
    expect(within(library).queryByText("يلا")).not.toBeInTheDocument();
    expect(within(library).getByText("غير منشور في صفحة «لغة الإشارة»")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "إخفاء التحية" }));
    });
    expect(server.saveSignVideo).toHaveBeenCalledWith({ data: expect.objectContaining({ key: "sign-library:a", page: "sign-library", label: "التحية", lesson: "مصطلحات" }) });

    fireEvent.click(screen.getByRole("button", { name: "تعديل التحية" }));
    fireEvent.change(screen.getAllByLabelText("عنوان المحتوى")[1]!, { target: { value: "التحية الصباحية" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ التعديلات" }));
    });
    expect(server.saveSignVideo).toHaveBeenLastCalledWith({ data: expect.objectContaining({ key: "sign-library:a", label: "التحية الصباحية", video_path: "sign-library/14.mp4" }) });
    expect(server.saveSignVideo.mock.lastCall![0].data).not.toHaveProperty("thumbnail_path");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حذف مسودة" }));
    });
    expect(server.deleteSignVideo).toHaveBeenCalledWith({ data: { key: "sign-library:b" } });
  });
});

describe("the public «لغة الإشارة» page", () => {
  const Page = (SignLanguageRoute as unknown as { options: { component: () => React.JSX.Element } }).options.component;

  it("shows only published content with its sign-language video, and no management tools", async () => {
    site.videos = {
      "sign-library:a": row("sign-library:a", "التحية", { lesson: "مصطلحات", description: "إشارة التحية" }),
      "sign-library:b": row("sign-library:b", "رفع للربط فقط", { page: "sign-library" }),
      "icon-tutorial:x": row("icon-tutorial:x", "أيقونة", { page: "icon-tutorials" }),
    };
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
    render(<Page />);
    await flush();
    expect(screen.getByRole("heading", { name: "التحية" })).toBeInTheDocument();
    expect(screen.getByText("إشارة التحية")).toBeInTheDocument();
    expect(screen.queryByText("رفع للربط فقط")).not.toBeInTheDocument();
    expect(screen.queryByText("أيقونة")).not.toBeInTheDocument();
    for (const tool of [/إضافة/, /تعديل/, /حذف/, /إدارة المحتوى/]) expect(screen.queryByRole("button", { name: tool })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "لغة الإشارة: شرح «التحية»" }));
    expect(screen.getByRole("dialog").querySelector("video")?.getAttribute("src")).toBe("/api/public/media/sign-videos/sign-library/14.mp4");
  });

  it("says content is coming soon when nothing is published", async () => {
    site.videos = {};
    render(<Page />);
    await flush();
    expect(screen.getByText("سيتم نشر الدروس والمواد التعليمية هنا قريبًا.")).toBeInTheDocument();
  });
});
