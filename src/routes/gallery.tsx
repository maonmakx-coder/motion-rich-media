import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";
import { IconTutorialButton } from "@/components/site/IconTutorialButton";

type GalleryImage = { id: string; image_path: string; caption: string; category: string; sort_order: number };

export const Route = createFileRoute("/gallery")({
  staticData: { sitemap: true },
  head: () => ({ meta: [{ title: "معرض صور الكلية | كلية التربية النوعية – جامعة الإسكندرية" }] }),
  component: GalleryPage,
});

function GalleryPage() {
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [active, setActive] = useState<GalleryImage | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    supabase.from("gallery_images").select("id,image_path,caption,category,sort_order").order("sort_order", { ascending: true }).then(({ data, error }) => {
      if (!live) return;
      if (error) console.error("Gallery load failed", error);
      setImages((data ?? []) as GalleryImage[]);
      setLoading(false);
    });
    return () => { live = false; };
  }, []);

  return (
    <section className="mx-auto min-h-[70vh] max-w-7xl px-4 py-16" dir="rtl">
      <p className="text-sm font-semibold text-gold">ذاكرة الكلية</p>
      <h1 className="mt-2 text-4xl font-bold text-foreground">معرض صور كلية التربية النوعية</h1>
      <div className="mt-3 flex items-center gap-2">
        <p className="max-w-3xl text-muted-foreground">صور المباني والأقسام والقاعات والمعامل والأنشطة الجامعية التي تعتمدها إدارة الكلية.</p>
        <IconTutorialButton tutorialId="gallery.open-photo" label="فتح صورة من المعرض" />
      </div>
      {loading ? <p className="mt-10 text-muted-foreground">جارٍ تحميل الصور...</p> : images.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">لم تُضف صور للمعرض بعد. يمكن للأدمن رفع الصور الأصلية من لوحة الإدارة.</p>
      ) : (
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((item) => (
            <button key={item.id} type="button" onClick={() => setActive(item)} className="group overflow-hidden rounded-2xl border border-border bg-card text-right shadow-soft">
              <img src={mediaUrl("site-media", item.image_path)} alt={item.caption || "صورة من الكلية"} loading="lazy" className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-105" />
              <span className="block p-4"><span className="font-bold text-foreground">{item.caption || "صورة من الكلية"}</span><span className="mt-1 block text-xs text-muted-foreground">{item.category}</span></span>
            </button>
          ))}
        </div>
      )}
      {active && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4" onClick={() => setActive(null)}>
        <div role="dialog" aria-modal="true" aria-label={active.caption || "صورة من الكلية"} className="max-h-[90vh] max-w-5xl" onClick={(event) => event.stopPropagation()}>
          <img src={mediaUrl("site-media", active.image_path)} alt={active.caption || "صورة من الكلية"} className="max-h-[82vh] max-w-full rounded-xl object-contain" />
          {active.caption && <p className="mt-3 text-center font-semibold text-white">{active.caption}</p>}
          <button type="button" onClick={() => setActive(null)} className="mt-3 rounded-lg bg-white px-4 py-2 text-sm font-bold text-black">إغلاق</button>
        </div>
      </div>}
    </section>
  );
}
