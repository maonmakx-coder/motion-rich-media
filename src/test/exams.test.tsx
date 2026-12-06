import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

const db = vi.hoisted(() => ({
  tables: {} as Record<string, unknown[]>,
  calls: [] as Array<[string, string, unknown]>,
}));

vi.mock("@/integrations/supabase/client", () => {
  const builder = (table: string) => {
    const query: Record<string, unknown> = {};
    Object.assign(query, {
      select: () => query,
      order: () => query,
      eq: (column: string, value: unknown) => (db.calls.push([table, `eq:${column}`, value]), query),
      insert: (row: unknown) => (db.calls.push([table, "insert", row]), query),
      update: (row: unknown) => (db.calls.push([table, "update", row]), query),
      delete: () => (db.calls.push([table, "delete", null]), query),
      single: async () => ({ data: { id: "new-exam" }, error: null }),
      then: (resolve: (value: unknown) => void) => resolve({ data: db.tables[table] ?? [], error: null }),
    });
    return query;
  };
  const channel = { on: () => channel, subscribe: () => channel };
  return { supabase: { from: builder, channel: () => channel, removeChannel: async () => undefined } };
});
const links = vi.hoisted(() => ({ uploadVideoFor: vi.fn(async () => undefined), unlinkVideo: vi.fn(async () => undefined), validateSignVideo: vi.fn(() => null) }));
vi.mock("@/lib/sign-links-client", () => links);
const pdf = vi.hoisted(() => ({ printElement: vi.fn(), downloadElementAsPdf: vi.fn(async () => undefined), OFFSCREEN_SHEET_STYLE: { position: "absolute", top: 0, left: "-10000px", width: "1000px", pointerEvents: "none" } }));
vi.mock("@/lib/export-pdf", () => pdf);

import { ExamsManager } from "@/components/admin/ExamsManager";
import { ExamTimetable } from "@/components/site/ExamTimetable";
import { TimeRange } from "@/components/site/TimeRange";
import { examDayName, formatExamDate } from "@/lib/exams";
import { describeVideo } from "@/lib/video-library";
import { SIGN_UPLOAD_MAX_BYTES, isStorageSizeError, signUploadSizeProblem } from "@/lib/sign-upload-limit";
import type { SignVideoRow } from "@/lib/site.functions";

const flush = async () => {
  for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
};
const exam = (id: string, subject: string, date: string, extra: Record<string, unknown> = {}) => ({
  id, dept_slug: "educational-technology", year_index: 0, exam_type: "theoretical", subject_name: subject, exam_date: date,
  start_time: "09:00:00", end_time: "11:00:00", committee: "مبنى الكلية", room: "قاعة 3", seat_from: "1001", seat_to: "1120", seat_count: 120, ...extra,
});
const video = (key: string): SignVideoRow => ({ key, label: "فيديو", description: "", lesson: "", page: "exam-videos", video_path: `exam-videos/${key}.mp4`, file_name: "e.mp4", thumbnail_path: null } as unknown as SignVideoRow);

beforeEach(() => {
  vi.clearAllMocks();
  db.tables = {};
  db.calls = [];
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("time: start on the right, end on the left (RTL), each time written left to right", () => {
  it("keeps 09:00 first in the right-to-left pair and never reverses the digits", () => {
    const { container } = render(<div dir="rtl"><TimeRange start="09:00:00" end="10:00:00" /></div>);
    const box = container.querySelector("[data-time-range]")!;
    expect(box).toHaveAttribute("dir", "rtl");
    expect(Array.from(box.children).map((part) => part.textContent)).toEqual(["09:00", "–", "10:00"]);
    expect(box.querySelector("[data-time-start]")).toHaveAttribute("dir", "ltr");
    expect(box.querySelector("[data-time-end]")).toHaveAttribute("dir", "ltr");
  });
});

describe("exam helpers", () => {
  it("reads the day from the date and formats the date and seats", () => {
    expect(examDayName("2027-01-09")).toBe("السبت");
    expect(examDayName("2027-01-10")).toBe("الأحد");
    expect(formatExamDate("2027-01-10")).toBe("10/01/2027");
  });

  it("lists exam videos in «فيديوهات الامتحانات» of the video library", () => {
    expect(describeVideo(video("exam-video:e1")).section).toBe("exams");
  });
});

describe("«إدارة جداول الامتحانات» (admin)", () => {
  it("has its own «إضافة امتحان جديد» form, separate from the lectures, and saves an exam", async () => {
    render(<ExamsManager />);
    await flush();
    expect(screen.getByRole("heading", { name: "إدارة جداول الامتحانات" })).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "إضافة امتحان جديد" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "إضافة امتحان جديد" }));
    const form = screen.getByRole("form", { name: "إضافة امتحان جديد" });
    const type = within(form).getByRole("combobox", { name: "نوع الامتحان" });
    expect(Array.from((type as HTMLSelectElement).options).map((option) => option.text)).toEqual(["امتحان نظري", "امتحان تطبيقي"]);
    fireEvent.change(type, { target: { value: "applied" } });
    fireEvent.change(within(form).getByRole("combobox", { name: "القسم" }), { target: { value: "art-education" } });
    fireEvent.change(within(form).getByRole("combobox", { name: "الفرقة الدراسية" }), { target: { value: "2" } });
    fireEvent.change(within(form).getByLabelText("المادة"), { target: { value: "الرسم" } });
    fireEvent.change(within(form).getByLabelText("تاريخ الامتحان"), { target: { value: "2027-01-09" } });
    expect(form.querySelector("[data-exam-day]")).toHaveTextContent("السبت");
    fireEvent.change(within(form).getByLabelText("من الساعة"), { target: { value: "10:00" } });
    fireEvent.change(within(form).getByLabelText("إلى الساعة"), { target: { value: "12:00" } });
    fireEvent.change(within(form).getByLabelText("مقر اللجنة"), { target: { value: "المبنى الجديد" } });
    fireEvent.change(within(form).getByLabelText("القاعة"), { target: { value: "مدرج 2" } });
    fireEvent.change(within(form).getByLabelText("أرقام الجلوس من"), { target: { value: "2001" } });
    fireEvent.change(within(form).getByLabelText("أرقام الجلوس إلى"), { target: { value: "2080" } });
    fireEvent.change(within(form).getByLabelText("العدد"), { target: { value: "80" } });
    expect(within(form).getByText(/فيديو الامتحان \(اختياري\) – MP4/)).toBeInTheDocument();
    const file = new File(["x"], "exam.mp4", { type: "video/mp4" });
    fireEvent.change(form.querySelector('input[type="file"]')!, { target: { files: [file] } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ الامتحان" }));
    await flush();
    expect(db.calls).toContainEqual(["schedule_exams", "insert", {
      dept_slug: "art-education", year_index: 2, exam_type: "applied", subject_name: "الرسم", exam_date: "2027-01-09",
      start_time: "10:00", end_time: "12:00", committee: "المبنى الجديد", room: "مدرج 2", seat_from: "2001", seat_to: "2080", seat_count: 80,
    }]);
    expect(db.calls.some((call) => call[0] === "schedule_lectures")).toBe(false);
    expect(links.uploadVideoFor).toHaveBeenCalledWith("exam-video:new-exam", expect.objectContaining({ page: "exam-videos", folder: "exam-videos" }), file);
    expect(screen.getByRole("status")).toHaveTextContent("تمت إضافة امتحان «الرسم» إلى جدول الامتحانات وتم حفظ فيديو الامتحان.");
  });

  it("refuses an end time before the start time", async () => {
    render(<ExamsManager />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "إضافة امتحان جديد" }));
    const form = screen.getByRole("form", { name: "إضافة امتحان جديد" });
    fireEvent.change(within(form).getByLabelText("المادة"), { target: { value: "مادة" } });
    fireEvent.change(within(form).getByLabelText("تاريخ الامتحان"), { target: { value: "2027-01-09" } });
    fireEvent.change(within(form).getByLabelText("من الساعة"), { target: { value: "12:00" } });
    fireEvent.change(within(form).getByLabelText("إلى الساعة"), { target: { value: "10:00" } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ الامتحان" }));
    await flush();
    expect(screen.getByRole("alert")).toHaveTextContent("وقت نهاية الامتحان يجب أن يكون بعد وقت البداية.");
    expect(db.calls.some((call) => call[1] === "insert")).toBe(false);
  });

  it("edits and deletes only the chosen exam; its video moves to the video library", async () => {
    db.tables["schedule_exams"] = [exam("e1", "الوسائط", "2027-01-09"), exam("e2", "البرمجة", "2027-01-10")];
    render(<ExamsManager videos={{ e1: video("exam-video:e1") }} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "تعديل امتحان الوسائط" }));
    const form = screen.getByRole("form", { name: "تعديل امتحان" });
    expect(within(form).getByLabelText("المادة")).toHaveValue("الوسائط");
    fireEvent.change(within(form).getByLabelText("القاعة"), { target: { value: "قاعة 9" } });
    fireEvent.click(within(form).getByRole("button", { name: "حفظ التعديل" }));
    await flush();
    expect(db.calls).toContainEqual(["schedule_exams", "update", expect.objectContaining({ subject_name: "الوسائط", room: "قاعة 9" })]);
    expect(db.calls).toContainEqual(["schedule_exams", "eq:id", "e1"]);

    db.calls = [];
    fireEvent.click(screen.getByRole("button", { name: "حذف امتحان الوسائط" }));
    await flush();
    expect(db.calls).toEqual(expect.arrayContaining([["schedule_exams", "delete", null], ["schedule_exams", "eq:id", "e1"]]));
    expect(links.unlinkVideo).toHaveBeenCalledWith("exam-video:e1");
  });
});

describe("«جدول الامتحانات» (students)", () => {
  it("shows only the student's department and year in a formal table, with print, PDF and video only when saved", async () => {
    db.tables["schedule_exams"] = [exam("e2", "البرمجة", "2027-01-10"), exam("e1", "الوسائط", "2027-01-09", { exam_type: "applied" })];
    const { container } = render(<ExamTimetable dept="educational-technology" year="0" studentOnly videos={{ e1: video("exam-video:e1") }} />);
    await flush();
    expect(db.calls).toContainEqual(["schedule_exams", "eq:dept_slug", "educational-technology"]);
    expect(db.calls).toContainEqual(["schedule_exams", "eq:year_index", 0]);
    const sheet = container.querySelector("[data-exam-sheet]")!;
    expect(sheet).toHaveTextContent("جامعة الإسكندرية");
    expect(sheet).toHaveTextContent("قسم تكنولوجيا التعليم – الفرقة الأولى");
    expect(within(sheet as HTMLElement).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["اليوم", "التاريخ", "المادة", "نوع الامتحان", "الوقت", "مقر اللجنة", "القاعة", "أرقام الجلوس", "العدد"]);
    const rows = Array.from(container.querySelectorAll("[data-exam-row]"));
    expect(rows.map((row) => row.querySelectorAll("td")[0]!.textContent)).toEqual(["السبت", "الأحد"]);
    expect(rows[0]).toHaveTextContent("امتحان تطبيقي");
    expect(Array.from(rows[0]!.querySelector("[data-time-range]")!.children).map((part) => part.textContent)).toEqual(["09:00", "–", "11:00"]);
    expect(Array.from(rows[0]!.querySelector("[data-ltr-range]")!.children).map((part) => part.textContent)).toEqual(["1001", "–", "1120"]);
    expect(within(rows[0] as HTMLElement).getByRole("button", { name: "مشاهدة الفيديو: الوسائط" })).toHaveAttribute("data-pdf-skip");
    expect(within(rows[1] as HTMLElement).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("عدد الامتحانات: 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "طباعة جدول الامتحانات" }));
    expect(pdf.printElement).toHaveBeenCalledWith(sheet, "جدول الامتحانات - قسم تكنولوجيا التعليم – الفرقة الأولى");
    fireEvent.click(screen.getByRole("button", { name: "تحميل جدول الامتحانات PDF" }));
    await flush();
    expect(pdf.downloadElementAsPdf).toHaveBeenCalledWith(sheet, "جدول الامتحانات - قسم تكنولوجيا التعليم – الفرقة الأولى");
  });
});

describe("«إضافة فيديو لغة الإشارة»: up to 200MB", () => {
  const sized = (bytes: number) => ({ size: bytes, name: "v.mp4", type: "video/mp4" }) as File;
  it("accepts up to 200 MB and explains clearly when a video is larger", () => {
    expect(signUploadSizeProblem(sized(150 * 1024 * 1024))).toBeNull();
    expect(signUploadSizeProblem(sized(SIGN_UPLOAD_MAX_BYTES))).toBeNull();
    expect(signUploadSizeProblem(sized(SIGN_UPLOAD_MAX_BYTES + 1))).toMatch(/أكبر من الحد المسموح \(200 ميجابايت\)/);
    expect(signUploadSizeProblem(sized(0))).toBe("ملف الفيديو فارغ.");
  });

  it("recognises the storage refusing a file for its size", () => {
    expect(isStorageSizeError({ statusCode: "413", message: "Payload too large" })).toBe(true);
    expect(isStorageSizeError({ message: "The object exceeded the maximum allowed size" })).toBe(true);
    expect(isStorageSizeError({ statusCode: "403", message: "new row violates row-level security policy" })).toBe(false);
  });
});

describe("the sign video form text", () => {
  it("says «ملف الفيديو (MP4 – حتى 200MB)» in the admin page", async () => {
    const source = await import("node:fs").then((fs) => fs.readFileSync("src/routes/admin.tsx", "utf8"));
    expect(source).toContain("ملف الفيديو (MP4 – حتى 200MB)");
    expect(source).not.toContain("ملف الفيديو (MP4 – حتى 50MB)");
  });
});

