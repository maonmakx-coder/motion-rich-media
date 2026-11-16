import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Filter } from "lucide-react";
import heroImg from "@/assets/dept-edu.jpg";
import { PageHero } from "@/components/site/PageHero";
import { departments, years } from "@/lib/site-data";
import { supabase } from "@/integrations/supabase/client";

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
};

const days = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

const inputClass = "h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring";

function formatTime(value: string) {
  return value.slice(0, 5);
}

export const Route = createFileRoute("/schedules")({
  head: () => ({
    meta: [
      { title: "الجدول الدراسي التفاعلي | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "جدول المحاضرات النظرية والعملية حسب القسم والفرقة واليوم، مع المواعيد وأسماء أعضاء هيئة التدريس والقاعات." },
      { property: "og:title", content: "الجدول الدراسي التفاعلي" },
      { property: "og:description", content: "تابع جميع محاضراتك حسب القسم والفرقة الدراسية." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SchedulesPage,
});

function SchedulesPage() {
  const [department, setDepartment] = useState("all");
  const [year, setYear] = useState("all");
  const [day, setDay] = useState("all");
  const [lectureType, setLectureType] = useState<"all" | "theoretical" | "practical">("all");
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function refreshLectures() {
    const { data, error: queryError } = await supabase
      .from("schedule_lectures")
      .select("id,dept_slug,year_index,day_of_week,start_time,end_time,subject_name,lecture_type,instructor_name,room,location")
      .order("day_of_week", { ascending: true })
      .order("start_time", { ascending: true });
    if (queryError) throw queryError;
    setLectures((data ?? []) as Lecture[]);
  }

  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const { data: authData } = await supabase.auth.getUser();
        if (authData.user) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("department,study_year")
            .eq("id", authData.user.id)
            .maybeSingle();
          if (live && profile) {
            if (profile.department && departments.some((item) => item.slug === profile.department)) {
              setDepartment(profile.department);
            }
            if (profile.study_year && /^[0-3]$/.test(profile.study_year)) {
              setYear(profile.study_year);
            }
          }
        }
        await refreshLectures();
      } catch (loadError) {
        console.error("Schedule lectures load failed", loadError);
        if (live) setError("تعذر تحميل الجدول الدراسي. حدّث الصفحة أو حاول مرة أخرى.");
      } finally {
        if (live) setLoading(false);
      }
    };
    void load();

    const channel = supabase
      .channel("student-schedule-lectures")
      .on("postgres_changes", { event: "*", schema: "public", table: "schedule_lectures" }, () => {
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
  }, []);

  const filtered = useMemo(() => lectures.filter((item) =>
    (department === "all" || item.dept_slug === department) &&
    (year === "all" || item.year_index === Number(year)) &&
    (day === "all" || item.day_of_week === Number(day)) &&
    (lectureType === "all" || item.lecture_type === lectureType)
  ), [lectures, department, year, day, lectureType]);

  const selectClass = inputClass;

  return (
    <>
      <PageHero
        image={heroImg}
        eyebrow="الجداول الدراسية"
        title="الجدول الدراسي التفاعلي"
        subtitle="اعرض جميع محاضرات النظري والعملي، مرتبة حسب اليوم والوقت، مع بيانات المادة والدكتور والقاعة والمكان."
      />

      <section className="mx-auto max-w-7xl px-4 py-14 sm:py-16" dir="rtl">
        <div className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-gold"><Filter className="size-4" /> تصفية الجدول</p>
              <h2 className="mt-2 text-2xl font-bold text-primary">اختر القسم والفرقة واليوم</h2>
            </div>
            <button
              type="button"
              onClick={() => { setDepartment("all"); setYear("all"); setDay("all"); setLectureType("all"); }}
              className="rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted"
            >
              إظهار كل الجداول
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="group flex min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-background/80 p-3 text-sm font-semibold text-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-gold/50 hover:shadow-soft focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20">
              <span className="text-xs font-bold text-muted-foreground">القسم</span>
              <select value={department} onChange={(event) => setDepartment(event.target.value)} className={`${selectClass} h-10 rounded-xl border-0 bg-secondary/70 px-3 shadow-none transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/30`}>
                <option value="all">كل الأقسام</option>
                {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              </select>
            </label>
            <label className="group flex min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-background/80 p-3 text-sm font-semibold text-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-gold/50 hover:shadow-soft focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20">
              <span className="text-xs font-bold text-muted-foreground">الفرقة الدراسية</span>
              <select value={year} onChange={(event) => setYear(event.target.value)} className={`${selectClass} h-10 rounded-xl border-0 bg-secondary/70 px-3 shadow-none transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/30`}>
                <option value="all">كل الفرق</option>
                {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
              </select>
            </label>
            <label className="group flex min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-background/80 p-3 text-sm font-semibold text-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-gold/50 hover:shadow-soft focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20">
              <span className="text-xs font-bold text-muted-foreground">اليوم</span>
              <select value={day} onChange={(event) => setDay(event.target.value)} className={`${selectClass} h-10 rounded-xl border-0 bg-secondary/70 px-3 shadow-none transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/30`}>
                <option value="all">كل الأيام</option>
                {days.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
              </select>
            </label>
            <label className="group flex min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-background/80 p-3 text-sm font-semibold text-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-gold/50 hover:shadow-soft focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20">
              <span className="text-xs font-bold text-muted-foreground">نوع المحاضرة</span>
              <select value={lectureType} onChange={(event) => setLectureType(event.target.value as typeof lectureType)} className={`${selectClass} h-10 rounded-xl border-0 bg-secondary/70 px-3 shadow-none transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/30`}>
                <option value="all">النظري والعملي</option>
                <option value="theoretical">نظري</option>
                <option value="practical">عملي</option>
              </select>
            </label>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center gap-3 text-sm">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-foreground">
            <span className="size-3 rounded-sm bg-green-200" /> محاضرة نظري
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-foreground">
            <span className="size-3 rounded-sm bg-red-200" /> محاضرة عملي
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-foreground">
            <span className="size-3 rounded-sm bg-blue-600" /> اسم اليوم
          </span>
          <span className="mr-auto text-muted-foreground">عدد المحاضرات: {filtered.length}</span>
        </div>

        <div className="mt-5 overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
          {loading ? (
            <p className="p-8 text-center text-muted-foreground">جارٍ تحميل الجدول الدراسي...</p>
          ) : error ? (
            <div className="space-y-3 p-8 text-center">
              <p className="text-sm text-destructive">{error}</p>
              <button type="button" onClick={() => { setError(""); setLoading(true); void refreshLectures().catch(() => setError("تعذر تحميل الجدول.")).finally(() => setLoading(false)); }} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">إعادة المحاولة</button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center">
              <CalendarDays className="mx-auto size-10 text-gold" />
              <p className="mt-3 font-bold text-foreground">لا توجد محاضرات مطابقة للفلاتر المختارة</p>
              <p className="mt-1 text-sm text-muted-foreground">ستظهر المحاضرات هنا فور إضافتها من لوحة الإدارة.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] border-collapse text-right text-sm">
                <thead>
                  <tr className="bg-ink text-ink-foreground">
                    <th className="px-4 py-4 font-bold">اليوم</th>
                    <th className="px-4 py-4 font-bold">من الساعة</th>
                    <th className="px-4 py-4 font-bold">إلى الساعة</th>
                    <th className="px-4 py-4 font-bold">اسم المادة</th>
                    <th className="px-4 py-4 font-bold">نوع المحاضرة</th>
                    <th className="px-4 py-4 font-bold">اسم الدكتور</th>
                    <th className="px-4 py-4 font-bold">القاعة</th>
                    <th className="px-4 py-4 font-bold">المكان</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => {
                    const theoretical = item.lecture_type === "theoretical";
                    return (
                      <tr key={item.id} className={theoretical ? "border-b border-green-300/60 bg-green-100 text-slate-900" : "border-b border-red-300/60 bg-red-100 text-slate-900"}>
                        <td className="px-4 py-4">
                          <span className="inline-flex min-w-24 justify-center rounded-lg bg-blue-700 px-3 py-2 font-bold text-white">{days[item.day_of_week] ?? "—"}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 font-semibold tabular-nums">{formatTime(item.start_time)}</td>
                        <td className="whitespace-nowrap px-4 py-4 font-semibold tabular-nums">{formatTime(item.end_time)}</td>
                        <td className="px-4 py-4 font-bold">{item.subject_name}</td>
                        <td className="px-4 py-4"><span className="rounded-full bg-white/80 px-3 py-1 font-semibold">{theoretical ? "نظري" : "عملي"}</span></td>
                        <td className="px-4 py-4">{item.instructor_name || "—"}</td>
                        <td className="px-4 py-4">{item.room || "—"}</td>
                        <td className="px-4 py-4">{item.location || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <p className="mt-4 text-xs leading-6 text-muted-foreground">يتم ترتيب المحاضرات تلقائيًا حسب اليوم ووقت البداية. الجدول يتحدث تلقائيًا عند نشر تعديل جديد من الإدارة.</p>
      </section>
    </>
  );
}
