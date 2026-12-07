import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ClipboardList, FileDown, MapPin, Play, Printer, Users } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { years } from "@/lib/site-data";
import { EXAM_COLUMNS, examDayName, examTypeColor, examTypeLabel, formatExamDate, sortExams, type Exam } from "@/lib/exams";
import { examVideoKey } from "@/lib/content-videos";
import { departmentName } from "@/hooks/use-student-scope";
import { OFFSCREEN_SHEET_STYLE, downloadElementAsPdf, printElement } from "@/lib/export-pdf";
import { useIsMobile } from "@/hooks/use-mobile";
import { LtrRange, TimeRange } from "@/components/site/TimeRange";
import { SignVideoViewer } from "@/components/site/SignVideoViewer";
import type { SignVideoRow } from "@/lib/site.functions";

// schedule_exams is newer than the generated database types.
const examDb = supabase as unknown as SupabaseClient;

type Props = {
  /** Department slug and year ("0"–"3") to show; empty = all (administrator only). */
  dept: string;
  year: string;
  /** A student: the query asks for their department and year only (the database allows no more). */
  studentOnly: boolean;
  /** «فيديو الامتحان» of each exam, by exam id. */
  videos: Record<string, SignVideoRow>;
  onChanged?: () => void;
};

/**
 * «جدول الامتحانات» for the student's department and year: a formal table like the printed
 * exam timetable, with print and PDF download; «مشاهدة الفيديو» only on exams with a video.
 */
export function ExamTimetable({ dept, year, studentOnly, videos, onChanged }: Props) {
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [watching, setWatching] = useState<Exam | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  // Phones: one card per exam that fits the screen; the formal sheet (print / PDF) stays out of sight.
  const isMobile = useIsMobile();

  const refresh = useCallback(async () => {
    let query = examDb.from("schedule_exams").select(EXAM_COLUMNS);
    if (studentOnly) query = query.eq("dept_slug", dept).eq("year_index", Number(year));
    const { data, error: queryError } = await query.order("exam_date", { ascending: true }).order("start_time", { ascending: true });
    if (queryError) throw queryError;
    setExams((data ?? []) as Exam[]);
  }, [dept, year, studentOnly]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    refresh()
      .catch((loadError) => {
        console.error("Exams load failed", loadError);
        if (live) setError("تعذر تحميل جدول الامتحانات. حدّث الصفحة أو حاول مرة أخرى.");
      })
      .finally(() => live && setLoading(false));
    const channel = supabase
      .channel("student-schedule-exams")
      .on("postgres_changes", { event: "*", schema: "public", table: "schedule_exams" }, () => {
        onChanged?.();
        void refresh().catch((refreshError) => console.error("Exams realtime refresh failed", refreshError));
      })
      .subscribe();
    return () => {
      live = false;
      void supabase.removeChannel(channel);
    };
  }, [refresh, onChanged]);

  const visible = useMemo(
    () => sortExams(exams.filter((exam) => (!dept || exam.dept_slug === dept) && (!year || String(exam.year_index) === year))),
    [exams, dept, year],
  );
  const scopeTitle = [dept ? `قسم ${departmentName(dept)}` : "كل الأقسام", year ? years[Number(year)] ?? "" : "كل الفرق"].join(" – ");
  const showScopeInRows = !dept || !year;

  async function downloadPdf() {
    if (!sheetRef.current) return;
    setExporting(true);
    try {
      await downloadElementAsPdf(sheetRef.current, `جدول الامتحانات - ${scopeTitle}`);
    } catch (pdfError) {
      console.error("Exam timetable PDF failed", pdfError);
      setError("تعذر تحميل ملف PDF. استخدم زر الطباعة واختر «حفظ بتنسيق PDF».");
    } finally {
      setExporting(false);
    }
  }

  const cell = "border border-slate-500 px-2 py-1.5";
  return (
    <section className="mt-10" aria-labelledby="exam-timetable-title" data-exam-timetable="">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="exam-timetable-title" className="flex items-center gap-2 text-xl font-bold text-primary"><ClipboardList className="size-5" aria-hidden="true" /> جدول الامتحانات</h2>
        <span className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary" data-exam-count="">عدد الامتحانات: {visible.length}</span>
        <div className="mr-auto flex gap-2">
          <button type="button" onClick={() => (sheetRef.current ? printElement(sheetRef.current, `جدول الامتحانات - ${scopeTitle}`) : window.print())} disabled={loading || Boolean(error)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-primary/30 bg-white px-3 text-xs font-bold text-primary hover:bg-primary/5 disabled:opacity-50">
            <Printer className="size-4" aria-hidden="true" /> طباعة جدول الامتحانات
          </button>
          <button type="button" onClick={() => void downloadPdf()} disabled={loading || exporting || Boolean(error)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50">
            <FileDown className="size-4" aria-hidden="true" /> {exporting ? "جارٍ التحميل..." : "تحميل جدول الامتحانات PDF"}
          </button>
        </div>
      </div>

      <div className="relative mt-3 overflow-hidden rounded-2xl border border-primary/20 bg-white shadow-soft">
        {loading ? (
          <p className="p-8 text-center text-sm text-muted-foreground">جارٍ تحميل جدول الامتحانات...</p>
        ) : error ? (
          <p className="p-8 text-center text-sm text-destructive" role="alert">{error}</p>
        ) : (
          <>
          {isMobile && (
            <div className="text-slate-900" data-mobile-exams="">
              <div className="border-b-2 border-slate-800 bg-[#FFF1D6] px-3 py-2.5 text-center text-[#18365D]" data-exam-title="">
                <p className="text-sm font-bold">جدول الامتحانات</p>
                <p className="mt-0.5 text-[11px] font-semibold">{scopeTitle}</p>
              </div>
              {visible.length === 0 ? (
                <p className="p-6 text-center text-sm font-bold">لم يُنشر جدول الامتحانات بعد.</p>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {visible.map((exam) => (
                    <li key={exam.id} className="px-3 py-2.5" data-exam-card="">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-primary"><CalendarDays className="size-3.5" aria-hidden="true" />{examDayName(exam.exam_date)} <bdi dir="ltr" className="tabular-nums">{formatExamDate(exam.exam_date)}</bdi></span>
                        <span className="rounded-md bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground tabular-nums"><TimeRange start={exam.start_time} end={exam.end_time} /></span>
                      </div>
                      <p className="mt-1.5 text-sm font-bold leading-snug">{exam.subject_name}</p>
                      {showScopeInRows && <p className="text-[10px] text-slate-500">{departmentName(exam.dept_slug)} · {years[exam.year_index] ?? ""}</p>}
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                        <span className={`rounded bg-slate-100 px-1.5 py-px font-semibold ${examTypeColor(exam.exam_type) || "text-slate-800"}`} data-exam-type={exam.exam_type}>{examTypeLabel(exam.exam_type)}</span>
                        {(exam.committee || exam.room) && <span className="inline-flex items-center gap-1"><MapPin className="size-3" aria-hidden="true" />{[exam.committee, exam.room].filter(Boolean).join(" – ")}</span>}
                        {(exam.seat_from || exam.seat_to) && <span className="inline-flex items-center gap-1">أرقام الجلوس: <LtrRange from={exam.seat_from} to={exam.seat_to} /></span>}
                        {exam.seat_count !== null && <span className="inline-flex items-center gap-1"><Users className="size-3" aria-hidden="true" />العدد: {exam.seat_count}</span>}
                      </div>
                      {videos[exam.id] && (
                        <button type="button" onClick={() => setWatching(exam)} aria-label={`مشاهدة الفيديو: ${exam.subject_name}`} className="mt-2 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[11px] font-bold text-primary-foreground hover:brightness-110">
                          <Play className="size-3 fill-current" aria-hidden="true" /> مشاهدة الفيديو
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="overflow-x-auto" style={isMobile ? OFFSCREEN_SHEET_STYLE : undefined} aria-hidden={isMobile || undefined} inert={isMobile || undefined}>
            <div ref={sheetRef} className="min-w-[760px] bg-white p-4 text-slate-900 sm:p-6" data-exam-sheet="">
              <header className="grid grid-cols-3 items-start rounded-t-md border-b-2 border-slate-800 bg-[#FFF1D6] px-3 py-3 text-[12px] font-bold text-[#18365D]" data-exam-title="">
                <div className="space-y-0.5">
                  <p>جامعة الإسكندرية</p>
                  <p>كلية التربية النوعية</p>
                  <p className="font-semibold">شئون التعليم والطلاب</p>
                </div>
                <div className="text-center">
                  <p className="text-base sm:text-lg">جدول الامتحانات</p>
                  <p className="mt-0.5">{scopeTitle}</p>
                </div>
                <div />
              </header>
              {visible.length === 0 ? (
                <p className="p-8 text-center font-bold">لم يُنشر جدول الامتحانات بعد.</p>
              ) : (
                <table className="mt-4 w-full border-collapse text-center text-[12px] leading-snug">
                  <thead>
                    <tr className="bg-slate-100">
                      {["اليوم", "التاريخ", "المادة", "نوع الامتحان", "الوقت", "مقر اللجنة", "القاعة", "أرقام الجلوس", "العدد"].map((title) => (
                        <th key={title} scope="col" className={`${cell} font-bold`}>{title}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((exam) => (
                      <tr key={exam.id} data-exam-row="">
                        <td className={`${cell} font-bold`}>{examDayName(exam.exam_date)}</td>
                        <td className={`${cell} whitespace-nowrap tabular-nums`}><bdi dir="ltr">{formatExamDate(exam.exam_date)}</bdi></td>
                        <td className={`${cell} text-right`}>
                          <span className="font-bold">{exam.subject_name}</span>
                          {showScopeInRows && <span className="block text-[10px] text-slate-500">{departmentName(exam.dept_slug)} · {years[exam.year_index] ?? ""}</span>}
                          {videos[exam.id] && (
                            <button type="button" data-pdf-skip="" onClick={() => setWatching(exam)} aria-label={`مشاهدة الفيديو: ${exam.subject_name}`} className="mt-1 flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground hover:brightness-110">
                              <Play className="size-3 fill-current" aria-hidden="true" /> مشاهدة الفيديو
                            </button>
                          )}
                        </td>
                        <td className={`${cell} whitespace-nowrap`}><span className={examTypeColor(exam.exam_type)} data-exam-type={exam.exam_type}>{examTypeLabel(exam.exam_type)}</span></td>
                        <td className={`${cell} whitespace-nowrap font-semibold tabular-nums`}><TimeRange start={exam.start_time} end={exam.end_time} /></td>
                        <td className={cell}>{exam.committee || "—"}</td>
                        <td className={cell}>{exam.room || "—"}</td>
                        <td className={`${cell} whitespace-nowrap tabular-nums`}><LtrRange from={exam.seat_from} to={exam.seat_to} /></td>
                        <td className={`${cell} tabular-nums`}>{exam.seat_count ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <footer className="mt-8 grid grid-cols-3 gap-4 text-center text-[12px] font-bold">
                <p>شئون الطلاب</p>
                <p>وكيل الكلية لشئون التعليم والطلاب</p>
                <p>عميد الكلية</p>
              </footer>
            </div>
          </div>
          </>
        )}
      </div>
      {watching && videos[watching.id] && (
        <SignVideoViewer
          eyebrow="فيديو الامتحان"
          heading={watching.subject_name}
          videos={[{
            key: examVideoKey(watching.id),
            title: `${examTypeLabel(watching.exam_type)} – ${examDayName(watching.exam_date)} ${formatExamDate(watching.exam_date)}`,
            videoPath: videos[watching.id]!.video_path,
            thumbnailPath: videos[watching.id]!.thumbnail_path,
          }]}
          initialKey={examVideoKey(watching.id)}
          onClose={() => setWatching(null)}
        />
      )}
    </section>
  );
}
