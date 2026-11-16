import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock3, Filter, RefreshCw } from "lucide-react";
import heroImg from "@/assets/dept-edu.jpg";
import { PageHero } from "@/components/site/PageHero";
import { departments, years } from "@/lib/site-data";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type Lecture = Tables<"schedule_lectures">;

const days = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

function formatTime(value: string) {
  return value.slice(0, 5);
}

export const Route = createFileRoute("/schedules")({
  head: () => ({
    meta: [
      { title: "الجداول الدراسية | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "الجداول الدراسية التفاعلية لمحاضرات النظري والعملي حسب القسم والفرقة واليوم." },
      { property: "og:title", content: "الجداول الدراسية" },
      { property: "og:description", content: "جدول المحاضرات التفاعلي لطلاب كلية التربية النوعية." },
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
  const [lectureType, setLectureType] = useState("all");
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState("");

  async function loadLectures(showRefresh = false) {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    const { data, error } = await supabase
      .from("schedule_lectures")
      .select("*")
      .order("day_of_week", { ascending: true })
      .order("start_time", { ascending: true });
    if (error) {
      console.error("Schedule lectures load failed", error);
      setMessage("تعذر تحميل الجدول الدراسي حاليًا. حاول تحديث الصفحة.");
    } else {
      setLectures((data ?? []) as Lecture[]);
      setMessage("");
    }
    setLoading(false);
    setRefreshing(false);
  }

  useEffect(() => {
    let live = true;
    async function initialize() {
      const { data: userResult } = await supabase.auth.getUser();
      if (userResult.user && live) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("department,study_year")
          .eq("id", userResult.user.id)
          .maybeSingle();
        if (live && profile) {
          if (profile.department) setDepartment(profile.department);
          if (profile.study_year) {
            const index = years.indexOf(profile.study_year);
            if (index >= 0) setYear(String(index));
          }
        }
      }
      if (live) await loadLectures();
    }
    void initialize();

    const channel = supabase
      .channel("public-schedule-lectures")
      .on("postgres_changes", { event: "*", schema: "public", table: "schedule_lectures" }, () => {
        if (live) void loadLectures(true);
      })
      .subscribe();

    return () => {
      live = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  const filteredLectures = useMemo(() => lectures.filter((item) =>
    (department === "all" || item.dept_slug === department) &&
    (year === "all" || item.year_index === Number(year)) &&
    (day === "all" || item.day_of_week === Number(day)) &&
    (lectureType === "all" || item.lecture_type === lectureType)
  ), [lectures, department, year, day, lectureType]);

  const selectedDepartment = departments.find((item) => item.slug === department);
  const selectedYear = year === "all" ? "كل الفرق" : years[Number(year)] ?? "";

  return (
    <>
      <PageHero
        image={heroImg}
        eyebrow="الجداول الدراسية"
        title="الجدول الدراسي التفاعلي"
        subtitle="جميع محاضرات النظري والعملي مرتبة حسب اليوم والوقت، مع بيانات المادة والدكتور والقاعة والمكان."
      />

      <section className="mx-auto max-w-7xl px-4 py-12 sm:py-16">
        <div className="rounded-3xl border border-border bg-card p-5 shadow-lift sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-gold"><CalendarDays className="size-4" /> جدول المحاضرات</p>
              <h2 className="mt-1 text-2xl font-bold text-foreground">
                {selectedDepartment?.name ?? (department === "all" ? "جميع الأقسام" : department)}
                <span className="mx-2 text-muted-foreground">·</span>
                {selectedYear}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">تظهر التعديلات التي تحفظها الإدارة تلقائيًا للطلاب.</p>
            </div>
            <button
              type="button"
              onClick={() => void loadLectures(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
              تحديث الجدول
            </button>
          </div>

          <div className="mt-6 grid gap-3 rounded-2xl bg-secondary/60 p-4 sm:grid-cols-2 xl:grid-cols-4">
            <label className="space-y-2 text-sm font-semibold text-foreground">
              القسم
              <select value={department} onChange={(event) => setDepartment(event.target.value)} className="h-11 w-full rounded-xl border border-input bg-background px-3">
                <option value="all">كل الأقسام</option>
                {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm font-semibold text-foreground">
              الفرقة الدراسية
              <select value={year} onChange={(event) => setYear(event.target.value)} className="h-11 w-full rounded-xl border border-input bg-background px-3">
                <option value="all">كل الفرق</option>
                {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm font-semibold text-foreground">
              اليوم
              <select value={day} onChange={(event) => setDay(event.target.value)} className="h-11 w-full rounded-xl border border-input bg-background px-3">
                <option value="all">كل الأيام</option>
                {days.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm font-semibold text-foreground">
              نوع المحاضرة
              <select value={lectureType} onChange={(event) => setLectureType(event.target.value)} className="h-11 w-full rounded-xl border border-input bg-background px-3">
                <option value="all">نظري وعملي</option>
                <option value="theoretical">نظري</option>
                <option value="practical">عملي</option>
              </select>
            </label>
          </div>

          <div className="mt-5 flex flex-wrap gap-3 text-xs font-semibold">
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-2 text-emerald-900"><span className="size-2 rounded-full bg-emerald-600" /> محاضرة نظرية</span>
            <span className="inline-flex items-center gap-2 rounded-full bg-rose-100 px-3 py-2 text-rose-900"><span className="size-2 rounded-full bg-rose-600" /> محاضرة عملية</span>
            <span className="inline-flex items-center gap-2 rounded-full bg-blue-100 px-3 py-2 text-blue-900"><span className="size-2 rounded-full bg-blue-600" /> اليوم</span>
          </div>
        </div>

        <div className="mt-7 overflow-hidden rounded-3xl border border-border bg-card shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
            <h3 className="flex items-center gap-2 font-bold text-foreground"><Filter className="size-4 text-primary" /> تفاصيل المحاضرات</h3>
            <span className="text-sm text-muted-foreground">{filteredLectures.length} محاضرة</span>
          </div>

          {loading ? (
            <div className="p-10 text-center text-muted-foreground">جارٍ تحميل الجدول الدراسي...</div>
          ) : message ? (
            <div role="alert" className="p-10 text-center text-destructive">{message}</div>
          ) : filteredLectures.length === 0 ? (
            <div className="p-10 text-center">
              <Clock3 className="mx-auto size-10 text-muted-foreground" />
              <p className="mt-3 font-semibold text-foreground">لا توجد محاضرات مسجلة لهذا الاختيار حتى الآن.</p>
              <p className="mt-1 text-sm text-muted-foreground">ستظهر المحاضرات هنا بمجرد أن تضيفها الإدارة وتحفظها.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] border-collapse text-right text-sm" dir="rtl">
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
                  {filteredLectures.map((item) => {
                    const isPractical = item.lecture_type === "practical";
                    return (
                      <tr key={item.id} className={`border-b border-border last:border-0 ${isPractical ? "bg-rose-50 hover:bg-rose-100/80" : "bg-emerald-50 hover:bg-emerald-100/80"} transition-colors`}>
                        <td className="px-4 py-4"><span className="inline-flex min-w-20 justify-center rounded-lg bg-blue-700 px-3 py-2 font-bold text-white">{days[item.day_of_week] ?? "—"}</span></td>
                        <td className="px-4 py-4 font-semibold text-foreground" dir="ltr">{formatTime(item.start_time)}</td>
                        <td className="px-4 py-4 font-semibold text-foreground" dir="ltr">{formatTime(item.end_time)}</td>
                        <td className="px-4 py-4 font-bold text-foreground">{item.subject_name}</td>
                        <td className="px-4 py-4"><span className={`rounded-full px-3 py-1.5 text-xs font-bold ${isPractical ? "bg-rose-200 text-rose-900" : "bg-emerald-200 text-emerald-900"}`}>{isPractical ? "عملي" : "نظري"}</span></td>
                        <td className="px-4 py-4 text-foreground">{item.instructor_name || "—"}</td>
                        <td className="px-4 py-4 text-foreground">{item.room || "—"}</td>
                        <td className="px-4 py-4 text-foreground">{item.location || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <p className="mt-4 text-xs leading-6 text-muted-foreground">عند تسجيل الدخول إلى بوابة الطالب واختيار القسم والفرقة في ملفك الشخصي، سيُحدد الجدول الخاص بك تلقائيًا. ويمكنك تغيير عوامل التصفية أعلاه في أي وقت.</p>
      </section>
    </>
  );
}
