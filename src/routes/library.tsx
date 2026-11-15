import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { BookMarked, Download, Eye, FileText, Search, StickyNote } from "lucide-react";
import heroImg from "@/assets/library.jpg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHero } from "@/components/site/PageHero";
import { departments, libraryItems, years } from "@/lib/site-data";

export const Route = createFileRoute("/library")({
  head: () => ({
    meta: [
      { title: "المكتبة التعليمية | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "محاضرات وملخصات ومراجع مصنفة حسب القسم والفرقة، مع البحث والتنزيل والعرض داخل الموقع." },
      { property: "og:title", content: "المكتبة التعليمية – كلية التربية النوعية" },
      { property: "og:description", content: "محاضرات وملخصات ومراجع لكل الأقسام والفرق." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LibraryPage,
});

const icons = { محاضرة: FileText, ملخص: StickyNote, مرجع: BookMarked } as const;

function LibraryPage() {
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("الكل");
  const [year, setYear] = useState("الكل");
  const list = useMemo(
    () => libraryItems.filter((l) => (dept === "الكل" || l.dept === dept) && (year === "الكل" || l.year === year) && (!q || l.title.includes(q) || l.dept.includes(q))),
    [q, dept, year],
  );
  const chip = (v: string, cur: string, set: (s: string) => void) => (
    <button key={v} onClick={() => set(v)} className={`relative rounded-full px-4 py-2 text-sm font-medium transition ${cur === v ? "text-gold-foreground" : "bg-secondary text-secondary-foreground hover:bg-accent"}`}>
      {cur === v && <motion.span layoutId={`chip-${set === setDept ? "d" : "y"}`} className="absolute inset-0 rounded-full bg-gradient-gold" />}
      <span className="relative">{v}</span>
    </button>
  );
  return (
    <>
      <PageHero image={heroImg} eyebrow="المكتبة" title="المكتبة التعليمية والمواد الدراسية" subtitle="محاضرات وملخصات ومراجع بصيغة PDF وWord، مصنفة حسب القسم والفرقة." />
      <section className="mx-auto max-w-7xl px-4 py-16">
        <div className="relative z-10 -mt-28 rounded-3xl border border-border bg-card p-6 shadow-lift">
          <div className="relative">
            <Search className="absolute right-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن محاضرة أو مادة..." className="h-14 rounded-2xl pr-12 text-base" />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">{["الكل", ...departments.map((d) => d.name)].map((v) => chip(v, dept, setDept))}</div>
          <div className="mt-3 flex flex-wrap gap-2">{["الكل", ...years].map((v) => chip(v, year, setYear))}</div>
        </div>

        <motion.div layout className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <AnimatePresence mode="popLayout">
            {list.map((l) => {
              const Icon = icons[l.type];
              return (
                <motion.article key={l.id} layout initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} whileHover={{ y: -8 }}
                  className="flex flex-col rounded-3xl border border-border bg-card p-6 shadow-soft hover:shadow-lift">
                  <div className="flex items-center justify-between">
                    <span className="grid size-12 place-items-center rounded-xl bg-gradient-sea text-primary-foreground"><Icon className="size-6" /></span>
                    <span className="rounded-full bg-terracotta/15 px-3 py-1 text-xs font-bold text-terracotta">{l.format}</span>
                  </div>
                  <h3 className="mt-4 flex-1 font-bold text-primary">{l.title}</h3>
                  <p className="mt-2 text-xs text-muted-foreground">{l.dept} · {l.year} · {l.type}</p>
                  <div className="mt-5 flex gap-2">
                    <Button variant="outline" size="sm" className="flex-1 rounded-full" onClick={() => toast("سيتاح العرض بعد رفع الملف من لوحة الإدارة")}><Eye /> عرض</Button>
                    <Button variant="gold" size="sm" className="flex-1 rounded-full" onClick={() => toast("سيتاح التنزيل بعد رفع الملف من لوحة الإدارة")}><Download /> تنزيل</Button>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>
        {list.length === 0 && <p className="mt-10 text-center text-muted-foreground">لا توجد نتائج.</p>}
      </section>
    </>
  );
}
