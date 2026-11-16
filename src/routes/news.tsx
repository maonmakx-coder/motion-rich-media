import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, CalendarDays, Megaphone } from "lucide-react";
import heroImg from "@/assets/graduation.jpg";
import newStudentsImg from "@/assets/new-students.jpg";
import artImg from "@/assets/dept-art.jpg";
import techImg from "@/assets/dept-tech.jpg";
import eduImg from "@/assets/dept-edu.jpg";
import musicImg from "@/assets/dept-music.jpg";
import { PageHero } from "@/components/site/PageHero";
import { Reveal } from "@/components/site/Reveal";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";

const fallbackImages = [newStudentsImg, artImg, techImg, eduImg, musicImg];

type NewsRow = {
  id: string;
  title: string;
  body: string;
  tag: string;
  published_on: string;
  urgent: boolean;
  published: boolean;
  image_path: string | null;
};

export const Route = createFileRoute("/news")({
  head: () => ({
    meta: [
      { title: "الأخبار والإعلانات | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "آخر أخبار وإعلانات وفعاليات كلية التربية النوعية بجامعة الإسكندرية." },
      { property: "og:title", content: "الأخبار والإعلانات – كلية التربية النوعية" },
      { property: "og:description", content: "آخر الأخبار والفعاليات والإعلانات الرسمية." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NewsPage,
});

function NewsPage() {
  const [items, setItems] = useState<NewsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const { data, error: queryError } = await supabase
      .from("news_items")
      .select("id,title,body,tag,published_on,urgent,published,image_path")
      .eq("published", true)
      .order("published_on", { ascending: false });
    if (queryError) throw queryError;
    setItems((data ?? []) as NewsRow[]);
  }, []);

  useEffect(() => {
    let live = true;
    refresh()
      .then(() => { if (live) setError(""); })
      .catch((loadError) => {
        console.error("Published news load failed", loadError);
        if (live) setError("تعذر تحميل الأخبار والإعلانات حاليًا. حدّث الصفحة وحاول مرة أخرى.");
      })
      .finally(() => { if (live) setLoading(false); });

    const channel = supabase
      .channel("published-news-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "news_items" }, () => {
        void refresh().catch((refreshError) => console.error("News feed refresh failed", refreshError));
      })
      .subscribe();

    return () => {
      live = false;
      void supabase.removeChannel(channel);
    };
  }, [refresh]);

  return (
    <>
      <PageHero image={heroImg} eyebrow="الأخبار" title="الأخبار والإعلانات" subtitle="تابع كل جديد في الكلية لحظة بلحظة." />
      <section className="mx-auto max-w-5xl space-y-10 px-4 py-20">
        {loading && <p className="rounded-2xl bg-card p-6 text-center text-muted-foreground">جارٍ تحميل الأخبار...</p>}
        {error && <p role="alert" className="rounded-2xl border border-border bg-card p-6 text-center text-destructive">{error}</p>}
        {!loading && !error && items.length === 0 && (
          <div className="rounded-2xl border border-border bg-card p-10 text-center">
            <Megaphone className="mx-auto size-10 text-gold" />
            <p className="mt-3 font-bold text-foreground">لا توجد أخبار منشورة حاليًا.</p>
          </div>
        )}
        {items.map((item, index) => (
          <Reveal key={item.id} from={index % 2 ? "left" : "right"}>
            <Link
              to="/news/$newsId"
              params={{ newsId: item.id }}
              aria-label={`فتح تفاصيل الخبر: ${item.title}`}
              className={`group grid overflow-hidden rounded-[2rem] border border-border bg-card shadow-soft transition-shadow hover:shadow-lift focus-visible:outline focus-visible:outline-4 focus-visible:outline-gold md:grid-cols-2 ${index % 2 ? "md:[direction:ltr]" : ""}`}
            >
              <div className="relative h-64 overflow-hidden md:h-full">
                <img
                  src={item.image_path ? mediaUrl("site-media", item.image_path) : fallbackImages[index % fallbackImages.length]}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-1000 group-hover:scale-105"
                />
                {item.urgent && <span className="absolute right-4 top-4 rounded-full bg-alert px-3 py-1 text-xs font-bold text-alert-foreground">عاجل</span>}
                <span className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-xs font-bold text-gold-foreground shadow-lg md:hidden">
                  اقرأ المزيد <ArrowLeft className="size-4" />
                </span>
              </div>
              <div className="flex flex-col p-8 [direction:rtl]">
                <span className="w-fit rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">{item.tag}</span>
                <h2 className="mt-4 text-2xl font-bold text-primary transition-colors group-hover:text-terracotta">{item.title}</h2>
                <p className="mt-3 line-clamp-3 leading-8 text-muted-foreground">{item.body}</p>
                <time className="mt-5 flex items-center gap-2 text-sm text-terracotta">
                  <CalendarDays className="size-4" /> {new Date(item.published_on).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}
                </time>
                <span className="mt-6 inline-flex items-center gap-2 self-start rounded-full bg-gold px-5 py-2.5 text-sm font-bold text-gold-foreground transition group-hover:gap-3">
                  اقرأ المزيد <ArrowLeft className="size-4" />
                </span>
              </div>
            </Link>
          </Reveal>
        ))}
      </section>
    </>
  );
}
