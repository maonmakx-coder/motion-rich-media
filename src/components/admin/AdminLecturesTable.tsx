import { TimeRange } from "@/components/site/TimeRange";
import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { departments, years } from "@/lib/site-data";
import { dayLabel, filterLectures, LECTURE_STATUSES, lectureTypeLabel, NO_FILTERS, shortTime, sortLectures, STUDY_DAYS, type LectureFilters, type LectureStatus } from "@/lib/schedule";

export type AdminLecture = {
  id: string;
  dept_slug: string;
  year_index: number;
  day_of_week: number;
  start_time: string;
  end_time: string;
  subject_name: string;
  lecture_type: "theoretical" | "practical";
  instructor_name: string;
  room: string;
  location: string;
  status?: LectureStatus;
};

type Props = {
  lectures: AdminLecture[];
  busy: boolean;
  hasVideo: (id: string) => boolean;
  onEdit: (lecture: AdminLecture) => void;
  onDelete: (id: string) => void;
  onRefresh: () => Promise<void>;
};

// The status column is newer than the generated database types.
const lectureDb = supabase as unknown as SupabaseClient;
const filterClass = "h-8 w-full rounded-md border border-input bg-background px-2 text-xs";
const cellButton = "w-full px-1.5 py-1 text-right hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50";

/**
 * Admin «المحاضرات المسجلة»: a compact table with filters (department, year, day, type), a small
 * status badge per lecture (مؤكدة / قيد التأكيد / إجازة, saved in the database) and «حذف».
 * Pressing a cell opens the lecture in the form above, as before.
 */
export function AdminLecturesTable({ lectures, busy, hasVideo, onEdit, onDelete, onRefresh }: Props) {
  const [filters, setFilters] = useState<LectureFilters>(NO_FILTERS);
  const [statusOverride, setStatusOverride] = useState<Record<string, LectureStatus>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const shown = useMemo(() => sortLectures(filterLectures(lectures, filters)), [lectures, filters]);
  const filtered = Object.values(filters).some(Boolean);
  const set = (key: keyof LectureFilters) => (event: React.ChangeEvent<HTMLSelectElement>) => setFilters((current) => ({ ...current, [key]: event.target.value }));

  async function setStatus(lecture: AdminLecture, status: LectureStatus) {
    const current = statusOverride[lecture.id] ?? lecture.status ?? "confirmed";
    if (current === status || savingId) return;
    setSavingId(lecture.id);
    setError("");
    setStatusOverride((all) => ({ ...all, [lecture.id]: status }));
    try {
      const { data, error: updateError } = await lectureDb.from("schedule_lectures").update({ status }).eq("id", lecture.id).select("id,status");
      if (updateError || !data?.length) throw updateError ?? new Error("not saved");
      await onRefresh();
    } catch (saveError) {
      console.error("Lecture status could not be saved", saveError);
      setStatusOverride((all) => ({ ...all, [lecture.id]: current }));
      setError(`تعذر حفظ حالة «${lecture.subject_name}». حاول مرة أخرى.`);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-2 sm:grid-cols-3 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
        <label className="space-y-0.5 text-[11px] font-semibold text-foreground">القسم
          <select aria-label="تصفية المحاضرات حسب القسم" value={filters.dept} onChange={set("dept")} className={filterClass}>
            <option value="">كل الأقسام</option>
            {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <label className="space-y-0.5 text-[11px] font-semibold text-foreground">الفرقة الدراسية
          <select aria-label="تصفية المحاضرات حسب الفرقة" value={filters.year} onChange={set("year")} className={filterClass}>
            <option value="">كل الفرق</option>
            {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
          </select>
        </label>
        <label className="space-y-0.5 text-[11px] font-semibold text-foreground">اليوم
          <select aria-label="تصفية المحاضرات حسب اليوم" value={filters.day} onChange={set("day")} className={filterClass}>
            <option value="">كل الأيام</option>
            {STUDY_DAYS.map((item) => <option key={item.value} value={String(item.value)}>{item.label}</option>)}
          </select>
        </label>
        <label className="space-y-0.5 text-[11px] font-semibold text-foreground">نوع المحاضرة
          <select aria-label="تصفية المحاضرات حسب النوع" value={filters.type} onChange={set("type")} className={filterClass}>
            <option value="">نظري وعملي</option>
            <option value="theoretical">نظري</option>
            <option value="practical">عملي</option>
          </select>
        </label>
        <button type="button" onClick={() => setFilters(NO_FILTERS)} disabled={!filtered} className="col-span-2 inline-flex h-8 items-center justify-center gap-1 self-end rounded-md border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 sm:col-span-1">
          <RotateCcw className="size-3.5" aria-hidden="true" /> إعادة تعيين الفلاتر
        </button>
      </div>
      <p className="text-xs font-semibold text-foreground" data-lectures-shown>
        المعروض: {shown.length.toLocaleString("ar-EG")} من {lectures.length.toLocaleString("ar-EG")} محاضرة
      </p>
      {error && <p role="alert" className="rounded-md bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">{error}</p>}

      {shown.length === 0 ? (
        <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">لا توجد محاضرات مطابقة للفلاتر.</p>
      ) : (
        <div className="max-h-[70vh] w-full min-w-0 overflow-auto rounded-xl border border-border">
          <table dir="rtl" className="w-full min-w-[760px] border-collapse text-right text-[11px] leading-tight">
            <thead className="sticky top-0 z-10">
              <tr className="bg-ink text-ink-foreground">
                <th scope="col" className="px-1.5 py-1.5 font-bold">اليوم</th>
                <th scope="col" className="px-1.5 py-1.5 text-center font-bold">الموعد</th>
                <th scope="col" className="px-1.5 py-1.5 font-bold">المادة / القسم / الفرقة</th>
                <th scope="col" className="px-1.5 py-1.5 font-bold">الدكتور</th>
                <th scope="col" className="px-1.5 py-1.5 font-bold">القاعة / المكان</th>
                <th scope="col" className="px-1.5 py-1.5 text-center font-bold">الحالة والحذف</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((item) => {
                const status = statusOverride[item.id] ?? item.status ?? "confirmed";
                const dept = departments.find((entry) => entry.slug === item.dept_slug)?.name ?? item.dept_slug;
                return (
                  <tr key={item.id} data-lecture-id={item.id} className="border-b border-border last:border-b-0 odd:bg-background even:bg-muted/20 hover:bg-muted/40">
                    <td className="p-0 align-middle">
                      <button type="button" disabled={busy} onClick={() => onEdit(item)} aria-label={`تعديل يوم محاضرة ${item.subject_name}`} className={`${cellButton} whitespace-nowrap font-semibold text-foreground`}>{dayLabel(item.day_of_week)}</button>
                    </td>
                    <td className="p-0 align-middle">
                      <button type="button" disabled={busy} onClick={() => onEdit(item)} aria-label={`تعديل موعد محاضرة ${item.subject_name}`} className={`${cellButton} whitespace-nowrap text-center tabular-nums text-foreground`}><TimeRange start={item.start_time} end={item.end_time} /></button>
                    </td>
                    <td className="p-0 align-middle">
                      <button type="button" disabled={busy} onClick={() => onEdit(item)} aria-label={`تعديل بيانات مادة ${item.subject_name}`} className={`${cellButton} text-foreground`}>
                        <span className="font-bold">{item.subject_name}</span>
                        <span className="ms-1 rounded bg-muted px-1 text-[10px] font-semibold text-muted-foreground">{lectureTypeLabel(item.lecture_type)}</span>
                        {hasVideo(item.id) && <span className="ms-1 rounded bg-primary/10 px-1 text-[10px] font-semibold text-primary">فيديو ▶</span>}
                        <span className="block text-[10px] text-muted-foreground">{dept} · {years[item.year_index] ?? item.year_index + 1}</span>
                      </button>
                    </td>
                    <td className="p-0 align-middle">
                      <button type="button" disabled={busy} onClick={() => onEdit(item)} aria-label={`تعديل اسم الدكتور لمحاضرة ${item.subject_name}`} className={`${cellButton} text-foreground`}>{item.instructor_name || "—"}</button>
                    </td>
                    <td className="p-0 align-middle">
                      <button type="button" disabled={busy} onClick={() => onEdit(item)} aria-label={`تعديل القاعة والمكان لمحاضرة ${item.subject_name}`} className={`${cellButton} text-foreground`}>
                        {item.room || "—"}<span className="text-muted-foreground"> · {item.location || "—"}</span>
                      </button>
                    </td>
                    <td className="px-1 py-1 align-middle">
                      <div className="flex items-center justify-center gap-1 whitespace-nowrap">
                        <div role="group" aria-label={`حالة محاضرة ${item.subject_name}`} className="flex items-center gap-0.5">
                          {LECTURE_STATUSES.map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              aria-pressed={status === option.value}
                              disabled={savingId !== null}
                              onClick={() => void setStatus(item, option.value)}
                              className={`rounded-full border px-1.5 py-px text-[10px] font-bold leading-4 transition disabled:cursor-wait ${status === option.value ? option.active : `bg-background ${option.idle}`}`}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                        <button type="button" disabled={busy} onClick={() => onDelete(item.id)} aria-label={`حذف محاضرة ${item.subject_name}`} title="حذف المحاضرة" className="rounded border border-destructive/50 px-1.5 py-px text-[10px] font-semibold leading-4 text-destructive hover:bg-destructive/5 disabled:opacity-50">حذف</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="sr-only" aria-live="polite">{savingId ? "جارٍ حفظ الحالة" : ""}</p>
    </div>
  );
}
