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
const students = vi.hoisted(() => ({ updateStudentProfile: vi.fn(), clearStudentProfile: vi.fn() }));
vi.mock("@/lib/admin-students.functions", () => students);
const links = vi.hoisted(() => ({ uploadLibraryVideo: vi.fn(), uploadVideoFile: vi.fn(), uploadCover: vi.fn(), uploadSlotVideo: vi.fn() }));
vi.mock("@/lib/sign-links-client", () => ({
  SIGN_CONTENT_GROUP: "sign-content",
  ...links,
  validateSignVideo: (file: File) => (file.name.endsWith(".mp4") ? null : "يسمح برفع فيديو MP4 فقط."),
}));
const site = vi.hoisted(() => ({ videos: {} as Record<string, SignVideoRow> }));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: site.videos, content: {} }) }));

import { AdminStudentsPanel } from "@/components/admin/AdminStudentsPanel";
import { ScheduleVideoManager } from "@/components/admin/ScheduleVideoManager";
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
  links.uploadVideoFile.mockResolvedValue("sign-library/new.mp4");
  links.uploadCover.mockResolvedValue("sign-library-covers/new.jpg");
  links.uploadSlotVideo.mockResolvedValue(undefined);
  students.updateStudentProfile.mockResolvedValue({ ok: true });
  students.clearStudentProfile.mockResolvedValue({ ok: true });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  // A chosen video is previewed from the computer before it is uploaded.
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

describe("«المسؤول»: «بيانات الطلاب»", () => {
  it("lists the students who saved a department or year, with their count and save date", async () => {
    render(<AdminStudentsPanel />);
    await flush();
    expect(screen.getByRole("heading", { name: "بيانات الطلاب" })).toBeInTheDocument();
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

  it("lets the administrator correct a student's name, department and year", async () => {
    render(<AdminStudentsPanel />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "تعديل بيانات منى حسن" }));
    fireEvent.change(screen.getByLabelText("اسم الطالب بالكامل"), { target: { value: "منى حسن علي" } });
    fireEvent.change(screen.getByLabelText("القسم"), { target: { value: "educational-technology" } });
    fireEvent.change(screen.getByLabelText("الفرقة الدراسية"), { target: { value: "3" } });
    const save = screen.getByRole("button", { name: /حفظ/ });
    await act(async () => {
      fireEvent.click(save);
      fireEvent.click(save); // a double press saves once
    });
    expect(students.updateStudentProfile).toHaveBeenCalledTimes(1);
    expect(students.updateStudentProfile).toHaveBeenCalledWith({ data: { id: "2", full_name: "منى حسن علي", department: "educational-technology", study_year: "3" } });
    expect(screen.getByRole("status")).toHaveTextContent("تم حفظ تعديل بيانات «منى حسن علي».");
    expect(screen.getByRole("button", { name: "تعديل بيانات منى حسن" })).toBeEnabled(); // ready again
  });

  it("deletes a student's saved details after confirming, keeping the account", async () => {
    render(<AdminStudentsPanel />);
    await flush();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حذف بيانات أحمد علي" }));
    });
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("يبقى حساب الطالب كما هو"));
    expect(students.clearStudentProfile).toHaveBeenCalledWith({ data: { id: "1" } });
    expect(screen.getByRole("status")).toHaveTextContent("تم حذف بيانات «أحمد علي» المحفوظة.");
  });

  it("does nothing when the deletion is not confirmed", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    render(<AdminStudentsPanel />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "حذف بيانات أحمد علي" }));
    expect(students.clearStudentProfile).not.toHaveBeenCalled();
  });
});

describe("«المسؤول»: «إدارة فيديوهات لغة الإشارة»", () => {
  const videos = {
    "sign-library:a": row("sign-library:a", "التحية", { lesson: "مصطلحات", description: "إشارة التحية" }),
    "sign-library:b": row("sign-library:b", "مسودة", { page: "sign-library" }),
    "deaf-support:term:1": row("deaf-support:term:1", "يلا", { page: "/deaf-support" }),
  };

  it("«إضافة فيديو جديد»: uploads a video from the computer with its title, previewed before saving", async () => {
    const onRefresh = vi.fn(async () => {});
    render(<SignContentManager videos={videos} onRefresh={onRefresh} />);
    expect(screen.getByRole("heading", { name: "إدارة فيديوهات لغة الإشارة" })).toBeInTheDocument();
    expect(screen.queryByLabelText("عنوان الفيديو")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "إضافة فيديو جديد" }));
    fireEvent.change(screen.getByLabelText("عنوان الفيديو"), { target: { value: "المحاضرة" } });
    const file = new File([new Uint8Array(10)], "lecture.mp4", { type: "video/mp4" });
    fireEvent.change(screen.getByLabelText(/رفع ملف الفيديو من الكمبيوتر/), { target: { files: [file] } });
    expect(screen.getByLabelText("معاينة الفيديو الجديد قبل النشر")).toHaveAttribute("src", "blob:preview");
    const save = screen.getByRole("button", { name: "حفظ الفيديو" });
    await act(async () => {
      fireEvent.click(save);
      fireEvent.click(save); // a double press uploads once
    });
    expect(links.uploadLibraryVideo).toHaveBeenCalledTimes(1);
    expect(links.uploadLibraryVideo).toHaveBeenCalledWith(file, "المحاضرة", { category: "عام", description: "", published: true });
    expect(onRefresh).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("تم حفظ «المحاضرة» ونشره للطلاب في صفحة «لغة الإشارة».");
    expect(screen.queryByLabelText("عنوان الفيديو")).not.toBeInTheDocument(); // the form closes
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  });

  it("keeps the optional category and description, and asks for a title and a file", async () => {
    render(<SignContentManager videos={videos} onRefresh={vi.fn(async () => {})} />);
    fireEvent.click(screen.getByRole("button", { name: "إضافة فيديو جديد" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("اكتب عنوان الفيديو.");
    fireEvent.change(screen.getByLabelText("عنوان الفيديو"), { target: { value: "التحية" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("اختر ملف الفيديو من جهازك (MP4).");
    fireEvent.change(screen.getByLabelText(/القسم \/ التصنيف/), { target: { value: "مصطلحات جامعية" } });
    fireEvent.change(screen.getByLabelText(/شرح أو وصف الفيديو/), { target: { value: "الدرس في القاعة" } });
    fireEvent.click(screen.getByRole("checkbox"));
    const file = new File([new Uint8Array(10)], "hello.mp4", { type: "video/mp4" });
    fireEvent.change(screen.getByLabelText(/رفع ملف الفيديو من الكمبيوتر/), { target: { files: [file] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو" }));
    });
    expect(links.uploadLibraryVideo).toHaveBeenCalledWith(file, "التحية", { category: "مصطلحات جامعية", description: "الدرس في القاعة", published: false });
    expect(screen.getByRole("status")).toHaveTextContent("لن يظهر للطلاب حتى تضغط «نشر»");
  });

  it("lists only content items in the library and edits, hides or deletes them", async () => {
    render(<SignContentManager videos={videos} onRefresh={vi.fn(async () => {})} />);
    const library = screen.getByRole("list", { name: "الفيديوهات المحفوظة" });
    expect(within(library).getAllByRole("listitem")).toHaveLength(2);
    expect(within(library).queryByText("يلا")).not.toBeInTheDocument();
    expect(within(library).getByText("غير منشور في صفحة «لغة الإشارة»")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "إخفاء التحية" }));
    });
    expect(server.saveSignVideo).toHaveBeenCalledWith({ data: expect.objectContaining({ key: "sign-library:a", page: "sign-library", label: "التحية", lesson: "مصطلحات" }) });

    fireEvent.click(screen.getByRole("button", { name: "تعديل التحية" }));
    fireEvent.change(screen.getByLabelText("عنوان الفيديو"), { target: { value: "التحية الصباحية" } });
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

  it("watches a saved video before publishing it, and replaces a video with a new file and cover", async () => {
    render(<SignContentManager videos={videos} onRefresh={vi.fn(async () => {})} />);
    fireEvent.click(screen.getByRole("button", { name: "مشاهدة مسودة" }));
    expect(document.querySelector("video")?.getAttribute("src")).toBe("/api/public/media/sign-videos/sign-library/14.mp4");

    fireEvent.click(screen.getByRole("button", { name: "تعديل التحية" }));
    const file = new File([new Uint8Array(10)], "new.mp4", { type: "video/mp4" });
    fireEvent.change(screen.getByLabelText(/استبدال الفيديو/), { target: { files: [file] } });
    expect(screen.getByLabelText("معاينة الفيديو البديل قبل الحفظ")).toHaveAttribute("src", "blob:preview");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ التعديلات" }));
    });
    expect(links.uploadVideoFile).toHaveBeenCalledWith(file);
    expect(server.saveSignVideo).toHaveBeenLastCalledWith({ data: expect.objectContaining({ key: "sign-library:a", video_path: "sign-library/new.mp4", file_name: "new.mp4", thumbnail_path: "sign-library-covers/new.jpg", page: "sign-content" }) });
  });
});

describe("«المسؤول»: the timetable's explanation video", () => {
  const key = "sign:/schedules#جدول المحاضرات";

  it("uploads the video students open with «مشاهدة الفيديو» under the table", async () => {
    const onRefresh = vi.fn(async () => {});
    render(<ScheduleVideoManager videos={{}} onRefresh={onRefresh} />);
    expect(screen.getByRole("heading", { name: "فيديو شرح الجدول الدراسي" })).toBeInTheDocument();
    expect(screen.getByText(/لم يُرفع فيديو شرح الجدول بعد/)).toBeInTheDocument();
    const file = new File([new Uint8Array(10)], "table.mp4", { type: "video/mp4" });
    fireEvent.change(screen.getByLabelText(/ملف الفيديو من جهازك/), { target: { files: [file] } });
    expect(screen.getByLabelText("معاينة فيديو شرح الجدول قبل الحفظ")).toHaveAttribute("src", "blob:preview");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو" }));
    });
    expect(links.uploadSlotVideo).toHaveBeenCalledWith(key, "شرح جدول المحاضرات", "الجداول الدراسية", file);
    expect(onRefresh).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("تم حفظ فيديو شرح الجدول");
  });

  it("keeps the saved video (no delete button) and only replaces it after confirming", async () => {
    const current = { [key]: row(key, "شرح جدول المحاضرات", { page: "sign-pages", video_path: "sign-pages/t.mp4" }) };
    render(<ScheduleVideoManager videos={current} onRefresh={vi.fn(async () => {})} />);
    expect(document.querySelector("video")?.getAttribute("src")).toBe("/api/public/media/sign-videos/sign-pages/t.mp4");
    expect(screen.queryByRole("button", { name: /حذف/ })).not.toBeInTheDocument();
    const file = new File([new Uint8Array(10)], "new.mp4", { type: "video/mp4" });
    fireEvent.change(screen.getByLabelText(/استبدال الفيديو بملف جديد/), { target: { files: [file] } });
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "استبدال الفيديو" }));
    });
    expect(links.uploadSlotVideo).not.toHaveBeenCalled(); // cancelled: the saved video stays
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "استبدال الفيديو" }));
    });
    expect(window.confirm).toHaveBeenLastCalledWith("استبدال فيديو شرح الجدول الحالي بالملف الجديد؟");
    expect(links.uploadSlotVideo).toHaveBeenCalledWith(key, "شرح جدول المحاضرات", "الجداول الدراسية", file);
    expect(server.deleteSignVideo).not.toHaveBeenCalled();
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

  it("shows each video as a card with its picture, title and «مشاهدة الفيديو»", async () => {
    site.videos = { "sign-library:a": row("sign-library:a", "التحية", { thumbnail_path: "sign-library-covers/a.jpg" }) };
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
    render(<Page />);
    await flush();
    const card = screen.getByRole("heading", { name: "التحية" }).closest("article")!;
    expect(card.querySelector("img")?.getAttribute("src")).toBe("/api/public/media/site-media/sign-library-covers/a.jpg");
    const watch = within(card).getByRole("button", { name: "مشاهدة الفيديو: التحية" });
    expect(watch).toHaveTextContent("مشاهدة الفيديو");
    fireEvent.click(watch);
    expect(screen.getByRole("dialog").querySelector("video")?.getAttribute("src")).toBe("/api/public/media/sign-videos/sign-library/14.mp4");
  });

  it("has no banner, heading, counter or «coming soon» message — nothing shows when nothing is published", async () => {
    site.videos = {};
    const { container } = render(<Page />);
    await flush();
    for (const text of ["لغة الإشارة", "المحتوى التعليمي", "سيتم نشر الدروس والمواد التعليمية هنا قريبًا.", "0 عنصر", "التعلم المرئي والتواصل"]) {
      expect(screen.queryByText(text)).not.toBeInTheDocument();
    }
    expect(container.querySelector("header, h1, h2, svg")).toBeNull();
    expect(container.textContent?.trim()).toBe("");
  });

  it("still shows the published video cards, without the removed heading and counter", async () => {
    site.videos = { "sign-library:a": row("sign-library:a", "التحية") };
    render(<Page />);
    await flush();
    expect(screen.getByRole("heading", { name: "التحية" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(screen.queryByText("المحتوى التعليمي")).not.toBeInTheDocument();
    expect(screen.queryByText(/عنصر$/)).not.toBeInTheDocument();
  });
});
