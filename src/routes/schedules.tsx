import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, FileDown, MapPin, Play, Printer, UserRound } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { IconTutorialButton } from "@/components/site/IconTutorialButton";
import { SignVideoViewer } from "@/components/site/SignVideoViewer";
import { StudentScopeGate } from "@/components/site/StudentScopeGate";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { EXAM_VIDEO_PREFIX, LECTURE_VIDEO_PREFIX, lectureVideoKey, videosById } from "@/lib/content-videos";
import { ExamTimetable } from "@/components/site/ExamTimetable";
import heroImg from "@/assets/dept-edu.jpg";
import { PageHero } from "@/components/site/PageHero";
import { departments, years } from "@/lib/site-data";
import { supabase } from "@/integrations/supabase/client";
import { departmentName, studyYearLabel, useStudentScope } from "@/hooks/use-student-scope";
import { STUDY_DAYS, dayLabel, filterLectures, lectureStatus, lectureTypeLabel, shortTime, sortLectures } from "@/lib/schedule";
import { downloadElementAsPdf, printElement } from "@/lib/export-pdf";
import { TimeRange } from "@/components/site/TimeRange";
import { useIsMobile } from "@/hooks/use-mobile";
import { OFFSCREEN_SHEET_STYLE } from "@/lib/export-pdf";

type Lecture = {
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
  status?: string | null;
};

// `status` is newer than the generated database types.
const lectureDb = supabase as unknown as SupabaseClient;

export const Route = createFileRoute("/schedules")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "الجدول الدراسي التفاعلي | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "جدول محاضرات الطالب النظرية والعملية حسب قسمه وفرقته، مع المواعيد وأسماء أعضاء هيئة التدريس والقاعات وحالة كل محاضرة." },
      { property: "og:title", content: "الجدول الدراسي التفاعلي" },
      { property: "og:description", content: "تابع محاضرات قسمك وفرقتك الدراسية يومًا بيوم." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SchedulesPage,
});

const pill = (active: boolean) =>
  `inline-flex h-8 items-center rounded-full border px-3 text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
    active ? "border-primary bg-primary text-primary-foreground" : "border-primary/25 bg-white text-primary hover:bg-primary/10"
  }`;


function SchedulesPage() {
  const { scope, reload } = useStudentScope();
  const isAdmin = scope.state === "admin";
  const showContent = scope.state === "ready" || isAdmin;
  // The administrator can look at any department / year; a student only sees their own.
  const [adminDept, setAdminDept] = useState("");
  const [adminYear, setAdminYear] = useState("");
  const [day, setDay] = useState("");
  const [lectureType, setLectureType] = useState("");
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  // Videos the administrator attached to lectures; «مشاهدة الفيديو» shows only on those lectures.
  const [lectureVideos, setLectureVideos] = useState<Record<string, SignVideoRow>>({});
  const [watching, setWatching] = useState<Lecture | null>(null);
  // «فيديو الامتحان» of each exam (the exam timetable below the lectures).
  const [examVideos, setExamVideos] = useState<Record<string, SignVideoRow>>({});
  const printRef = useRef<HTMLDivElement>(null);
  // Phones: the lectures are shown as cards that fit the screen; the full table (for print / PDF)
  // stays in the page, out of sight.
  const isMobile = useIsMobile();

  const dept = scope.state === "ready" ? scope.department : adminDept;
  const year = scope.state === "ready" ? scope.studyYear : adminYear;

  const refreshLectureVideos = useCallback(async () => {
    try {
      const data = await getPublicSiteData();
      setLectureVideos(videosById(data.videos, LECTURE_VIDEO_PREFIX));
      setExamVideos(videosById(data.videos, EXAM_VIDEO_PREFIX));
    } catch (videosError) {
      console.error("Lecture videos could not be loaded", videosError);
    }
  }, []);

  const refreshLectures = useCallback(async () => {
    // The database returns only the signed-in student's department and year (RLS).
    let query = lectureDb
      .from("schedule_lectures")
      .select("id,dept_slug,year_index,day_of_week,start_time,end_time,subject_name,lecture_type,instructor_name,room,location,status");
    if (scope.state === "ready") query = query.eq("dept_slug", scope.department).eq("year_index", Number(scope.studyYear));
    const { data, error: queryError } = await query.order("day_of_week", { ascending: true }).order("start_time", { ascending: true });
    if (queryError) throw queryError;
    setLectures((data ?? []) as Lecture[]);
  }, [scope]);

  useEffect(() => {
    if (!showContent) return;
    let live = true;
    setLoading(true);
    setError("");
    Promise.all([refreshLectures(), refreshLectureVideos()])
      .catch((loadError) => {
        console.error("Schedule lectures load failed", loadError);
        if (live) setError("تعذر تحميل الجدول الدراسي. حدّث الصفحة أو حاول مرة أخرى.");
      })
      .finally(() => live && setLoading(false));

    const channel = supabase
      .channel("student-schedule-lectures")
      .on("postgres_changes", { event: "*", schema: "public", table: "schedule_lectures" }, () => {
        void refreshLectureVideos();
        void refreshLectures().catch((refreshError) => {
          console.error("Schedule realtime refresh failed", refreshError);
          setError("تعذر تحديث الجدول تلقائيًا.");
        });
      })
      .subscribe();
    return () => {
      live = false;
      void supabase.removeChannel(channel);
    };
  }, [showContent, refreshLectures, refreshLectureVideos]);

  const visible = useMemo(
    () => sortLectures(filterLectures(lectures, { dept, year, day, type: lectureType })),
    [lectures, dept, year, day, lectureType],
  );
  // Whole week: one blue heading row per day, Saturday first.
  const groups = useMemo(() => {
    const byDay = new Map<number, Lecture[]>();
    for (const item of visible) byDay.set(item.day_of_week, [...(byDay.get(item.day_of_week) ?? []), item]);
    return [...byDay.entries()];
  }, [visible]);

  const scopeTitle = [dept ? departmentName(dept) : "كل الأقسام", year ? studyYearLabel(year) : "كل الفرق"].join(" – ");
  const dayTitle = day ? dayLabel(Number(day)) : "الأسبوع كامل";
  const showScopeInRows = isAdmin && (!dept || !year);

  async function downloadPdf() {
    if (!printRef.current) return;
    setExporting(true);
    try {
      await downloadElementAsPdf(printRef.current, `الجدول الدراسي - ${scopeTitle} - ${dayTitle}`);
    } catch (pdfError) {
      console.error("Timetable PDF failed", pdfError);
      setError("تعذر تحميل ملف PDF. استخدم زر الطباعة واختر «حفظ بتنسيق PDF».");
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <PageHero
        image={heroImg}
        eyebrow="الجداول الدراسية"
        title="الجدول الدراسي التفاعلي"
        subtitle="جدول محاضرات قسمك وفرقتك الدراسية، مرتب حسب اليوم والوقت، مع حالة كل محاضرة."
      />

      <section className="mx-auto max-w-6xl px-4 py-10 sm:py-14" dir="rtl">
        <StudentScopeGate scope={scope} onSaved={reload} />

        {showContent && (
          <>
            <div className="rounded-2xl border border-primary/15 bg-white p-4 shadow-soft sm:p-5">
              {isAdmin && (
                <div className="mb-3 grid gap-2 sm:grid-cols-2" data-admin-scope="">
                  <label className="text-xs font-bold text-primary">
                    القسم (للمسؤول)
                    <select value={adminDept} onChange={(event) => setAdminDept(event.target.value)} aria-label="القسم" className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-2 text-sm">
                      <option value="">كل الأقسام</option>
                      {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-bold text-primary">
                    الفرقة (للمسؤول)
                    <select value={adminYear} onChange={(event) => setAdminYear(event.target.value)} aria-label="الفرقة الدراسية" className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-2 text-sm">
                      <option value="">كل الفرق</option>
                      {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
                    </select>
                  </label>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="أيام الدراسة">
                <span className="ml-1 flex items-center gap-1 text-xs font-bold text-primary">
                  اليوم <IconTutorialButton tutorialId="schedule.filters" label="فلاتر الجدول الدراسي" />
                </span>
                <button type="button" aria-pressed={day === ""} onClick={() => setDay("")} className={pill(day === "")}>الأسبوع كامل</button>
                {STUDY_DAYS.map((item) => (
                  <button key={item.value} type="button" aria-pressed={day === String(item.value)} onClick={() => setDay(String(item.value))} className={pill(day === String(item.value))}>
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="نوع المحاضرة">
                <span className="ml-1 text-xs font-bold text-primary">النوع</span>
                {[["", "الكل"], ["theoretical", "نظري"], ["practical", "عملي"]].map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={lectureType === value} onClick={() => setLectureType(value!)} className={pill(lectureType === value)}>{label}</button>
                ))}
                <span className="flex items-center">
                  <button type="button" onClick={() => { setDay(""); setLectureType(""); }} className="h-8 rounded-full px-3 text-xs font-semibold text-muted-foreground underline-offset-4 hover:underline">إعادة تعيين</button>
                  <IconTutorialButton tutorialId="schedule.reset" label="إعادة تعيين الفلاتر" />
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary" data-lecture-count="">عدد المحاضرات: {visible.length}</span>
              <div className="mr-auto flex gap-2">
                <button type="button" onClick={() => (printRef.current ? printElement(printRef.current, `الجدول الدراسي - ${scopeTitle}`) : window.print())} disabled={loading || Boolean(error)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-primary/30 bg-white px-3 text-xs font-bold text-primary hover:bg-primary/5 disabled:opacity-50">
                  <Printer className="size-4" aria-hidden="true" /> طباعة الجدول
                </button>
                <button type="button" onClick={() => void downloadPdf()} disabled={loading || exporting || Boolean(error)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50">
                  <FileDown className="size-4" aria-hidden="true" /> {exporting ? "جارٍ التحميل..." : "تحميل الجدول PDF"}
                </button>
              </div>
            </div>

            <div id="timetable-print" className="relative mt-3 overflow-hidden rounded-2xl border border-primary/20 bg-white shadow-soft">
              {loading ? (
                <p className="p-8 text-center text-sm text-muted-foreground">جارٍ تحميل الجدول الدراسي...</p>
              ) : error ? (
                <div className="space-y-3 p-8 text-center">
                  <p className="text-sm text-destructive" role="alert">{error}</p>
                  <button type="button" onClick={() => { setError(""); setLoading(true); void refreshLectures().catch(() => setError("تعذر تحميل الجدول.")).finally(() => setLoading(false)); }} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">إعادة المحاولة</button>
                </div>
              ) : (
                <>
                {isMobile && (
                  <div className="text-slate-900" data-mobile-lectures="">
                    <div className="border-b-2 border-primary px-3 py-2.5">
                      <h2 className="text-sm font-bold text-primary">الجدول الدراسي – {scopeTitle}</h2>
                      <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{dayTitle} · {visible.length} محاضرة</p>
                    </div>
                    {visible.length === 0 ? (
                      <div className="p-6 text-center">
                        <CalendarDays className="mx-auto size-8 text-primary/60" aria-hidden="true" />
                        <p className="mt-2 text-sm font-bold">لا توجد محاضرات {day ? `يوم ${dayTitle}` : "في جدولك"}</p>
                      </div>
                    ) : (
                      groups.map(([dayValue, rows]) => (
                        <div key={dayValue}>
                          {!day && <h3 className="bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">{dayLabel(dayValue)}</h3>}
                          <ul className="divide-y divide-primary/10">
                            {rows.map((item) => {
                              const status = lectureStatus(item.status);
                              return (
                                <li key={item.id} className="px-3 py-2.5" data-lecture-card="">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="rounded-md bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground tabular-nums"><TimeRange start={item.start_time} end={item.end_time} /></span>
                                    <span className={`inline-flex items-center rounded-full border px-2 py-px text-[10px] font-bold ${status.active}`} data-lecture-status={status.value}>{status.label}</span>
                                  </div>
                                  <p className="mt-1.5 text-sm font-bold leading-snug">{item.subject_name}</p>
                                  {showScopeInRows && <p className="text-[10px] text-slate-500">{departmentName(item.dept_slug)} · {years[item.year_index] ?? ""}</p>}
                                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                                    <span className={`rounded px-1.5 py-px font-semibold ${item.lecture_type === "practical" ? "bg-gold/25 text-slate-900" : "bg-primary/10 text-primary"}`}>{lectureTypeLabel(item.lecture_type)}</span>
                                    {item.instructor_name && <span className="inline-flex items-center gap-1"><UserRound className="size-3" aria-hidden="true" />{item.instructor_name}</span>}
                                    {(item.room || item.location) && <span className="inline-flex items-center gap-1"><MapPin className="size-3" aria-hidden="true" />{[item.room, item.location].filter(Boolean).join(" – ")}</span>}
                                  </div>
                                  {lectureVideos[item.id] && (
                                    <button type="button" onClick={() => setWatching(item)} aria-label={`مشاهدة الفيديو: ${item.subject_name}`} className="mt-2 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[11px] font-bold text-primary-foreground hover:brightness-110">
                                      <Play className="size-3 fill-current" aria-hidden="true" /> مشاهدة الفيديو
                                    </button>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ))
                    )}
                  </div>
                )}
                <div className="overflow-x-auto" style={isMobile ? OFFSCREEN_SHEET_STYLE : undefined} aria-hidden={isMobile || undefined} inert={isMobile || undefined}>
                  <div ref={printRef} className="min-w-[680px] bg-white p-3 text-slate-900 sm:p-4">
                    <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b-2 border-primary pb-2">
                      <div>
                        <p className="text-[11px] font-semibold text-slate-500">كلية التربية النوعية – جامعة الإسكندرية</p>
                        <h2 className="text-base font-bold text-primary sm:text-lg">الجدول الدراسي – {scopeTitle}</h2>
                      </div>
                      <p className="text-xs font-bold text-primary">{dayTitle} · {visible.length} محاضرة</p>
                    </div>
                    {visible.length === 0 ? (
                      <div className="p-8 text-center">
                        <CalendarDays className="mx-auto size-9 text-primary/60" aria-hidden="true" />
                        <p className="mt-2 font-bold">لا توجد محاضرات {day ? `يوم ${dayTitle}` : "في جدولك"}</p>
                        <p className="mt-1 text-xs text-slate-500">ستظهر المحاضرات هنا فور إضافتها من لوحة الإدارة.</p>
                      </div>
                    ) : (
                      <table className="w-full border-collapse text-right text-[12px] leading-snug">
                        <thead>
                          <tr className="bg-primary text-primary-foreground">
                            <th scope="col" className="w-[13%] border border-primary px-2 py-1.5 font-bold">الوقت</th>
                            <th scope="col" className="w-[25%] border border-primary px-2 py-1.5 font-bold">اسم المادة</th>
                            <th scope="col" className="w-[10%] border border-primary px-2 py-1.5 text-center font-bold">نوع المحاضرة</th>
                            <th scope="col" className="w-[19%] border border-primary px-2 py-1.5 font-bold">اسم الدكتور</th>
                            <th scope="col" className="w-[21%] border border-primary px-2 py-1.5 font-bold">القاعة والمكان</th>
                            <th scope="col" className="w-[12%] border border-primary px-2 py-1.5 text-center font-bold">حالة المحاضرة</th>
                          </tr>
                        </thead>
                        <tbody>
                          {groups.map(([dayValue, rows]) => (
                            <Fragment key={dayValue}>
                              {!day && (
                                <tr className="bg-primary/10">
                                  <th scope="rowgroup" colSpan={6} className="border border-primary/20 px-2 py-1 text-right text-[12px] font-bold text-primary">{dayLabel(dayValue)}</th>
                                </tr>
                              )}
                              {rows.map((item, index) => {
                                const status = lectureStatus(item.status);
                                return (
                                  <tr key={item.id} className={index % 2 ? "bg-primary/[0.03]" : "bg-white"} data-lecture-row="">
                                    <td className="whitespace-nowrap border border-primary/15 px-2 py-1.5 font-semibold tabular-nums"><TimeRange start={item.start_time} end={item.end_time} /></td>
                                    <td className="border border-primary/15 px-2 py-1.5">
                                      <span className="font-bold">{item.subject_name}</span>
                                      {showScopeInRows && <span className="block text-[10px] text-slate-500">{departmentName(item.dept_slug)} · {years[item.year_index] ?? ""}</span>}
                                      {lectureVideos[item.id] && (
                                        <button
                                          type="button"
                                          data-pdf-skip=""
                                          onClick={() => setWatching(item)}
                                          aria-label={`مشاهدة الفيديو: ${item.subject_name}`}
                                          className="mt-1 flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground hover:brightness-110"
                                        >
                                          <Play className="size-3 fill-current" aria-hidden="true" /> مشاهدة الفيديو
                                        </button>
                                      )}
                                    </td>
                                    <td className="border border-primary/15 px-2 py-1.5 text-center">
                                      <span className={`inline-block rounded px-1.5 py-px text-[11px] font-semibold ${item.lecture_type === "practical" ? "bg-gold/25" : "bg-primary/10 text-primary"}`}>{lectureTypeLabel(item.lecture_type)}</span>
                                    </td>
                                    <td className="border border-primary/15 px-2 py-1.5">{item.instructor_name || "—"}</td>
                                    <td className="border border-primary/15 px-2 py-1.5">{[item.room, item.location].filter(Boolean).join(" – ") || "—"}</td>
                                    <td className="border border-primary/15 px-2 py-1.5 text-center">
                                      <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-px text-[10px] font-bold ${status.active}`} data-lecture-status={status.value}>{status.label}</span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </Fragment>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
                </>
              )}
            </div>
            <p className="mt-3 text-xs leading-6 text-muted-foreground">الجدول يتحدث تلقائيًا عند نشر تعديل جديد من الإدارة.</p>
            <ExamTimetable dept={dept} year={year} studentOnly={scope.state === "ready"} videos={examVideos} onChanged={refreshLectureVideos} />
          </>
        )}
      </section>
      {watching && lectureVideos[watching.id] && (
        <SignVideoViewer
          eyebrow="فيديو المحاضرة"
          heading={watching.subject_name}
          videos={[{
            key: lectureVideoKey(watching.id),
            title: `${departmentName(watching.dept_slug)} – ${years[watching.year_index] ?? ""} – ${lectureTypeLabel(watching.lecture_type)}`,
            videoPath: lectureVideos[watching.id]!.video_path,
            thumbnailPath: lectureVideos[watching.id]!.thumbnail_path,
          }]}
          initialKey={lectureVideoKey(watching.id)}
          onClose={() => setWatching(null)}
        />
      )}
    </>
  );
}
