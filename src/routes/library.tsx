import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { BookMarked, Download, Eye, FileText, Hand, Play, Search, StickyNote } from "lucide-react";
import heroImg from "@/assets/library.jpg";
import { Input } from "@/components/ui/input";
import { PageHero } from "@/components/site/PageHero";
import { departments, libraryItems as fallbackLibraryItems, years } from "@/lib/site-data";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";
import { IconTutorialButton } from "@/components/site/IconTutorialButton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SignVideoViewer } from "@/components/site/SignVideoViewer";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { LIBRARY_LECTURE_VIDEO_PREFIX, LIBRARY_VIDEO_PREFIX, libraryVideoKey, videosById } from "@/lib/content-videos";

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
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("الكل");
  const [year, setYear] = useState("الكل");
  const [items, setItems] = useState<LibraryDisplayItem[]>(
    fallbackLibraryItems.map((item) => ({ ...item, file_path: null, file_name: null })),
  );
  const [loading, setLoading] = useState(true);
  const [previewItem, setPreviewItem] = useState<LibraryDisplayItem | null>(null);
  // Sign-language videos saved for library subjects (separate from the PDF / Word files).
  const [signVideos, setSignVideos] = useState<Record<string, SignVideoRow>>({});
  const [watching, setWatching] = useState<LibraryDisplayItem | null>(null);
  // «فيديو المحاضرة» (MP4) saved with each subject in «ملفات المكتبة التعليمية».
  const [lectureVideos, setLectureVideos] = useState<Record<string, SignVideoRow>>({});
  const [lectureItem, setLectureItem] = useState<LibraryDisplayItem | null>(null);

  useEffect(() => {
    let live = true;
    getPublicSiteData()
      .then((data) => {
        if (!live) return;
        setSignVideos(videosById(data.videos, LIBRARY_VIDEO_PREFIX));
        setLectureVideos(videosById(data.videos, LIBRARY_LECTURE_VIDEO_PREFIX));
      })
      .catch((error) => console.error("Library videos could not be loaded", error));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    supabase.from("library_items")
      .select("id,title,dept,study_year,item_type,format,file_path,file_name")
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
            <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="ابحث عن محاضرة أو مادة..." className="h-14 rounded-2xl pr-12 pl-14 text-base" />
            <IconTutorialButton tutorialId="library.search" label="البحث داخل المكتبة" className="absolute left-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-primary" />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {["الكل", ...departments.map((department) => department.name)].map((value) => chip(value, dept, setDept, "dept"))}
            <IconTutorialButton tutorialId="library.department-filter" label="تصفية المكتبة حسب القسم" />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {["الكل", ...years].map((value) => chip(value, year, setYear, "year"))}
            <IconTutorialButton tutorialId="library.year-filter" label="تصفية المكتبة حسب الفرقة الدراسية" />
          </div>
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
                    <div className="mt-2 flex justify-end gap-2">
                      <IconTutorialButton tutorialId="library.preview" label="عرض الملف داخل الموقع" />
                      <IconTutorialButton tutorialId="library.download" label="تنزيل الملف" />
                    </div>
                    </>
                  ) : (
                    <p className="mt-5 rounded-lg bg-muted px-3 py-2 text-center text-xs text-muted-foreground">لم يرفع الملف بعد</p>
                  )}
                  {signVideos[item.id] && (
                    <button type="button" onClick={() => setWatching(item)} aria-label={`مشاهدة الفيديو: شرح ${item.title} بلغة الإشارة`} className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full bg-gold px-3 py-2 text-sm font-bold text-gold-foreground shadow-sm transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                      <Hand className="size-4" aria-hidden="true" /><Play className="size-3.5 fill-current" aria-hidden="true" /> مشاهدة الفيديو
                    </button>
                  )}
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>
        {loading && <p className="mt-8 text-center text-sm text-muted-foreground">جارٍ تحميل ملفات المكتبة...</p>}
        {list.length === 0 && <p className="mt-10 text-center text-muted-foreground">لا توجد نتائج.</p>}
      </section>
      {watching && signVideos[watching.id] && (
        <SignVideoViewer
          heading={`شرح «${watching.title}» بلغة الإشارة`}
          videos={[{ key: libraryVideoKey(watching.id), title: signVideos[watching.id]!.label, videoPath: signVideos[watching.id]!.video_path, thumbnailPath: signVideos[watching.id]!.thumbnail_path }]}
          initialKey={libraryVideoKey(watching.id)}
          onClose={() => setWatching(null)}
        />
      )}
      <Dialog open={Boolean(lectureItem)} onOpenChange={(open) => { if (!open) setLectureItem(null); }}>
        <DialogContent className="w-[96vw] max-w-3xl gap-3 p-4 sm:rounded-2xl">
          <DialogHeader className="pr-8 text-right">
            <DialogTitle>فيديو المحاضرة: {lectureItem?.title}</DialogTitle>
            <DialogDescription>{lectureItem ? `${lectureItem.dept} · ${lectureItem.year}` : ""}</DialogDescription>
          </DialogHeader>
          {lectureItem && lectureVideos[lectureItem.id] && (
            <>
              <video
                key={lectureItem.id}
                src={mediaUrl("sign-videos", (lectureVideos[lectureItem.id]!.video_path ?? ""))}
                controls
                autoPlay
                playsInline
                preload="metadata"
                aria-label={`فيديو المحاضرة: ${lectureItem.title}`}
                className="aspect-video max-h-[70vh] w-full rounded-lg bg-black object-contain"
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
