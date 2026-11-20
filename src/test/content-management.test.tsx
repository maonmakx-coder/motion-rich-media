import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TutorialRow } from "@/lib/content-library";

const server = vi.hoisted(() => ({ saveSignVideo: vi.fn(), deleteSignVideo: vi.fn(), relinkSignVideo: vi.fn() }));
vi.mock("@/lib/admin.functions", () => server);

const client = vi.hoisted(() => ({
  uploads: [] as Array<{ bucket: string; path: string; type: string }>,
  uploadWithProgress: vi.fn(),
  removeUploadedFiles: vi.fn(),
  captureVideoCover: vi.fn(),
}));
vi.mock("@/lib/sign-library-client", () => ({
  uploadWithProgress: client.uploadWithProgress,
  removeUploadedFiles: client.removeUploadedFiles,
  captureVideoCover: client.captureVideoCover,
}));

// Rows returned by the sign_videos query, and the filters the section used.
const db = vi.hoisted(() => ({ rows: [] as TutorialRow[], filters: [] as string[], loads: 0 }));
vi.mock("@/integrations/supabase/client", () => {
  const query = {
    select: () => query,
    eq: (column: string, value: string) => (db.filters.push(`${column}=${value}`), query),
    like: (column: string, value: string) => (db.filters.push(`${column}~${value}`), query),
    order: () => query,
    then: (resolve: (value: unknown) => void) => {
      db.loads++;
      resolve({ data: db.rows, error: null });
    },
  };
  return { supabase: { from: (table: string) => (db.filters.push(`from:${table}`), query) } };
});

import { ContentManagementSection } from "@/components/admin/content/ContentManagementSection";

const row = (id: string, overrides: Partial<TutorialRow> = {}): TutorialRow => ({
  key: `icon-tutorial:${id}`,
  label: `شرح ${id}`,
  description: "",
  lesson: "",
  page: "icon-tutorials",
  video_path: `icon-tutorials/${id}.mp4`,
  file_name: `${id}.mp4`,
  thumbnail_path: `icon-tutorial-thumbnails/${id}.jpg`,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  ...overrides,
});

const mp4 = (name = "bell.mp4") => new File([new Uint8Array(4096)], name, { type: "video/mp4" });
let onChanged: ReturnType<typeof vi.fn>;

async function renderSection() {
  render(<ContentManagementSection onChanged={onChanged as never} />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const tab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  db.rows = [
    row("header.search", { label: "طريقة البحث في الموقع", description: "اكتب الكلمة ثم اضغط بحث", updated_at: "2026-11-10T10:00:00Z" }),
    row("accessibility.font-increase", { label: "تكبير الخط", updated_at: "2026-11-05T10:00:00Z" }),
  ];
  db.filters = [];
  db.loads = 0;
  client.uploads = [];
  onChanged = vi.fn(async () => {});
  client.uploadWithProgress.mockImplementation((bucket: string, path: string, _file: Blob, type: string, onProgress: (n: number) => void) => {
    client.uploads.push({ bucket, path, type });
    onProgress(0.5);
    return { promise: Promise.resolve().then(() => onProgress(1)), abort: vi.fn() };
  });
  client.captureVideoCover.mockResolvedValue(new Blob(["jpg"], { type: "image/jpeg" }));
  client.removeUploadedFiles.mockResolvedValue(undefined);
  server.saveSignVideo.mockResolvedValue({ ok: true });
  server.deleteSignVideo.mockResolvedValue({ ok: true });
  server.relinkSignVideo.mockResolvedValue({ ok: true });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("content management section: dashboard", () => {
  it("loads icon tutorial videos from the database and shows coverage of the site's icons", async () => {
    await renderSection();
    expect(db.filters).toEqual(["from:sign_videos", "page=icon-tutorials", "key~icon-tutorial:%"]);
    expect(screen.getByRole("heading", { name: "قسم إدارة المحتوى" })).toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((item) => item.textContent?.trim())).toEqual(["لوحة التحكم", "إضافة فيديو", "مكتبة الفيديوهات", "الربط بالأيقونات", "قاعدة البيانات"]);
    expect(screen.getByRole("tab", { name: "لوحة التحكم" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("progressbar", { name: "نسبة الأيقونات التي لها فيديو" })).toHaveAttribute("aria-valuenow", "8");
    expect(screen.getByText("لها فيديو شرح").nextSibling).toHaveTextContent("2");
    expect(screen.getByText("تنتظر فيديو").nextSibling).toHaveTextContent("23");
  });

  it("warns about a video whose icon no longer exists, without hiding it", async () => {
    db.rows.push(row("old.removed-icon"));
    await renderSection();
    expect(screen.getByText(/1 فيديو مرتبط بأيقونة لم تعد موجودة/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "عرض في المكتبة" }));
    expect(screen.getByText("أيقونة لم تعد موجودة في الموقع")).toBeInTheDocument();
  });

  it("moves between tabs with the arrow keys (right to left)", async () => {
    await renderSection();
    const first = screen.getByRole("tab", { name: "لوحة التحكم" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "إضافة فيديو" })).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "إضافة فيديو" }));
    fireEvent.keyDown(document.activeElement!, { key: "End" });
    expect(screen.getByRole("tab", { name: "قاعدة البيانات" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("content management section: adding a video", () => {
  it("uploads the sign-language video, creates a cover and links it to the chosen icon", async () => {
    await renderSection();
    tab("إضافة فيديو");
    fireEvent.change(screen.getByLabelText("الأيقونة التي يشرحها الفيديو"), { target: { value: "header.notifications" } });
    expect(screen.getByLabelText("عنوان الفيديو")).toHaveValue("شرح استخدام جرس التنبيهات");
    expect(screen.getByText("لا يوجد فيديو لهذه الأيقونة بعد.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("وصف مختصر لما يشرحه الفيديو (اختياري)"), { target: { value: "مكان التنبيهات الجديدة" } });
    fireEvent.change(screen.getByLabelText("ملف فيديو لغة الإشارة"), { target: { files: [mp4()] } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "رفع الفيديو وربطه بالأيقونة" }));
    });

    await waitFor(() => expect(server.saveSignVideo).toHaveBeenCalledTimes(1));
    expect(client.uploads).toEqual([
      { bucket: "sign-videos", path: expect.stringMatching(/^icon-tutorials\/[0-9a-f-]{36}\.mp4$/), type: "video/mp4" },
      { bucket: "site-media", path: expect.stringMatching(/^icon-tutorial-thumbnails\/[0-9a-f-]{36}\.jpg$/), type: "image/jpeg" },
    ]);
    expect(server.saveSignVideo).toHaveBeenCalledWith({
      data: {
        key: "icon-tutorial:header.notifications",
        label: "شرح استخدام جرس التنبيهات",
        description: "مكان التنبيهات الجديدة",
        lesson: "التنقل في الموقع",
        page: "icon-tutorials",
        video_path: client.uploads[0]!.path,
        file_name: "bell.mp4",
        thumbnail_path: client.uploads[1]!.path,
      },
    });
    expect(await screen.findByText("تم رفع الفيديو وربطه بأيقونة «جرس التنبيهات».")).toBeInTheDocument();
    expect(db.loads).toBe(2); // reloaded from the database after saving
    expect(onChanged).toHaveBeenCalled();
  });

  it("starts on the first icon without a video, and on the chosen icon from the links", async () => {
    await renderSection();
    tab("إضافة فيديو");
    expect(screen.getByLabelText("الأيقونة التي يشرحها الفيديو")).toHaveValue("accessibility.font-decrease");
    tab("الربط بالأيقونات");
    fireEvent.click(screen.getByRole("button", { name: "رفع فيديو لأيقونة التنبيه المرئي" }));
    expect(screen.getByLabelText("الأيقونة التي يشرحها الفيديو")).toHaveValue("deaf-support.visual-alert");
    expect(screen.getByLabelText("عنوان الفيديو")).toHaveValue("شرح استخدام التنبيه المرئي");
  });

  it("refuses files that are not MP4 before uploading anything", async () => {
    await renderSection();
    tab("إضافة فيديو");
    fireEvent.change(screen.getByLabelText("الأيقونة التي يشرحها الفيديو"), { target: { value: "header.notifications" } });
    fireEvent.change(screen.getByLabelText("ملف فيديو لغة الإشارة"), { target: { files: [new File(["x"], "sign.mov", { type: "video/quicktime" })] } });
    expect(screen.getByRole("alert")).toHaveTextContent("يسمح برفع فيديو بصيغة MP4 فقط.");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "رفع الفيديو وربطه بالأيقونة" }));
    });
    expect(screen.getByText("اختر ملف فيديو لغة الإشارة بصيغة MP4.")).toBeInTheDocument();
    expect(client.uploadWithProgress).not.toHaveBeenCalled();
    expect(server.saveSignVideo).not.toHaveBeenCalled();
  });

  it("edits the title of a saved video without re-uploading or dropping its cover", async () => {
    await renderSection();
    tab("الربط بالأيقونات");
    fireEvent.click(screen.getByRole("button", { name: "تغيير فيديو البحث في الموقع" }));
    expect(screen.getByRole("tab", { name: "إضافة فيديو" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("الأيقونة التي يشرحها الفيديو")).toHaveValue("header.search");
    expect(screen.getByLabelText("عنوان الفيديو")).toHaveValue("طريقة البحث في الموقع");
    fireEvent.change(screen.getByLabelText("عنوان الفيديو"), { target: { value: "استخدام البحث" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ التعديلات" }));
    });
    await waitFor(() => expect(server.saveSignVideo).toHaveBeenCalledTimes(1));
    expect(client.uploadWithProgress).not.toHaveBeenCalled();
    const sent = server.saveSignVideo.mock.calls[0]![0].data;
    expect(sent).toMatchObject({ key: "icon-tutorial:header.search", label: "استخدام البحث", video_path: "icon-tutorials/header.search.mp4", file_name: "header.search.mp4" });
    expect(sent).not.toHaveProperty("thumbnail_path");
  });

  it("removes the uploaded files again when saving is refused, and explains why", async () => {
    server.saveSignVideo.mockRejectedValue(new Error("Forbidden"));
    await renderSection();
    tab("إضافة فيديو");
    fireEvent.change(screen.getByLabelText("الأيقونة التي يشرحها الفيديو"), { target: { value: "library.preview" } });
    fireEvent.change(screen.getByLabelText("ملف فيديو لغة الإشارة"), { target: { files: [mp4()] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "رفع الفيديو وربطه بالأيقونة" }));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("ليست لديك صلاحية مسؤول إدارة المحتوى");
    expect(client.removeUploadedFiles).toHaveBeenCalledWith("sign-videos", [client.uploads[0]!.path]);
    expect(client.removeUploadedFiles).toHaveBeenCalledWith("site-media", [client.uploads[1]!.path]);
    expect(onChanged).not.toHaveBeenCalled();
  });
});

describe("content management section: library, icon links and database", () => {
  it("searches the library, plays a video in place and deletes a video after confirmation", async () => {
    await renderSection();
    tab("مكتبة الفيديوهات");
    const list = screen.getByRole("list", { name: "الفيديوهات المحفوظة" });
    expect(within(list).getAllByRole("heading", { level: 4 }).map((item) => item.textContent)).toEqual(["طريقة البحث في الموقع", "تكبير الخط"]);
    fireEvent.change(screen.getByPlaceholderText(/ابحث بعنوان الفيديو/), { target: { value: "الخط" } });
    expect(within(list).getAllByRole("heading", { level: 4 }).map((item) => item.textContent)).toEqual(["تكبير الخط"]);

    fireEvent.click(screen.getByRole("button", { name: "تشغيل: تكبير الخط" }));
    expect(list.querySelector("video")?.getAttribute("src")).toBe("/api/public/media/sign-videos/icon-tutorials/accessibility.font-increase.mp4");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حذف فيديو تكبير الخط" }));
    });
    expect(window.confirm).toHaveBeenCalled();
    expect(server.deleteSignVideo).toHaveBeenCalledWith({ data: { key: "icon-tutorial:accessibility.font-increase" } });
    expect(await screen.findByText("تم حذف فيديو «تكبير حجم الخط» من المكتبة.")).toBeInTheDocument();
  });

  it("does nothing when the deletion is not confirmed", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    await renderSection();
    tab("مكتبة الفيديوهات");
    fireEvent.click(screen.getByRole("button", { name: "حذف فيديو تكبير الخط" }));
    expect(server.deleteSignVideo).not.toHaveBeenCalled();
  });

  it("lists every icon with its status and moves a video to an icon that has none", async () => {
    await renderSection();
    tab("الربط بالأيقونات");
    fireEvent.click(screen.getByRole("button", { name: /تحتاج فيديو/ }));
    expect(screen.queryByText("البحث في الموقع")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "رفع فيديو لأيقونة جرس التنبيهات" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /كل الأيقونات/ }));

    fireEvent.click(screen.getByRole("button", { name: "نقل فيديو البحث في الموقع إلى أيقونة أخرى" }));
    const select = screen.getByLabelText("الأيقونة الجديدة لفيديو طريقة البحث في الموقع");
    expect(within(select).queryByRole("option", { name: "تكبير حجم الخط" })).not.toBeInTheDocument(); // already has a video
    fireEvent.change(select, { target: { value: "library.search" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "نقل الفيديو" }));
    });
    expect(server.relinkSignVideo).toHaveBeenCalledWith({ data: { fromKey: "icon-tutorial:header.search", toKey: "icon-tutorial:library.search" } });
    expect(await screen.findByText("تم نقل فيديو «طريقة البحث في الموقع» إلى أيقونة «البحث داخل المكتبة».")).toBeInTheDocument();
  });

  it("shows the saved records with their dates and can export them", async () => {
    await renderSection();
    tab("قاعدة البيانات");
    const table = screen.getByRole("table", { name: "بيانات فيديوهات شرح الأيقونات" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("icon-tutorial:header.search");
    expect(rows[1]).toHaveTextContent("البحث في الموقع");
    expect(screen.getByRole("button", { name: /تصدير Excel/ })).toBeEnabled();

    db.rows = [];
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /تحديث البيانات/ }));
    });
    expect(within(table).getByText("لا توجد سجلات بعد.")).toBeInTheDocument();
  });

  it("shows a clear message when the records cannot be loaded", async () => {
    const { supabase } = await import("@/integrations/supabase/client");
    const failing = { select: () => failing, eq: () => failing, like: () => failing, order: () => failing, then: (resolve: (value: unknown) => void) => resolve({ data: null, error: { message: "network" } }) };
    vi.spyOn(supabase, "from").mockReturnValueOnce(failing as never);
    await renderSection();
    expect(screen.getByRole("alert")).toHaveTextContent("تعذر تحميل بيانات الفيديوهات");
  });
});
