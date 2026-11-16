import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { BookMarked, Download, Eye, FileText, Search, StickyNote } from "lucide-react";
import heroImg from "@/assets/library.jpg";
import { Input } from "@/components/ui/input";
import { PageHero } from "@/components/site/PageHero";
import { departments, libraryItems as fallbackLibraryItems, years } from "@/lib/site-data";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";

type LibraryRow = {
  id: string;
  title: string;
  dept: string;
  study_year: string;
  item_type: string;
  format: string;
  file_path: string | null;
  file_name: string | null;
};
type LibraryDisplayItem = {
  id: string;
  title: string;
  dept: string;
  year: string;
  type: "محاضرة" | "ملخص" | "مرجع";
  format: string;
  file_path: string | null;
  file_name: string | null;
};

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
  const [items, setItems] = useState<LibraryDisplayItem[]>(
    fallbackLibraryItems.map((item) => ({ ...item, file_path: null, file_name: null })),
  );
  const [loading, setLoading] = useState(true);
  const [activePdf, setActivePdf] = useState<LibraryDisplayItem | null>(null);

  useEffect(() => {
    if (!activePdf) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActivePdf(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePdf]);

  useEffect(() => {
    let live = true;
    supabase.from("library_items")
      .select("id,title,dept,study_year,item_type,format,file_path,file_name")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!live) return;
        if (error) {
          console.error("Library load failed", error);
        } else if (data?.length) {
          setItems((data as LibraryRow[]).map((item) => ({
            id: item.id,
            title: item.title,
            dept: item.dept,
            year: item.study_year,
            type: item.item_type === "ملخص" || item.item_type === "مرجع" ? item.item_type : "محاضرة",
            format: item.format || "PDF",
            file_path: item.file_path,
            file_name: item.file_name,
          })));
        }
        setLoading(false);
      });
    return () => { live = false; };
  }, []);

  const list = useMemo(
    () => items.filter((item) =>
      (dept === "الكل" || item.dept === dept) &&
      (year === "الكل" || item.year === year) &&
      (!q || item.title.includes(q) || item.dept.includes(q))
    ),
    [q, dept, year, items],
  );

  const chip = (value: string, current: string, setValue: (value: string) => void, id: string) => (
    <button key={value} type="button" aria-pressed={current === value} onClick={() => setValue(value)} className={`relative rounded-full px-4 py-2 text-sm font-medium transition ${current === value ? "text-gold-foreground" : "bg-secondary text-secondary-foreground hover:bg-accent"}`}>
      {current === value && <motion.span layoutId={`chip-${id}`} className="absolute inset-0 rounded-full bg-gradient-gold" />}
      <span className="relative">{value}</span>
    </button>
  );

  return (
    <>
      <PageHero image={heroImg} eyebrow="المكتبة" title="المكتبة التعليمية والمواد الدراسية" subtitle="محاضرات وملخصات ومراجع بصيغة PDF وWord، مصنفة حسب القسم والفرقة." />
      <section className="mx-auto max-w-7xl px-4 py-16">
        <div className="relative z-10 -mt-28 rounded-3xl border border-border bg-card p-6 shadow-lift">
          <div className="relative">
            <Search className="absolute right-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="ابحث عن محاضرة أو مادة..." className="h-14 rounded-2xl pr-12 text-base" />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">{["الكل", ...departments.map((department) => department.name)].map((value) => chip(value, dept, setDept, "dept"))}</div>
          <div className="mt-3 flex flex-wrap gap-2">{["الكل", ...years].map((value) => chip(value, year, setYear, "year"))}</div>
        </div>

        <motion.div layout className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <AnimatePresence mode="popLayout">
            {list.map((item) => {
              const Icon = icons[item.type];
              const isPdf = item.format.toLowerCase().includes("pdf")
                || Boolean(item.file_name?.toLowerCase().endsWith(".pdf"))
                || Boolean(item.file_path?.toLowerCase().endsWith(".pdf"));
              return (
                <motion.article key={item.id} layout initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} whileHover={{ y: -8 }}
                  className="flex flex-col rounded-3xl border border-border bg-card p-6 shadow-soft hover:shadow-lift">
                  <div className="flex items-center justify-between">
                    <span className="grid size-12 place-items-center rounded-xl bg-gradient-sea text-primary-foreground"><Icon className="size-6" /></span>
                    <span className="rounded-full bg-terracotta/15 px-3 py-1 text-xs font-bold text-terracotta">{item.format}</span>
                  </div>
                  <h3 className="mt-4 flex-1 font-bold text-primary">{item.title}</h3>
                  <p className="mt-2 text-xs text-muted-foreground">{item.dept} · {item.year} · {item.type}</p>
                  {item.file_path ? (
                    <div className="mt-5 flex gap-2">
                      {isPdf ? (
                        <button type="button" onClick={() => setActivePdf(item)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-border px-3 py-2 text-sm font-semibold text-foreground transition hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"><Eye className="size-4" /> عرض</button>
                      ) : (
                        <a href={mediaUrl("documents", item.file_path)} target="_blank" rel="noreferrer" className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-border px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted"><Eye className="size-4" /> عرض</a>
                      )}
                      <a href={mediaUrl("documents", item.file_path, { download: item.file_name || item.title })} className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"><Download className="size-4" /> تنزيل</a>
                    </div>
                  ) : (
                    <p className="mt-5 rounded-lg bg-muted px-3 py-2 text-center text-xs text-muted-foreground">لم يرفع الملف بعد</p>
                  )}
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>
        {loading && <p className="mt-8 text-center text-sm text-muted-foreground">جارٍ تحميل ملفات المكتبة...</p>}
        {list.length === 0 && <p className="mt-10 text-center text-muted-foreground">لا توجد نتائج.</p>}
      </section>

      {activePdf?.file_path && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-2 sm:p-5"
          role="presentation"
          onClick={() => setActivePdf(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`عرض ملف PDF: ${activePdf.title}`}
            className="flex max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-border bg-background p-3 shadow-2xl sm:p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="min-w-0 truncate text-lg font-bold text-foreground">{activePdf.title}</h2>
              <button type="button" onClick={() => setActivePdf(null)} aria-label="إغلاق عارض PDF" className="shrink-0 rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground transition hover:bg-muted">إغلاق ✕</button>
            </div>
            <iframe
              key={activePdf.id}
              src={mediaUrl("documents", activePdf.file_path) + "#toolbar=1&navpanes=1&scrollbar=1&view=FitH"}
              title={`عارض PDF - ${activePdf.title}`}
              className="h-[78vh] min-h-[420px] w-full rounded-xl border border-border bg-muted"
            />
          </section>
        </div>
      )}
    </>
  );
}
