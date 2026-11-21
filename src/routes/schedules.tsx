import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Filter, Play } from "lucide-react";
import { IconTutorialButton } from "@/components/site/IconTutorialButton";
import { SignSlotButton } from "@/components/site/SignSlotButton";
import { SCHEDULE_VIDEO_TEXT } from "@/lib/sign-pages";
import { SignVideoViewer } from "@/components/site/SignVideoViewer";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { LECTURE_VIDEO_PREFIX, lectureVideoKey, videosById } from "@/lib/content-videos";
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
  staticData: { sitemap: true },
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
  // Videos the administrator attached to lectures; «مشاهدة الفيديو» shows only on those lectures.
  const [lectureVideos, setLectureVideos] = useState<Record<string, SignVideoRow>>({});
  const [watching, setWatching] = useState<Lecture | null>(null);

  async function refreshLectureVideos() {
    try {
      const data = await getPublicSiteData();
      setLectureVideos(videosById(data.videos, LECTURE_VIDEO_PREFIX));
    } catch (videosError) {
      console.error("Lecture videos could not be loaded", videosError);
    }
  }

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
        await Promise.all([refreshLectures(), refreshLectureVideos()]);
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
              <p className="flex items-center gap-2 text-sm font-bold text-gold"><Filter className="size-4" /> تصفية الجدول <IconTutorialButton tutorialId="schedule.filters" label="فلاتر الجدول الدراسي" /></p>
              <h2 className="mt-2 text-2xl font-bold text-primary">اختر القسم والفرقة واليوم</h2>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => { setDepartment("all"); setYear("all"); setDay("all"); setLectureType("all"); }}
                className="rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted"
              >
                إظهار كل الجداول
              </button>
              <IconTutorialButton tutorialId="schedule.reset" label="إظهار كل الجداول" />
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-2 text-sm font-semibold text-foreground">
              القسم
              <select value={department} onChange={(event) => setDepartment(event.target.value)} className={selectClass}>
                <option value="all">كل الأقسام</option>
                {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm font-semibold text-foreground">
              الفرقة الدراسية
              <select value={year} onChange={(event) => setYear(event.target.value)} className={selectClass}>
                <option value="all">كل الفرق</option>
                {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm font-semibold text-foreground">
              اليوم
              <select value={day} onChange={(event) => setDay(event.target.value)} className={selectClass}>
                <option value="all">كل الأيام</option>
                {days.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm font-semibold text-foreground">
              نوع المحاضرة
              <select value={lectureType} onChange={(event) => setLectureType(event.target.value as typeof lectureType)} className={selectClass}>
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
            <div className="w-full min-w-0 overflow-hidden">
              <table className="w-full min-w-0 table-fixed border-collapse text-right text-[clamp(9px,2.55vw,12px)] leading-snug sm:text-sm">
                <colgroup>
                  <col className="w-[13%]" />
                  <col className="w-[17%]" />
                  <col className="w-[23%]" />
                  <col className="w-[11%]" />
                  <col className="w-[20%]" />
                  <col className="w-[16%]" />
                </colgroup>
                <thead>
                  <tr className="bg-ink text-ink-foreground">
                    <th scope="col" className="break-words px-1 py-2 font-bold sm:px-3 sm:py-4 [overflow-wrap:anywhere]">اليوم</th>
                    <th scope="col" className="break-words px-1 py-2 text-center font-bold sm:px-3 sm:py-4 [overflow-wrap:anywhere]">الموعد</th>
                    <th scope="col" className="break-words px-1 py-2 font-bold sm:px-3 sm:py-4 [overflow-wrap:anywhere]">اسم المادة</th>
                    <th scope="col" className="break-words px-1 py-2 text-center font-bold sm:px-3 sm:py-4 [overflow-wrap:anywhere]">النوع</th>
                    <th scope="col" className="break-words px-1 py-2 font-bold sm:px-3 sm:py-4 [overflow-wrap:anywhere]">اسم الدكتور</th>
                    <th scope="col" className="break-words px-1 py-2 font-bold sm:px-3 sm:py-4 [overflow-wrap:anywhere]">القاعة والمكان</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => {
                    const theoretical = item.lecture_type === "theoretical";
                    return (
                      <tr key={item.id} className={theoretical ? "border-b border-green-300/60 bg-green-100 text-slate-900" : "border-b border-red-300/60 bg-red-100 text-slate-900"}>
                        <td className="px-1 py-2 text-center align-middle sm:px-3 sm:py-4 [overflow-wrap:anywhere]">
                          <span className="inline-flex max-w-full justify-center rounded-md bg-blue-700 px-1 py-1 font-bold text-white sm:rounded-lg sm:px-3 sm:py-2">{days[item.day_of_week] ?? "—"}</span>
                        </td>
                        <td className="px-1 py-2 text-center align-middle font-semibold tabular-nums sm:px-3 sm:py-4">
                          <span className="block text-[0.78em] text-slate-600">من</span>
                          <span className="block whitespace-nowrap">{formatTime(item.start_time)}</span>
                          <span className="block text-[0.78em] text-slate-600">إلى</span>
                          <span className="block whitespace-nowrap">{formatTime(item.end_time)}</span>
                        </td>
                        <td className="px-1 py-2 align-middle font-bold sm:px-3 sm:py-4 [overflow-wrap:anywhere]">{item.subject_name}</td>
                        <td className="px-1 py-2 text-center align-middle sm:px-3 sm:py-4 [overflow-wrap:anywhere]"><span className="inline-block rounded bg-white/80 px-1 py-1 font-semibold sm:rounded-full sm:px-3">{theoretical ? "نظري" : "عملي"}</span></td>
                        <td className="px-1 py-2 align-middle sm:px-3 sm:py-4 [overflow-wrap:anywhere]">{item.instructor_name || "—"}</td>
                        <td className="px-1 py-2 align-middle sm:px-3 sm:py-4 [overflow-wrap:anywhere]">
                          <span className="block"><span className="text-[0.78em] text-slate-600">القاعة: </span>{item.room || "—"}</span>
                          <span className="mt-1 block"><span className="text-[0.78em] text-slate-600">المكان: </span>{item.location || "—"}</span>
                          {/* On the left side of the lecture's row (the last column), not beside the subject. */}
                          {lectureVideos[item.id] && (
                            <button
                              type="button"
                              onClick={() => setWatching(item)}
                              aria-label={`مشاهدة الفيديو: ${item.subject_name}`}
                              // Phones: the left column is narrow, so the icon sits above the words (never split mid-word).
                              className="mr-auto mt-1.5 flex min-h-8 w-full max-w-[11rem] flex-col items-center justify-center gap-0.5 rounded-lg bg-primary px-1 py-1 text-[0.92em] font-bold leading-tight text-primary-foreground shadow-sm transition [overflow-wrap:normal] hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary sm:flex-row sm:gap-1 sm:rounded-full sm:px-3"
                            >
                              <Play className="size-3 shrink-0 fill-current sm:size-3.5" aria-hidden="true" />
                              <span className="text-center">مشاهدة الفيديو</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm font-semibold text-muted-foreground">
          <SignSlotButton text={SCHEDULE_VIDEO_TEXT} label="شرح جدول المحاضرات" variant="watch" />
          <span>شرح جدول المحاضرات بلغة الإشارة</span>
        </div>
        <p className="mt-4 text-xs leading-6 text-muted-foreground">يتم ترتيب المحاضرات تلقائيًا حسب اليوم ووقت البداية. الجدول يتحدث تلقائيًا عند نشر تعديل جديد من الإدارة.</p>
      </section>
      {watching && lectureVideos[watching.id] && (
        <SignVideoViewer
          eyebrow="فيديو المحاضرة"
          heading={watching.subject_name}
          videos={[{
            key: lectureVideoKey(watching.id),
            title: `${departments.find((item) => item.slug === watching.dept_slug)?.name ?? ""} – ${years[watching.year_index] ?? ""} – ${watching.lecture_type === "theoretical" ? "نظري" : "عملي"}`,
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
