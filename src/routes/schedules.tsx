import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { CalendarClock, FileDown, FileText, Megaphone } from "lucide-react";
import heroImg from "@/assets/dept-edu.jpg";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHero } from "@/components/site/PageHero";
import { Reveal } from "@/components/site/Reveal";
import { departments, news, schedules, years } from "@/lib/site-data";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";

type ScheduleRow = {
  id: string;
  dept_slug: string;
  year_index: number;
  kind: "lectures" | "exams";
  file_path: string;
  file_name: string;
  notes: string;
  updated_at: string;
};

export const Route = createFileRoute("/schedules")({
  head: () => ({
    meta: [
      { title: "الجداول الدراسية والامتحانات | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "تنزيل جداول المحاضرات والامتحانات بصيغة PDF لجميع الأقسام والفرق الدراسية مع البحث حسب القسم والفرقة." },
      { property: "og:title", content: "الجداول الدراسية والامتحانات" },
      { property: "og:description", content: "جداول المحاضرات والامتحانات لجميع الأقسام والفرق." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SchedulesPage,
});

function SchedulesPage() {
  const [dept, setDept] = useState("all");
  const [year, setYear] = useState("all");
  const [kind, setKind] = useState<"all" | "محاضرات" | "امتحانات">("all");
  const [uploaded, setUploaded] = useState<ScheduleRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    supabase.from("schedule_files")
      .select("id,dept_slug,year_index,kind,file_path,file_name,notes,updated_at")
      .order("updated_at", { ascending: false })
      .then(({ data, error }) => {
        if (!live) return;
        if (error) console.error("Schedule files load failed", error);
        setUploaded((data ?? []) as ScheduleRow[]);
        setLoading(false);
      });
    return () => { live = false; };
  }, []);

  const list = useMemo(() => schedules
    .map((item) => {
      const department = departments.find((entry) => entry.name === item.dept);
      const yearIndex = years.indexOf(item.year);
      const dbKind = item.kind === "محاضرات" ? "lectures" : "exams";
      const file = uploaded.find((entry) =>
        entry.dept_slug === department?.slug &&
        entry.year_index === yearIndex &&
        entry.kind === dbKind
      );
      return { ...item, file_path: file?.file_path ?? null, file_name: file?.file_name ?? null, notes: file?.notes ?? "" };
    })
    .filter((item) =>
      (dept === "all" || item.dept === dept) &&
      (year === "all" || item.year === year) &&
      (kind === "all" || item.kind === kind)
    ), [dept, year, kind, uploaded]);

  return (
    <>
      <PageHero image={heroImg} eyebrow="الجداول" title="الجداول الدراسية والامتحانات" subtitle="ابحث عن جدولك حسب القسم والفرقة وافتح ملف PDF أو نزّله عند نشره من الإدارة." />
      <section className="mx-auto max-w-7xl px-4 py-16">
        <Reveal>
          <div className="-mt-28 relative z-10 grid gap-4 rounded-3xl border border-border bg-card p-6 shadow-lift md:grid-cols-4">
            <Select value={dept} onValueChange={setDept}>
              <SelectTrigger className="h-12 rounded-xl"><SelectValue placeholder="القسم" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الأقسام</SelectItem>
                {departments.filter((d) => d.slug !== "educational-psychological-sciences").map((d) => <SelectItem key={d.slug} value={d.name}>{d.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger className="h-12 rounded-xl"><SelectValue placeholder="الفرقة" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الفرق</SelectItem>
                {years.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="flex gap-2 md:col-span-2">
              {(["all", "محاضرات", "امتحانات"] as const).map((k) => (
                <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k} className={`relative h-12 flex-1 rounded-xl border border-border text-sm font-semibold transition ${kind === k ? "text-primary-foreground" : "text-foreground hover:bg-secondary"}`}>
                  {kind === k && <motion.span layoutId="kind" className="absolute inset-0 rounded-xl bg-gradient-sea" />}
                  <span className="relative">{k === "all" ? "الكل" : k}</span>
                </button>
              ))}
            </div>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-8 lg:grid-cols-3">
          <motion.div layout className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
            <AnimatePresence mode="popLayout">
              {list.map((item) => (
                <motion.div key={item.id} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.3 }}
                  className="group flex items-center gap-4 rounded-2xl border border-border bg-card p-5 shadow-soft transition-shadow hover:shadow-lift">
                  <span className={`grid size-14 shrink-0 place-items-center rounded-xl ${item.kind === "امتحانات" ? "bg-terracotta" : "bg-gradient-sea"} text-primary-foreground`}>
                    {item.kind === "امتحانات" ? <CalendarClock /> : <FileText />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-primary">جدول {item.kind}</h3>
                    <p className="text-sm text-muted-foreground">{item.dept} · {item.year}</p>
                    {item.notes && <p className="mt-1 text-xs text-muted-foreground">{item.notes}</p>}
                  </div>
                  {item.file_path ? (
                    <div className="flex shrink-0 flex-col gap-2">
                      <a href={mediaUrl("documents", item.file_path)} target="_blank" rel="noreferrer" aria-label="فتح ملف الجدول" className="grid size-10 place-items-center rounded-full border border-border text-foreground hover:bg-muted"><FileText className="size-4" /></a>
                      <a href={mediaUrl("documents", item.file_path, { download: item.file_name || "schedule.pdf" })} aria-label="تنزيل ملف الجدول" className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground hover:opacity-90"><FileDown className="size-4" /></a>
                    </div>
                  ) : (
                    <span className="shrink-0 rounded-lg bg-muted px-2 py-2 text-center text-[11px] text-muted-foreground">لم يرفع الملف بعد</span>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
            {loading && <p className="text-sm text-muted-foreground">جارٍ التحقق من الملفات المرفوعة...</p>}
            {list.length === 0 && <p className="text-muted-foreground">لا توجد جداول مطابقة.</p>}
          </motion.div>
          <Reveal from="left">
            <div className="sticky top-28 rounded-3xl bg-ink p-6 text-ink-foreground shadow-lift">
              <h3 className="flex items-center gap-2 text-xl font-bold"><Megaphone className="text-gold" /> تعديلات وإعلانات الجداول</h3>
              <ul className="mt-5 space-y-4">
                {news.filter((n) => n.tag === "امتحانات" || n.urgent).map((n) => (
                  <li key={n.id} className="rounded-2xl bg-ink-foreground/5 p-4">
                    <span className="font-semibold">{n.title}</span>
                    <p className="mt-1 text-sm text-ink-foreground/70">{n.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
