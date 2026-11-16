import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Filter } from "lucide-react";
import heroImg from "@/assets/dept-edu.jpg";
import { PageHero } from "@/components/site/PageHero";
import { departments, years } from "@/lib/site-data";
import { supabase } from "@/integrations/supabase/client";

type LectureRow = {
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
};

const days = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

function asTime(value: string) {
  return value.slice(0, 5);
}

function profileDepartmentToSlug(value: string | null | undefined) {
  if (!value) return "";
  return departments.find((dept) => dept.slug === value || dept.name === value)?.slug ?? "";
}

function profileYearToIndex(value: string | null | undefined) {
  if (!value) return "";
  const index = years.indexOf(value);
  if (index >= 0) return String(index);
  return /^[0-3]$/.test(value) ? value : "";
}

export const Route = createFileRoute("/schedules")({
  head: () => ({
    meta: [
      { title: "الجداول الدراسية | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "الجدول التفاعلي لمحاضرات الأقسام والفرق الدراسية، مع تصفية حسب اليوم ونوع المحاضرة." },
      { property: "og:title", content: "الجداول الدراسية" },
      { property: "og:description", content: "جميع محاضرات النظري والعملي داخل جدول تفاعلي." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SchedulesPage,
});

function SchedulesPage() {
  const [dept, setDept] = useState("all");
  const [year, setYear] = useState("all");
  const [day, setDay] = useState("all");
  const [lectureType, setLectureType] = useState("all");
  const [rows, setRows] = useState<LectureRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const { data, error: queryError } = await supabase
      .from("schedule_lectures")
      .select("id,dept_slug,year_index,day_of_week,start_time,end_time,subject_name,lecture_type,instructor_name,room,location")
      .order("day_of_week")
      .order("start_time");
    if (queryError) throw queryError;
    setRows((data ?? []) as LectureRow[]);
  }, []);

  useEffect(() => {
    let live = true;

    async function initialize() {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const currentUser = sessionData.session?.user;
        if (currentUser) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("department,study_year")
            .eq("id", currentUser.id)
            .maybeSingle();
          if (live && profile) {
            const deptSlug = profileDepartmentToSlug(profile.department);
            const yearIndex = profileYearToIndex(profile.study_year);
            if (deptSlug) setDept(deptSlug);
            if (yearIndex) setYear(yearIndex);
          }
        }
        await refresh();
        if (live) setError("");
      } catch (loadError) {
        console.error("Student timetable load failed", loadError);
        if (live) setError("تعذر تحميل الجدول الدراسي من قاعدة البيانات. حاول تحديث الصفحة.");
      } finally {
        if (live) setLoading(false);
      }
    }

    void initialize();
    const channel = supabase
      .channel("student-schedule-lectures")
      .on("postgres_changes", { event: "*", schema: "public", table: "schedule_lectures" }, () => {
        void refresh().catch((refreshError) => {
          console.error("Timetable realtime refresh failed", refreshError);
        });
      })
      .subscribe();

    return () => {
      live = false;
      void supabase.removeChannel(channel);
    };
  }, [refresh]);

  const filteredRows = useMemo(() => {
    return rows.filter((row) =>
      (dept === "all" || row.dept_slug === dept) &&
      (year === "all" || row.year_index === Number(year)) &&
      (day === "all" || row.day_of_week === Number(day)) &&
      (lectureType === "all" || row.lecture_type === lectureType)
    ).sort((a, b) =>
      a.day_of_week - b.day_of_week ||
      a.start_time.localeCompare(b.start_time) ||
      a.end_time.localeCompare(b.end_time)
    );
  }, [rows, dept, year, day, lectureType]);

  const selectedDepartment = departments.find((item) => item.slug === dept);
  const selectedYear = year === "all" ? "كل الفرق" : years[Number(year)];

  return (
    <>
      <PageHero image={heroImg} eyebrow="الجداول" title="الجداول الدراسية" subtitle="اختر القسم والفرقة لعرض جميع محاضرات النظري والعملي، مع تفاصيل الوقت والمادة والدكتور والقاعة." />
      <section className="mx-auto max-w-7xl space-y-7 px-4 py-14" dir="rtl">
        <div className="rounded-3xl border border-border bg-card p-5 shadow-lift md:p-7">
          <div className="mb-4 flex items-center gap-2">
            <Filter className="size-5 text-gold" />
            <h2 className="text-lg font-bold text-foreground">تصفية الجدول</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-2 text-sm font-semibold text-foreground">
              القسم
              <select value={dept} onChange={(event) => setDept(event.target.value)} className="h-12 w-full rounded-xl border border-input bg-background px-3">
                <option value="all">كل الأقسام</option>
                {departments.filter((item) => item.slug !== "educational-psychological-sciences").map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm font-semibold text-foreground">
              الفرقة الدراسية
              <select value={year} onChange={(event) => setYear(event.target.value)} className="h-12 w-full rounded-xl border border-input bg-background px-3">
                <option value="all">كل الفرق</option>
                {years.map((item, index) => <option key={item} value={index}>{item}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm font-semibold text-foreground">
              اليوم
              <select value={day} onChange={(event) => setDay(event.target.value)} className="h-12 w-full rounded-xl border border-input bg-background px-3">
                <option value="all">كل الأيام</option>
                {days.map((item, index) => <option key={item} value={index}>{item}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm font-semibold text-foreground">
              نوع المحاضرة
              <select value={lectureType} onChange={(event) => setLectureType(event.target.value)} className="h-12 w-full rounded-xl border border-input bg-background px-3">
                <option value="all">نظري وعملي</option>
                <option value="theoretical">نظري</option>
                <option value="practical">عملي</option>
              </select>
            </label>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="rounded-full bg-secondary px-3 py-1">{selectedDepartment?.name ?? "كل الأقسام"}</span>
            <span className="rounded-full bg-secondary px-3 py-1">{selectedYear}</span>
            <span className="rounded-full bg-secondary px-3 py-1">{filteredRows.length} محاضرة</span>
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
            <div>
              <h2 className="text-xl font-bold text-primary">الجدول الدراسي التفصيلي</h2>
              <p className="mt-1 text-sm text-muted-foreground">تظهر المحاضرات مرتبة حسب اليوم ووقت البداية، وتتحدث تلقائيًا عند تعديل الإدارة للجدول.</p>
            </div>
            <CalendarDays className="size-8 text-gold" />
          </div>

          {loading ? (
            <p className="p-8 text-center text-muted-foreground">جارٍ تحميل المحاضرات...</p>
          ) : error ? (
            <p role="alert" className="p-8 text-center text-destructive">{error}</p>
          ) : filteredRows.length === 0 ? (
            <div className="p-10 text-center">
              <CalendarDays className="mx-auto size-10 text-muted-foreground" />
              <p className="mt-3 font-semibold text-foreground">لا توجد محاضرات مسجلة لهذه الاختيارات حتى الآن.</p>
              <p className="mt-1 text-sm text-muted-foreground">ستظهر المحاضرات هنا فور إضافتها وحفظها من لوحة الإدارة.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[1120px] w-full border-collapse text-sm" dir="rtl">
                <thead>
                  <tr className="bg-ink text-ink-foreground">
                    <th className="whitespace-nowrap border border-ink-foreground/15 px-4 py-4 text-right">اليوم</th>
                    <th className="whitespace-nowrap border border-ink-foreground/15 px-4 py-4">من الساعة</th>
                    <th className="whitespace-nowrap border border-ink-foreground/15 px-4 py-4">إلى الساعة</th>
                    <th className="min-w-56 border border-ink-foreground/15 px-4 py-4 text-right">اسم المادة</th>
                    <th className="whitespace-nowrap border border-ink-foreground/15 px-4 py-4">نوع المحاضرة</th>
                    <th className="min-w-48 border border-ink-foreground/15 px-4 py-4 text-right">اسم الدكتور</th>
                    <th className="whitespace-nowrap border border-ink-foreground/15 px-4 py-4">القاعة</th>
                    <th className="min-w-40 border border-ink-foreground/15 px-4 py-4 text-right">المكان</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row) => {
                    const practical = row.lecture_type === "practical";
                    return (
                      <tr key={row.id} className={practical ? "bg-red-50 text-red-950" : "bg-emerald-50 text-emerald-950"}>
                        <td className="whitespace-nowrap border border-border bg-sky-100 px-4 py-4 text-center font-bold text-sky-950">{days[row.day_of_week] ?? "—"}</td>
                        <td className="whitespace-nowrap border border-border px-4 py-4 text-center font-semibold" dir="ltr">{asTime(row.start_time)}</td>
                        <td className="whitespace-nowrap border border-border px-4 py-4 text-center font-semibold" dir="ltr">{asTime(row.end_time)}</td>
                        <td className="border border-border px-4 py-4 font-bold">{row.subject_name}</td>
                        <td className="border border-border px-4 py-4 text-center"><span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${practical ? "bg-red-200 text-red-900" : "bg-emerald-200 text-emerald-900"}`}>{practical ? "عملي" : "نظري"}</span></td>
                        <td className="border border-border px-4 py-4">{row.instructor_name || "—"}</td>
                        <td className="whitespace-nowrap border border-border px-4 py-4 text-center">{row.room || "—"}</td>
                        <td className="border border-border px-4 py-4">{row.location || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2"><i className="size-3 rounded-sm bg-emerald-200" /> محاضرة نظرية</span>
          <span className="inline-flex items-center gap-2"><i className="size-3 rounded-sm bg-red-200" /> محاضرة عملية</span>
          <span className="inline-flex items-center gap-2"><i className="size-3 rounded-sm bg-sky-200" /> اليوم</span>
        </div>
      </section>
    </>
  );
}
