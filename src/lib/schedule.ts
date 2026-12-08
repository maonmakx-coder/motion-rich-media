// Shared rules of the interactive timetable: study days (no Friday), lecture status and filters.

/** Study days in order, Saturday first. `value` is the stored day_of_week (0 = Sunday … 6 = Saturday). */
export const STUDY_DAYS = [
  { value: 6, label: "السبت" },
  { value: 0, label: "الأحد" },
  { value: 1, label: "الاثنين" },
  { value: 2, label: "الثلاثاء" },
  { value: 3, label: "الأربعاء" },
  { value: 4, label: "الخميس" },
] as const;

/** Saturday: the first choice in the day lists. */
export const DEFAULT_DAY = String(STUDY_DAYS[0].value);

const ALL_DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export function dayLabel(day: number) {
  return ALL_DAY_NAMES[day] ?? "—";
}

/** Position of a day in the study week (Saturday = 0). */
export function dayOrder(day: number) {
  const index = STUDY_DAYS.findIndex((item) => item.value === day);
  return index < 0 ? STUDY_DAYS.length : index;
}

export type LectureStatus = "confirmed" | "soon" | "off";

export const LECTURE_STATUSES: { value: LectureStatus; label: string; active: string; idle: string; dot: string }[] = [
  { value: "confirmed", label: "مؤكدة", active: "border-success bg-success text-white", idle: "border-success/40 text-success hover:bg-success/10", dot: "bg-success" },
  { value: "soon", label: "قيد التأكيد", active: "border-gold bg-gold text-gold-foreground", idle: "border-gold/70 text-foreground hover:bg-gold/15", dot: "bg-gold" },
  { value: "off", label: "إجازة", active: "border-destructive bg-destructive text-white", idle: "border-destructive/40 text-destructive hover:bg-destructive/10", dot: "bg-destructive" },
];

export function lectureStatus(value: string | null | undefined) {
  return LECTURE_STATUSES.find((item) => item.value === value) ?? LECTURE_STATUSES[0]!;
}

export type LectureLike = {
  dept_slug: string;
  year_index: number;
  day_of_week: number;
  start_time: string;
  lecture_type: string;
};

export type LectureFilters = { dept: string; year: string; day: string; type: string };
export const NO_FILTERS: LectureFilters = { dept: "", year: "", day: "", type: "" };

/** Lectures matching every chosen filter (an empty filter keeps all). */
export function filterLectures<T extends LectureLike>(lectures: T[], filters: LectureFilters) {
  return lectures.filter((item) =>
    (!filters.dept || item.dept_slug === filters.dept)
    && (!filters.year || String(item.year_index) === filters.year)
    && (!filters.day || String(item.day_of_week) === filters.day)
    && (!filters.type || item.lecture_type === filters.type));
}

/** Saturday first, then by start time. */
export function sortLectures<T extends LectureLike>(lectures: T[]) {
  return [...lectures].sort((a, b) => dayOrder(a.day_of_week) - dayOrder(b.day_of_week) || a.start_time.localeCompare(b.start_time));
}

export const lectureTypeLabel = (type: string) => (type === "practical" ? "عملي" : "نظري");
export const shortTime = (time: string) => time.slice(0, 5);
