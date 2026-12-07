// «جداول الامتحانات»: kept apart from the lectures (own table, own form, own student view).
import { dayLabel } from "@/lib/schedule";

export type ExamType = "theoretical" | "applied";

export const EXAM_TYPES: { value: ExamType; label: string }[] = [
  { value: "theoretical", label: "امتحان نظري" },
  { value: "applied", label: "امتحان تطبيقي" },
];

export const examTypeLabel = (type: string) => (type === "applied" ? "امتحان تطبيقي" : "امتحان نظري");
/** «امتحان تطبيقي» is shown in red; «امتحان نظري» keeps the table's normal colour. */
export const examTypeColor = (type: string) => (type === "applied" ? "text-red-600 dark:text-red-400" : "");

export type Exam = {
  id: string;
  dept_slug: string;
  year_index: number;
  exam_type: ExamType;
  subject_name: string;
  /** YYYY-MM-DD */
  exam_date: string;
  start_time: string;
  end_time: string;
  /** مقر اللجنة */
  committee: string;
  room: string;
  seat_from: string;
  seat_to: string;
  seat_count: number | null;
};

export const EXAM_COLUMNS = "id,dept_slug,year_index,exam_type,subject_name,exam_date,start_time,end_time,committee,room,seat_from,seat_to,seat_count";

/** Day name of a YYYY-MM-DD date («السبت»...), read as a calendar date (no time-zone shift). */
export function examDayName(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return "";
  return dayLabel(new Date(Date.UTC(year, month - 1, day)).getUTCDay());
}

/** 2027-01-10 → 10/01/2027 */
export function formatExamDate(date: string) {
  const [year, month, day] = date.split("-");
  return year && month && day ? `${day}/${month}/${year}` : date;
}

export function sortExams<T extends Pick<Exam, "exam_date" | "start_time" | "subject_name">>(exams: T[]) {
  return [...exams].sort((a, b) => a.exam_date.localeCompare(b.exam_date) || a.start_time.localeCompare(b.start_time) || a.subject_name.localeCompare(b.subject_name, "ar"));
}
