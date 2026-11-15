import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarClock, FileDown, FileText, Megaphone } from "lucide-react";
import heroImg from "@/assets/dept-edu.jpg";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHero } from "@/components/site/PageHero";
import { Reveal } from "@/components/site/Reveal";
import { departments, news, schedules, years } from "@/lib/site-data";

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
  const list = useMemo(
    () => schedules.filter((s) => (dept === "all" || s.dept === dept) && (year === "all" || s.year === year) && (kind === "all" || s.kind === kind)),
    [dept, year, kind],
  );
  return (
    <>
      <PageHero image={heroImg} eyebrow="الجداول" title="الجداول الدراسية والامتحانات" subtitle="ابحث عن جدولك حسب القسم والفرقة ونزّله بصيغة PDF." />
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
                <button key={k} onClick={() => setKind(k)} className={`relative h-12 flex-1 rounded-xl border border-border text-sm font-semibold transition ${kind === k ? "text-primary-foreground" : "text-foreground hover:bg-secondary"}`}>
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
              {list.map((s) => (
                <motion.div key={s.id} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.3 }}
                  className="group flex items-center gap-4 rounded-2xl border border-border bg-card p-5 shadow-soft transition-shadow hover:shadow-lift">
                  <span className={`grid size-14 shrink-0 place-items-center rounded-xl ${s.kind === "امتحانات" ? "bg-terracotta" : "bg-gradient-sea"} text-primary-foreground transition-transform group-hover:rotate-6`}>
                    {s.kind === "امتحانات" ? <CalendarClock /> : <FileText />}
                  </span>
                  <div className="flex-1">
                    <h3 className="font-bold text-primary">جدول {s.kind}</h3>
                    <p className="text-sm text-muted-foreground">{s.dept} · {s.year}</p>
                  </div>
                  <Button size="icon" variant="gold" className="rounded-full" aria-label="تنزيل PDF" onClick={() => toast("لم يُرفع ملف هذا الجدول بعد — سيتاح فور نشره من الإدارة")}>
                    <FileDown />
                  </Button>
                </motion.div>
              ))}
            </AnimatePresence>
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
