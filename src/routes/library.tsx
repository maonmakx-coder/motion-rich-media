import { VideoFrame } from "@/components/site/VideoFrame";
import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { BookMarked, Download, Eye, FileText, Play, Search, StickyNote } from "lucide-react";
import heroImg from "@/assets/library.jpg";
import { Input } from "@/components/ui/input";
import { PageHero } from "@/components/site/PageHero";
import { departments, years } from "@/lib/site-data";
import { StudentScopeGate } from "@/components/site/StudentScopeGate";
import { departmentName, studyYearLabel, useStudentScope } from "@/hooks/use-student-scope";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { LIBRARY_LECTURE_VIDEO_PREFIX, videosById } from "@/lib/content-videos";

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
  staticData: { sitemap: true },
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

function isPdf(item: LibraryDisplayItem) {
  return item.format.toLowerCase().includes("pdf")
    || /\.pdf$/i.test(item.file_name ?? "")
    || /\.pdf$/i.test(item.file_path ?? "");
}

function LibraryPage() {
  const { scope, reload } = useStudentScope();
  const isAdmin = scope.state === "admin";
  const showContent = scope.state === "ready" || isAdmin;
  const [q, setQ] = useState("");
  // Only the administrator picks a department / year; a student sees their own (from the account).
  const [adminDept, setAdminDept] = useState("");
  const [adminYear, setAdminYear] = useState("");
  const dept = scope.state === "ready" ? departmentName(scope.department) : adminDept;
  const year = scope.state === "ready" ? studyYearLabel(scope.studyYear) : adminYear;
  const [items, setItems] = useState<LibraryDisplayItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewItem, setPreviewItem] = useState<LibraryDisplayItem | null>(null);
  // «فيديو المحاضرة» (MP4) saved with each subject in «ملفات المكتبة التعليمية».
  const [lectureVideos, setLectureVideos] = useState<Record<string, SignVideoRow>>({});
  const [lectureItem, setLectureItem] = useState<LibraryDisplayItem | null>(null);

  useEffect(() => {
    let live = true;
    getPublicSiteData()
      .then((data) => {
        if (!live) return;
        setLectureVideos(videosById(data.videos, LIBRARY_LECTURE_VIDEO_PREFIX));
      })
      .catch((error) => console.error("Library videos could not be loaded", error));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!showContent) return;
    let live = true;
    setLoading(true);
    // The database returns only the signed-in student's department and year (RLS).
    let query = supabase.from("library_items").select("id,title,dept,study_year,item_type,format,file_path,file_name");
    if (scope.state === "ready") query = query.eq("dept", departmentName(scope.department)).eq("study_year", studyYearLabel(scope.studyYear));
    query
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!live) return;
        if (error) {
          console.error("Library load failed", error);
        } else {
          // What the database holds, even when it is empty (files deleted from «المسؤول» stay deleted).
          setItems(((data ?? []) as LibraryRow[]).map((item) => ({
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
  }, [showContent, scope]);

  const list = useMemo(
    () => items.filter((item) =>
      (!dept || item.dept === dept) &&
      (!year || item.year === year) &&
      (!q || item.title.includes(q) || item.dept.includes(q))
    ),
    [q, dept, year, items],
  );

  return (
    <>
      <PageHero image={heroImg} eyebrow="المكتبة" title="المكتبة التعليمية والمواد الدراسية" subtitle="محاضرات وملخصات ومراجع بصيغة PDF وWord، مصنفة حسب القسم والفرقة." />
      {/* No «شاهد الترجمة الإشارية» buttons on the library page. */}
      <section data-no-sign-buttons="" className="mx-auto max-w-7xl px-4 py-16">
        {!showContent && <div className="relative z-10 -mt-28"><StudentScopeGate scope={scope} onSaved={reload} /></div>}
        {showContent && (
        <>
        <div className="relative z-10 -mt-28 rounded-3xl border border-border bg-card p-6 shadow-lift">
          <p className="mb-3 text-sm font-bold text-primary" data-library-scope="">
            {scope.state === "ready" ? `مكتبة ${dept} – ${year}` : "كل ملفات المكتبة (عرض المسؤول)"}
          </p>
          <div className="relative">
            <Search className="absolute right-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="ابحث عن محاضرة أو مادة..." className="h-14 rounded-2xl pr-12 text-base" />
          </div>
          {isAdmin && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2" data-admin-scope="">
              <select value={adminDept} onChange={(event) => setAdminDept(event.target.value)} aria-label="القسم" className="h-10 rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">كل الأقسام</option>
                {departments.map((item) => <option key={item.slug} value={item.name}>{item.name}</option>)}
              </select>
              <select value={adminYear} onChange={(event) => setAdminYear(event.target.value)} aria-label="الفرقة الدراسية" className="h-10 rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">كل الفرق</option>
                {years.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
          )}
        </div>

        <motion.div layout className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <AnimatePresence mode="popLayout">
            {list.map((item) => {
              const Icon = icons[item.type];
              return (
                <motion.article key={item.id} layout initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} whileHover={{ y: -8 }}
                  className="flex flex-col rounded-3xl border border-border bg-card p-6 shadow-soft hover:shadow-lift">
                  <div className="flex items-center justify-between">
                    <span className="grid size-12 place-items-center rounded-xl bg-gradient-sea text-primary-foreground"><Icon className="size-6" /></span>
                    <span className="rounded-full bg-terracotta/15 px-3 py-1 text-xs font-bold text-terracotta">{item.format}</span>
                  </div>
                  <h3 className="mt-4 flex-1 font-bold text-primary">{item.title}</h3>
                  <p className="mt-2 text-xs text-muted-foreground">{item.dept} · {item.year} · {item.type}</p>
                  {lectureVideos[item.id] && (
                    <button type="button" onClick={() => setLectureItem(item)} aria-label={`مشاهدة فيديو المحاضرة: ${item.title}`} className="mt-5 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full bg-gradient-sea px-3 py-2 text-sm font-bold text-primary-foreground shadow-sm transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                      <Play className="size-4 fill-current" aria-hidden="true" /> مشاهدة فيديو المحاضرة
                    </button>
                  )}
                  {item.file_path ? (
                    <>
                    <div className={`${lectureVideos[item.id] ? "mt-2" : "mt-5"} flex gap-2`}>
                      {isPdf(item) ? (
                        <button type="button" onClick={() => setPreviewItem(item)} aria-label={`عرض ملف ${item.title} داخل الموقع`} className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-border px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted">
                          <Eye className="size-4" /> عرض
                        </button>
                      ) : (
                        <a href={mediaUrl("documents", item.file_path)} target="_blank" rel="noreferrer" className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-border px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted"><Eye className="size-4" /> عرض</a>
                      )}
                      <a href={mediaUrl("documents", item.file_path, { download: item.file_name || item.title })} className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"><Download className="size-4" /> تنزيل</a>
                    </div>
                    </>
                  ) : (
                    <p className="mt-5 rounded-lg bg-muted px-3 py-2 text-center text-xs text-muted-foreground">لم يرفع الملف بعد</p>
                  )}
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>
        {loading && <p className="mt-8 text-center text-sm text-muted-foreground">جارٍ تحميل ملفات المكتبة...</p>}
        {!loading && list.length === 0 && <p className="mt-10 text-center text-muted-foreground">{q ? "لا توجد نتائج." : "لا توجد ملفات بعد في مكتبتك."}</p>}
        </>
        )}
      </section>
      <Dialog open={Boolean(lectureItem)} onOpenChange={(open) => { if (!open) setLectureItem(null); }}>
        <DialogContent className="w-[96vw] max-w-6xl gap-3 p-4 sm:rounded-2xl">
          <DialogHeader className="pr-8 text-right">
            <DialogTitle>فيديو المحاضرة: {lectureItem?.title}</DialogTitle>
            <DialogDescription>{lectureItem ? `${lectureItem.dept} · ${lectureItem.year}` : ""}</DialogDescription>
          </DialogHeader>
          {lectureItem && lectureVideos[lectureItem.id] && (
            <>
              <VideoFrame
                key={lectureItem.id}
                src={mediaUrl("sign-videos", (lectureVideos[lectureItem.id]!.video_path ?? ""))}
                controls
                autoPlay
                playsInline
                preload="metadata"
                aria-label={`فيديو المحاضرة: ${lectureItem.title}`}
                maxHeight="min(78vh, calc(100dvh - 11rem))"
                className="rounded-lg"
              />
              <a href={mediaUrl("sign-videos", (lectureVideos[lectureItem.id]!.video_path ?? ""), { download: lectureVideos[lectureItem.id]!.file_name || `${lectureItem.title}.mp4` })} className="inline-flex w-fit items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
                <Download className="size-4" /> تحميل الفيديو
              </a>
            </>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(previewItem)} onOpenChange={(open) => { if (!open) setPreviewItem(null); }}>
        <DialogContent className="flex h-[92vh] max-h-[92vh] w-[96vw] max-w-6xl flex-col gap-3 p-4 sm:rounded-2xl">
          <DialogHeader className="shrink-0 pr-8 text-right">
            <DialogTitle>{previewItem?.title ?? "عرض الملف"}</DialogTitle>
            <DialogDescription>استخدم شريط أدوات PDF للتكبير والتصغير والتنقل بين الصفحات.</DialogDescription>
          </DialogHeader>
          {previewItem && previewItem.file_path && (
            <iframe
              key={previewItem.id}
              src={`${mediaUrl("documents", previewItem.file_path)}#toolbar=1&navpanes=1&scrollbar=1&view=FitH`}
              title={`معاينة ملف PDF: ${previewItem.title}`}
              className="min-h-0 w-full flex-1 rounded-lg border border-border bg-white"
              loading="lazy"
              allow="fullscreen"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
