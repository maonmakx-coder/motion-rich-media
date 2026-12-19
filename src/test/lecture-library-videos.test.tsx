import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  useRouterState: ({ select }: { select: (state: { location: { pathname: string } }) => string }) => select({ location: { pathname: "/schedules" } }),
}));

// A small stand-in for the database: queries resolve with the table's rows; writes are recorded.
const db = vi.hoisted(() => ({
  tables: {} as Record<string, unknown[]>,
  writes: [] as Array<[string, string, unknown]>,
  uploads: [] as Array<[string, string, string | undefined]>,
  removed: [] as string[][],
}));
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
      eq: (column: string, value: unknown) => (db.writes.push([table, `eq:${column}`, value]), query),
      insert: (row: unknown) => (db.writes.push([table, "insert", row]), query),
      update: (row: unknown) => (db.writes.push([table, "update", row]), query),
      delete: () => (db.writes.push([table, "delete", null]), query),
      single: async () => ({ data: { id: "new-item" }, error: null }),
      maybeSingle: async () => ({ data: null, error: null }),
      then: (resolve: (value: unknown) => void) => resolve({ data: db.tables[table] ?? [], error: null }),
    });
    return query;
  };
  const channel = { on: () => channel, subscribe: () => channel };
  return {
    supabase: {
      from: builder,
      auth: { getUser: async () => ({ data: { user: null } }) },
      channel: () => channel,
      removeChannel: async () => undefined,
      storage: {
        from: (bucket: string) => ({
          upload: async (path: string, _file: File, options?: { contentType?: string }) => (db.uploads.push([bucket, path, options?.contentType]), { error: null }),
          remove: async (paths: string[]) => (db.removed.push(paths), { error: null }),
        }),
      },
    },
  };
});

const site = vi.hoisted(() => ({ videos: {} as Record<string, SignVideoRow> }));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: site.videos, content: {} }) }));
const links = vi.hoisted(() => ({ uploadVideoFor: vi.fn(), unlinkVideo: vi.fn(), deleteSignVideo: vi.fn() }));
vi.mock("@/lib/admin.functions", () => ({ deleteSignVideo: links.deleteSignVideo }));
vi.mock("@/lib/sign-links-client", () => ({
  uploadVideoFor: links.uploadVideoFor,
  unlinkVideo: links.unlinkVideo,
  validateSignVideo: (file: File) => (/\.(mp4|webm)$/.test(file.name) ? null : "يسمح برفع فيديو MP4 أو WEBM فقط."),
}));

import { LectureVideoField } from "@/components/admin/LectureVideoField";
import { LibraryManager, type LibraryItem } from "@/components/admin/LibraryManager";
import { documentType } from "@/lib/library-documents";
import { Route as SchedulesRoute } from "@/routes/schedules";
import { Route as LibraryRoute } from "@/routes/library";

const flush = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});

const video = (key: string, overrides: Partial<SignVideoRow> = {}): SignVideoRow => ({
  key, label: "فيديو", page: "lecture-videos", description: "", lesson: "", video_path: `lecture-videos/${key.length}.mp4`, file_name: "lecture.mp4", thumbnail_path: null, ...overrides,
});
const mp4 = (name = "lecture.mp4", size = 10) => new File([new Uint8Array(size)], name, { type: "video/mp4" });

beforeEach(() => {
  studentScope.value = { state: "admin", userId: "admin-id" };
  vi.clearAllMocks();
  db.tables = {};
  db.writes = [];
  db.uploads = [];
  db.removed = [];
  site.videos = {};
  links.uploadVideoFor.mockResolvedValue(undefined);
  links.unlinkVideo.mockResolvedValue({ ok: true });
  links.deleteSignVideo.mockResolvedValue({ ok: true });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

describe("«إضافة محاضرة جديدة»: the lecture's video", () => {
  it("shows the chosen video's name and a preview before saving", () => {
    const onFileChange = vi.fn();
    const { rerender } = render(<LectureVideoField current={null} file={null} onFileChange={onFileChange} inputKey={0} />);
    const file = mp4("محاضرة 1.mp4", 2 * 1024 * 1024);
    fireEvent.change(screen.getByLabelText(/فيديو المحاضرة \(اختياري\)/), { target: { files: [file] } });
    expect(onFileChange).toHaveBeenCalledWith(file);
    rerender(<LectureVideoField current={null} file={file} onFileChange={onFileChange} inputKey={0} />);
    expect(screen.getByTestId("lecture-video-name")).toHaveTextContent("الفيديو المختار: محاضرة 1.mp4 (2.0 ميجابايت)");
    expect(screen.getByLabelText("معاينة فيديو المحاضرة قبل الحفظ")).toHaveAttribute("src", "blob:preview");
    expect(screen.getByLabelText("معاينة فيديو المحاضرة قبل الحفظ")).toHaveAttribute("controls");
  });

  it("shows a lecture's saved video, which a new file replaces", () => {
    const current = video("lecture-video:1", { file_name: "old.mp4", video_path: "lecture-videos/old.mp4" });
    render(<LectureVideoField current={current} file={mp4("new.mp4")} onFileChange={vi.fn()} inputKey={0} />);
    expect(screen.getByText(/الفيديو المحفوظ لهذه المحاضرة/)).toHaveTextContent("old.mp4 — سيُستبدل بالفيديو المختار عند الحفظ.");
    fireEvent.click(screen.getByRole("button", { name: /مشاهدة الفيديو المحفوظ/ }));
    expect(document.querySelector('video[src="/api/public/media/sign-videos/lecture-videos/old.mp4"]')).not.toBeNull();
  });
});

describe("the timetable: «مشاهدة الفيديو» inside lectures with a video", () => {
  const Page = (SchedulesRoute as unknown as { options: { component: () => React.JSX.Element } }).options.component;
  const lecture = (id: string, subject: string) => ({ id, dept_slug: "educational-technology", year_index: 0, day_of_week: 0, start_time: "09:00:00", end_time: "10:00:00", subject_name: subject, lecture_type: "theoretical", instructor_name: "د. أحمد", room: "1", location: "المبنى" });

  it("shows the button only on lectures that have a video, and plays it in the site with controls", async () => {
    db.tables["schedule_lectures"] = [lecture("l1", "الوسائط المتعددة"), lecture("l2", "علم النفس")];
    site.videos = { "lecture-video:l1": video("lecture-video:l1", { video_path: "lecture-videos/l1.mp4" }) };
    studentScope.value = { state: "ready", userId: "student-id", department: "educational-technology", studyYear: "0" };
    const { container } = render(<Page />);
    await flush();
    await flush();
    const rows = Array.from(container.querySelectorAll<HTMLElement>("[data-lecture-row]"));
    expect(rows).toHaveLength(2);
    const withVideo = rows.find((row) => row.textContent?.includes("الوسائط المتعددة"))!;
    const without = rows.find((row) => row.textContent?.includes("علم النفس"))!;
    expect(within(without).queryByRole("button", { name: /مشاهدة الفيديو/ })).not.toBeInTheDocument();
    const button = within(withVideo).getByRole("button", { name: "مشاهدة الفيديو: الوسائط المتعددة" });
    expect(button).toHaveTextContent("مشاهدة الفيديو");
    // Inside the subject's cell, and left out of the printed / PDF table.
    const cells = within(withVideo).getAllByRole("cell");
    expect(cells[1]!.contains(button)).toBe(true);
    expect(button).toHaveAttribute("data-pdf-skip");
    expect(screen.queryByText("شرح جدول المحاضرات بلغة الإشارة")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^مشاهدة الفيديو:/ })).toHaveLength(1);
    expect(button.className).toContain("bg-primary");
    expect(screen.getByRole("rowheader", { name: "الأحد" })).toBeInTheDocument();
    for (const text of ["09:00", "10:00", "نظري", "د. أحمد", "المبنى", "مؤكدة"]) expect(withVideo).toHaveTextContent(text);

    fireEvent.click(button);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("فيديو المحاضرة");
    expect(dialog).toHaveTextContent("الوسائط المتعددة");
    const player = dialog.querySelector("video")!;
    expect(player.getAttribute("src")).toBe("/api/public/media/sign-videos/lecture-videos/l1.mp4");
    expect(player).toHaveAttribute("controls");
    expect(player).toHaveAttribute("autoplay");
    expect(within(dialog).getByRole("slider", { name: "مستوى الصوت" })).toBeInTheDocument();
  });
});

describe("«ملفات المكتبة التعليمية» in «المسؤول»", () => {
  const items: LibraryItem[] = [
    { id: "i1", title: "مدخل تكنولوجيا التعليم", dept: "تكنولوجيا التعليم", study_year: "الفرقة الأولى", item_type: "محاضرة", format: "PDF", file_path: "library/old.pdf", file_name: "old.pdf" },
  ];

  it("accepts PDF and Word up to 50 MB only", () => {
    expect(documentType(new File(["x"], "a.pdf"))).toMatchObject({ format: "PDF", mime: "application/pdf" });
    expect(documentType(new File(["x"], "a.DOCX"))).toMatchObject({ format: "Word" });
    expect(documentType(new File(["x"], "a.doc"))).toMatchObject({ format: "Word", mime: "application/msword" });
    expect(documentType(new File(["x"], "a.exe"))).toEqual({ error: "يسمح بملفات PDF أو Word فقط (pdf أو doc أو docx)." });
    const big = new File(["x"], "big.pdf");
    Object.defineProperty(big, "size", { value: 50 * 1024 * 1024 + 1 });
    expect(documentType(big)).toEqual({ error: "الحد الأقصى لحجم الملف 50 ميجابايت." });
  });

  it("saves a new subject (ID, department, year) with its file in one «حفظ»", async () => {
    const onRefresh = vi.fn(async () => {});
    render(<LibraryManager items={items} onRefresh={onRefresh} />);
    fireEvent.change(screen.getByLabelText("المادة"), { target: { value: "EDT101" } });
    fireEvent.change(screen.getByLabelText("القسم"), { target: { value: "التربية الفنية" } });
    fireEvent.change(screen.getByLabelText("الفرقة"), { target: { value: "الفرقة الثانية" } });
    const pdf = new File(["%PDF"], "notes.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText(/ملف المادة – PDF أو Word/), { target: { files: [pdf] } });
    expect(screen.getByText(/الملف المختار:/)).toHaveTextContent("notes.pdf");
    const save = screen.getByRole("button", { name: "حفظ" });
    await act(async () => {
      fireEvent.click(save);
      fireEvent.click(save); // a double press saves once
    });
    expect(db.writes.filter(([, op]) => op === "insert")).toEqual([["library_items", "insert", { title: "EDT101", dept: "التربية الفنية", study_year: "الفرقة الثانية", item_type: "محاضرة", format: "PDF" }]]);
    expect(db.uploads).toHaveLength(1);
    expect(db.uploads[0]![0]).toBe("documents");
    expect(db.uploads[0]![2]).toBe("application/pdf");
    expect(db.writes).toContainEqual(["library_items", "update", { file_path: db.uploads[0]![1], file_name: "notes.pdf", format: "PDF" }]);
    expect(db.writes).toContainEqual(["library_items", "eq:id", "new-item"]);
    expect(db.removed).toEqual([]); // nothing existing is removed
    expect(onRefresh).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("تم حفظ بيانات المادة «EDT101» ورفع الملف.");
  });

  it("filters «المواد المحفوظة» by department and year, with «كل الأقسام» and «كل الفرق»", () => {
    const many: LibraryItem[] = [
      { ...items[0]!, id: "a", title: "مادة أ", dept: "تكنولوجيا التعليم", study_year: "الفرقة الأولى" },
      { ...items[0]!, id: "b", title: "مادة ب", dept: "تكنولوجيا التعليم", study_year: "الفرقة الرابعة" },
      { ...items[0]!, id: "c", title: "مادة ج", dept: "التربية الفنية", study_year: "الفرقة الرابعة" },
    ];
    render(<LibraryManager items={many} onRefresh={vi.fn(async () => {})} />);
    const list = screen.getByRole("list", { name: "المواد المحفوظة" });
    const titles = () => within(list).queryAllByText(/^مادة /).map((e) => e.textContent);
    const dept = screen.getByLabelText("تصفية المواد حسب القسم");
    const year = screen.getByLabelText("تصفية المواد حسب الفرقة");
    expect(within(year).getAllByRole("option").map((o) => o.textContent)).toEqual(["كل الفرق", "الفرقة الأولى", "الفرقة الثانية", "الفرقة الثالثة", "الفرقة الرابعة"]);
    expect(within(dept).getAllByRole("option")[0]).toHaveTextContent("كل الأقسام");
    expect(titles()).toEqual(["مادة أ", "مادة ب", "مادة ج"]);
    fireEvent.change(year, { target: { value: "الفرقة الرابعة" } });
    expect(titles()).toEqual(["مادة ب", "مادة ج"]);
    fireEvent.change(dept, { target: { value: "تكنولوجيا التعليم" } });
    expect(titles()).toEqual(["مادة ب"]);
    fireEvent.change(year, { target: { value: "" } });
    expect(titles()).toEqual(["مادة أ", "مادة ب"]);
    fireEvent.change(dept, { target: { value: "" } });
    expect(titles()).toEqual(["مادة أ", "مادة ب", "مادة ج"]);
  });

  it("edits a saved subject and replaces its file, keeping other subjects as they are", async () => {
    render(<LibraryManager items={items} onRefresh={vi.fn(async () => {})} />);
    fireEvent.click(screen.getByRole("button", { name: "تعديل أو رفع ملف مدخل تكنولوجيا التعليم" }));
    expect(screen.getByLabelText("المادة")).toHaveValue("مدخل تكنولوجيا التعليم");
    expect(screen.getByText(/الملف الحالي:/)).toHaveTextContent("old.pdf");
    const word = new File(["doc"], "new.docx", { type: "" });
    fireEvent.change(screen.getByLabelText(/استبدال ملف المادة/), { target: { files: [word] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ" }));
    });
    expect(db.writes.some(([, op]) => op === "insert")).toBe(false);
    expect(db.writes).toContainEqual(["library_items", "eq:id", "i1"]);
    expect(db.uploads[0]![2]).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    expect(db.removed).toEqual([["library/old.pdf"]]); // only the replaced file, after the new one is saved
  });

  it("refuses a file that is not PDF or Word", async () => {
    render(<LibraryManager items={items} onRefresh={vi.fn(async () => {})} />);
    fireEvent.change(screen.getByLabelText("المادة"), { target: { value: "X1" } });
    fireEvent.change(screen.getByLabelText(/ملف المادة – PDF أو Word/), { target: { files: [new File(["x"], "virus.exe")] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("يسمح بملفات PDF أو Word فقط");
    expect(db.writes).toEqual([]);
  });

  it("asks for the subject's name (no «ID المادة»), with department and year", async () => {
    render(<LibraryManager items={items} onRefresh={vi.fn(async () => {})} />);
    expect(screen.queryByText(/ID المادة/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("المادة")).toHaveAttribute("placeholder", "اكتب اسم المادة");
    expect(screen.getByLabelText("القسم")).toBeInTheDocument();
    expect(screen.getByLabelText("الفرقة")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("اكتب اسم المادة.");
  });

  it("has no «فيديوهات لغة الإشارة للمكتبة» part", () => {
    render(<LibraryManager items={items} onRefresh={vi.fn(async () => {})} />);
    for (const text of [/فيديوهات لغة الإشارة للمكتبة/, /عنوان الفيديو/, /حفظ الفيديو/, /لم يُحفظ فيديو لغة إشارة/, /الفيديوهات المحفوظة للمكتبة/]) {
      expect(screen.queryByText(text)).not.toBeInTheDocument();
    }
    // The only video field is «فيديو المحاضرة» (MP4), not a sign-language part.
    expect(document.querySelectorAll('input[type="file"][accept*="video"]')).toHaveLength(1);
    expect(screen.getByLabelText(/فيديو المحاضرة \(اختياري\)/)).toHaveAttribute("accept", "video/mp4,video/webm,.mp4,.webm");
  });

  it("shows a red «حذف» next to «تعديل / رفع ملف» for every file, PDF or Word, and deletes only the chosen one", async () => {
    const all: LibraryItem[] = [...items, { id: "i2", title: "علم النفس", dept: "العلوم التربوية والنفسية", study_year: "الفرقة الثانية", item_type: "مرجع", format: "Word", file_path: "library/keep.docx", file_name: "keep.docx" }, { id: "i3", title: "تاريخ الفن", dept: "التربية الفنية", study_year: "الفرقة الأولى", item_type: "محاضرة", format: "PDF", file_path: null, file_name: null }];
    const onRefresh = vi.fn(async () => {});
    render(<LibraryManager items={all} onRefresh={onRefresh} />);
    for (const item of all) {
      const remove = screen.getByRole("button", { name: `حذف ملف ${item.title}` });
      expect(remove).toHaveTextContent("حذف");
      expect(remove.querySelector(".lucide-trash2, .lucide-trash-2")).not.toBeNull();
      expect(remove.className).toContain("bg-destructive");
      expect(remove.parentElement!.contains(screen.getByRole("button", { name: `تعديل أو رفع ملف ${item.title}` }))).toBe(true);
    }

    // Cancel: nothing is deleted.
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "حذف ملف علم النفس" }));
    expect(window.confirm).toHaveBeenCalledWith("هل أنت متأكد من حذف هذا الملف؟");
    expect(db.writes).toEqual([]);
    expect(db.removed).toEqual([]);

    // Confirm: that entry is deleted from the database (and its stored file), nothing else.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حذف ملف علم النفس" }));
    });
    expect(db.writes).toEqual([["library_items", "delete", null], ["library_items", "eq:id", "i2"]]);
    expect(db.removed).toEqual([["library/keep.docx"]]);
    expect(onRefresh).toHaveBeenCalled(); // the list is reloaded without it
    expect(screen.getByRole("status")).toHaveTextContent("تم حذف «علم النفس» من ملفات المكتبة.");
    expect(screen.getByRole("button", { name: "حذف ملف مدخل تكنولوجيا التعليم" })).toBeEnabled();
  });

  it("deletes an entry that has no uploaded file yet without touching the storage", async () => {
    render(<LibraryManager items={[{ ...items[0]!, file_path: null, file_name: null }]} onRefresh={vi.fn(async () => {})} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حذف ملف مدخل تكنولوجيا التعليم" }));
    });
    expect(db.writes).toEqual([["library_items", "delete", null], ["library_items", "eq:id", "i1"]]);
    expect(db.removed).toEqual([]);
  });
});

describe("the library page: no «شاهد الترجمة الإشارية» buttons", () => {
  const Page = (LibraryRoute as unknown as { options: { component: () => React.JSX.Element } }).options.component;

  it("shows no sign-language video button, even when one was saved, and keeps «عرض» and «تنزيل»", async () => {
    db.tables["library_items"] = [
      { id: "i1", title: "EDT101", dept: "تكنولوجيا التعليم", study_year: "الفرقة الأولى", item_type: "محاضرة", format: "PDF", file_path: "library/a.pdf", file_name: "a.pdf" },
      { id: "i2", title: "ART202", dept: "التربية الفنية", study_year: "الفرقة الثانية", item_type: "ملخص", format: "Word", file_path: "library/b.docx", file_name: "b.docx" },
    ];
    site.videos = { "library-video:i1": video("library-video:i1", { label: "شرح EDT101", video_path: "library-videos/i1.mp4" }) };
    const { container } = render(<Page />);
    await flush();
    await flush();
    for (const title of ["EDT101", "ART202"]) {
      const card = screen.getByRole("heading", { name: title }).closest("article")!;
      expect(within(card).getByText("عرض")).toBeInTheDocument();
      expect(within(card).getByText("تنزيل")).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: /مشاهدة الفيديو|شاهد الترجمة الإشارية|لغة الإشارة/ })).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText("ابحث عن محاضرة أو مادة...")).toBeInTheDocument();
    expect(container.querySelector("[data-no-sign-buttons]")).not.toBeNull();
  });
});

describe("«فيديو المحاضرة» of library subjects", () => {
  const items: LibraryItem[] = [
    { id: "i1", title: "مدخل تكنولوجيا التعليم", dept: "تكنولوجيا التعليم", study_year: "الفرقة الأولى", item_type: "محاضرة", format: "PDF", file_path: "library/old.pdf", file_name: "old.pdf" },
    { id: "i2", title: "ART202", dept: "التربية الفنية", study_year: "الفرقة الثانية", item_type: "محاضرة", format: "Word", file_path: "library/b.docx", file_name: "b.docx" },
  ];
  const saved = { i1: video("library-lecture-video:i1", { label: "مدخل تكنولوجيا التعليم", video_path: "library-lecture-videos/i1.mp4", file_name: "intro.mp4" }) };

  it("adds an optional MP4 field under the subject's file and saves the video with the subject", async () => {
    const onVideosRefresh = vi.fn(async () => {});
    render(<LibraryManager items={items} onRefresh={vi.fn(async () => {})} videos={{}} onVideosRefresh={onVideosRefresh} />);
    const fileInput = screen.getByLabelText(/ملف المادة – PDF أو Word/);
    const videoInput = screen.getByLabelText(/فيديو المحاضرة \(اختياري\) – MP4 حتى 50 ميجابايت/);
    expect(videoInput).toHaveAttribute("type", "file");
    expect(videoInput).toHaveAttribute("accept", "video/mp4,video/webm,.mp4,.webm");
    expect(fileInput.compareDocumentPosition(videoInput) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.change(screen.getByLabelText("المادة"), { target: { value: "EDT101" } });
    fireEvent.change(videoInput, { target: { files: [mp4("intro.mp4")] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ" }));
    });
    expect(links.uploadVideoFor).toHaveBeenCalledWith(
      "library-lecture-video:new-item",
      expect.objectContaining({ label: "EDT101", lesson: "تكنولوجيا التعليم – الفرقة الأولى", page: "library-lecture-videos", folder: "library-lecture-videos" }),
      expect.any(File),
    );
    expect(onVideosRefresh).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("وتم حفظ فيديو المحاضرة.");
  });

  it("refuses a video that is not MP4, and saves nothing", async () => {
    render(<LibraryManager items={items} onRefresh={vi.fn(async () => {})} />);
    fireEvent.change(screen.getByLabelText("المادة"), { target: { value: "EDT101" } });
    fireEvent.change(screen.getByLabelText(/فيديو المحاضرة \(اختياري\)/), { target: { files: [new File(["x"], "clip.mov", { type: "video/quicktime" })] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("يسمح برفع فيديو MP4 أو WEBM فقط.");
    expect(db.writes).toEqual([]);
    expect(links.uploadVideoFor).not.toHaveBeenCalled();
  });

  it("shows the saved video in the list with watch, download and delete, and replaces it from «تعديل»", async () => {
    render(<LibraryManager items={items} onRefresh={vi.fn(async () => {})} videos={saved} onVideosRefresh={vi.fn(async () => {})} />);
    const row = screen.getByTestId("library-video-i1");
    expect(row).toHaveTextContent("intro.mp4");
    expect(screen.queryByTestId("library-video-i2")).not.toBeInTheDocument();
    expect(within(row).getByRole("link", { name: /تحميل فيديو المحاضرة/ })).toHaveAttribute("href", "/api/public/media/sign-videos/library-lecture-videos/i1.mp4?download=intro.mp4");
    fireEvent.click(within(row).getByRole("button", { name: /مشاهدة فيديو المحاضرة/ }));
    expect(document.querySelector('video[src="/api/public/media/sign-videos/library-lecture-videos/i1.mp4"]')).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "تعديل أو رفع ملف مدخل تكنولوجيا التعليم" }));
    fireEvent.change(screen.getByLabelText(/استبدال فيديو المحاضرة/), { target: { files: [mp4("new.mp4")] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ" }));
    });
    expect(links.uploadVideoFor).toHaveBeenCalledWith("library-lecture-video:i1", expect.anything(), expect.any(File));
    expect(screen.getByRole("status")).toHaveTextContent("وتم استبدال فيديو المحاضرة.");
  });

  it("deletes only the video (after confirming), keeping the subject and its file", async () => {
    render(<LibraryManager items={items} onRefresh={vi.fn(async () => {})} videos={saved} onVideosRefresh={vi.fn(async () => {})} />);
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: /حذف فيديو المحاضرة لمادة مدخل/ }));
    expect(links.deleteSignVideo).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /حذف فيديو المحاضرة لمادة مدخل/ }));
    });
    expect(links.deleteSignVideo).toHaveBeenCalledWith({ data: { key: "library-lecture-video:i1" } });
    expect(db.writes).toEqual([]);
    expect(db.removed).toEqual([]);
  });

  it("keeps the video (in the video library) when its subject is deleted", async () => {
    render(<LibraryManager items={items} onRefresh={vi.fn(async () => {})} videos={saved} onVideosRefresh={vi.fn(async () => {})} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حذف ملف مدخل تكنولوجيا التعليم" }));
    });
    expect(links.unlinkVideo).toHaveBeenCalledWith("library-lecture-video:i1");
    expect(links.deleteSignVideo).not.toHaveBeenCalled();
  });

  it("library page: «مشاهدة فيديو المحاضرة» above «عرض» and «تنزيل», only on subjects with a video", async () => {
    const Page = (LibraryRoute as unknown as { options: { component: () => React.JSX.Element } }).options.component;
    db.tables["library_items"] = [
      { id: "i1", title: "EDT101", dept: "تكنولوجيا التعليم", study_year: "الفرقة الأولى", item_type: "محاضرة", format: "PDF", file_path: "library/a.pdf", file_name: "a.pdf" },
      { id: "i2", title: "ART202", dept: "التربية الفنية", study_year: "الفرقة الثانية", item_type: "ملخص", format: "Word", file_path: "library/b.docx", file_name: "b.docx" },
    ];
    site.videos = { "library-lecture-video:i1": saved.i1 };
    render(<Page />);
    await flush();
    await flush();
    const card = screen.getByRole("heading", { name: "EDT101" }).closest("article")!;
    const other = screen.getByRole("heading", { name: "ART202" }).closest("article")!;
    const watch = within(card).getByRole("button", { name: "مشاهدة فيديو المحاضرة: EDT101" });
    expect(watch).toHaveTextContent("مشاهدة فيديو المحاضرة");
    const view = within(card).getByRole("button", { name: /عرض ملف EDT101/ });
    expect(watch.compareDocumentPosition(view) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(card).getByText("تنزيل")).toBeInTheDocument();
    expect(within(other).queryByRole("button", { name: /مشاهدة فيديو المحاضرة/ })).not.toBeInTheDocument();
    expect(within(other).getByText("تنزيل")).toBeInTheDocument();
    fireEvent.click(watch);
    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelector("video")?.getAttribute("src")).toBe("/api/public/media/sign-videos/library-lecture-videos/i1.mp4");
    expect(within(dialog).getByRole("link", { name: /تحميل الفيديو/ })).toHaveAttribute("href", "/api/public/media/sign-videos/library-lecture-videos/i1.mp4?download=intro.mp4");
  });
});
