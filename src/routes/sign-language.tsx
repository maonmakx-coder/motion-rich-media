import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { BookOpen, Hand, Play } from "lucide-react";
import { getPublicSiteData } from "@/lib/site.functions";
import { mediaUrl } from "@/lib/media";
import { SIGN_LIBRARY_PREFIX } from "@/lib/sign-pages";
import { SIGN_CONTENT_GROUP } from "@/lib/sign-links-client";
import { SignLanguageButton } from "@/components/site/SignLanguageButton";
import { SignVideoViewer } from "@/components/site/SignVideoViewer";

type Item = { key: string; title: string; category: string; description: string; videoPath: string; thumbnailPath: string | null };

export const Route = createFileRoute("/sign-language")({
  staticData: { sitemap: true },
  component: SignLanguagePage,
  head: () => ({ meta: [{ title: "لغة الإشارة | كلية التربية النوعية" }] }),
});

/**
 * Sign-language content for everyone: the content the administrator published from «المسؤول»,
 * each with its «لغة الإشارة» video. Adding, editing and deleting are only in «المسؤول».
 */
function SignLanguagePage() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const [open, setOpen] = useState<Item | null>(null);

  useEffect(() => {
    let live = true;
    getPublicSiteData()
      .then((data) => {
        if (!live) return;
        const published = Object.entries(data.videos)
          .filter(([key, row]) => key.startsWith(SIGN_LIBRARY_PREFIX) && row.page === SIGN_CONTENT_GROUP && row.video_path)
          .map(([key, row]) => ({ key, title: row.label, category: row.lesson || "عام", description: row.description ?? "", videoPath: row.video_path!, thumbnailPath: row.thumbnail_path }))
          .sort((a, b) => a.title.localeCompare(b.title, "ar"));
        setItems(published);
      })
      .catch((error) => {
        console.error("Sign-language content could not be loaded", error);
        if (live) setFailed(true);
      })
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, []);

  const categories = useMemo(() => [...new Set(items.map((item) => item.category))], [items]);
  const shown = category ? items.filter((item) => item.category === category) : items;

  return (
    <section dir="rtl" className="min-h-screen bg-background py-12">
      <div className="mx-auto max-w-6xl px-4">
        <header className="mb-8 rounded-3xl bg-gradient-to-l from-primary to-primary/80 p-8 text-primary-foreground">
          <div className="flex items-center gap-4">
            <span className="grid size-16 place-items-center rounded-2xl bg-white/15"><Hand className="size-9" /></span>
            <div>
              <p className="text-sm opacity-80">التعلم المرئي والتواصل</p>
              <h1 className="text-3xl font-bold">لغة الإشارة</h1>
              <p className="mt-2 opacity-80">دروس وإشارات ومواد تعليمية منظمة</p>
            </div>
          </div>
        </header>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold">المحتوى التعليمي</h2>
          <span className="text-sm text-muted-foreground">{shown.length} عنصر</span>
        </div>

        {categories.length > 1 && (
          <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="التصنيفات">
            {[null, ...categories].map((name) => (
              <button
                key={name ?? "all"}
                type="button"
                aria-pressed={category === name}
                onClick={() => setCategory(name)}
                className={category === name ? "rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground" : "rounded-full border border-border px-4 py-2 text-sm text-foreground hover:bg-muted"}
              >
                {name ?? "الكل"}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <p className="text-muted-foreground">جارٍ تحميل المحتوى...</p>
        ) : failed ? (
          <p role="status" className="rounded-lg bg-muted p-3">تعذر تحميل المحتوى. حاول مرة أخرى بعد قليل.</p>
        ) : shown.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-12 text-center text-muted-foreground">
            <BookOpen className="mx-auto mb-3 size-10" />
            سيتم نشر الدروس والمواد التعليمية هنا قريبًا.
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((item) => (
              <article key={item.key} className="flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm">
                <button type="button" onClick={() => setOpen(item)} aria-label={`مشاهدة فيديو لغة الإشارة: ${item.title}`} className="group relative block w-full bg-muted">
                  {item.thumbnailPath ? (
                    <img src={mediaUrl("site-media", item.thumbnailPath)} alt="" loading="lazy" className="h-52 w-full object-cover" />
                  ) : (
                    <span className="grid h-52 w-full place-items-center bg-primary/10 text-primary"><Hand className="size-12" /></span>
                  )}
                  <span className="absolute inset-0 grid place-items-center bg-black/10 transition group-hover:bg-black/20">
                    <span className="grid size-14 place-items-center rounded-full bg-gold text-gold-foreground shadow-xl"><Play className="size-6 translate-x-0.5 fill-current" /></span>
                  </span>
                </button>
                <div className="flex flex-1 flex-col p-5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">{item.category}</span>
                    <SignLanguageButton label={`شرح «${item.title}»`} onClick={() => setOpen(item)} />
                  </div>
                  <h3 className="text-lg font-bold">{item.title}</h3>
                  {item.description && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{item.description}</p>}
                  <div className="mt-auto pt-4">
                    <button type="button" onClick={() => setOpen(item)} aria-label={`مشاهدة الفيديو: ${item.title}`} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                      <Play className="size-4 fill-current" aria-hidden="true" /> مشاهدة الفيديو
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {open && (
        <SignVideoViewer
          heading={open.title}
          videos={[{ key: open.key, title: open.title, videoPath: open.videoPath, thumbnailPath: open.thumbnailPath }]}
          initialKey={open.key}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
