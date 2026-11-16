import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft } from "lucide-react";
import { useEffect, useState } from "react";
import heroImg from "@/assets/graduation.jpg";
import newImg from "@/assets/new-students.jpg";
import artImg from "@/assets/dept-art.jpg";
import techImg from "@/assets/dept-tech.jpg";
import eduImg from "@/assets/dept-edu.jpg";
import musicImg from "@/assets/dept-music.jpg";
import { PageHero } from "@/components/site/PageHero";
import { Reveal } from "@/components/site/Reveal";
import { mediaUrl } from "@/lib/media";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type NewsItem = Tables<"news_items">;
const imgs = [newImg, artImg, techImg, eduImg, musicImg];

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
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  async function loadNews() {
    const { data, error } = await supabase
      .from("news_items")
      .select("*")
      .eq("published", true)
      .order("published_on", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Published news load failed", error);
      setLoadError("تعذر تحميل الأخبار حاليًا. حاول تحديث الصفحة.");
    } else {
      setItems((data ?? []) as NewsItem[]);
      setLoadError("");
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadNews();
    const channel = supabase
      .channel("public-news-list")
      .on("postgres_changes", { event: "*", schema: "public", table: "news_items" }, () => void loadNews())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, []);

  return (
    <>
      <PageHero image={heroImg} eyebrow="الأخبار" title="الأخبار والإعلانات" subtitle="تابع كل جديد في الكلية لحظة بلحظة." />
      <section className="mx-auto max-w-5xl space-y-8 px-4 py-16">
        {loading && <p className="rounded-xl bg-muted p-6 text-center text-muted-foreground">جارٍ تحميل الأخبار والإعلانات...</p>}
        {loadError && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-center text-destructive">{loadError}</p>}
        {!loading && !loadError && items.length === 0 && (
          <p className="rounded-xl bg-muted p-8 text-center text-muted-foreground">لا توجد أخبار منشورة حاليًا.</p>
        )}
        {items.map((item, index) => (
          <Reveal key={item.id} from={index % 2 ? "left" : "right"}>
            <Link
              to="/news/$newsId"
              params={{ newsId: item.id }}
              className={`group grid overflow-hidden rounded-[2rem] border border-border bg-card shadow-soft transition-all hover:-translate-y-1 hover:shadow-lift focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-gold md:grid-cols-2 ${index % 2 ? "md:[direction:ltr]" : ""}`}
              aria-label={`اقرأ تفاصيل الخبر: ${item.title}`}
            >
              <div className="relative h-64 overflow-hidden md:h-full md:min-h-72">
                <img
                  src={item.image_path ? mediaUrl("site-media", item.image_path) : imgs[index % imgs.length]}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                {item.urgent && <span className="absolute right-4 top-4 rounded-full bg-alert px-3 py-1 text-xs font-bold text-alert-foreground">عاجل</span>}
              </div>
              <div className="flex flex-col p-7 [direction:rtl] sm:p-8">
                <span className="w-fit rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">{item.tag}</span>
                <h2 className="mt-4 text-2xl font-bold leading-relaxed text-primary transition-colors group-hover:text-terracotta">{item.title}</h2>
                <p className="mt-3 line-clamp-3 leading-8 text-muted-foreground">{item.body}</p>
                <time className="mt-5 flex items-center gap-2 text-sm text-terracotta">
                  <CalendarDays className="size-4" /> {new Date(item.published_on).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}
                </time>
                <span className="mt-6 inline-flex items-center gap-2 font-bold text-primary">
                  اقرأ المزيد <ChevronLeft className="size-4 transition-transform group-hover:-translate-x-1" />
                </span>
              </div>
            </Link>
          </Reveal>
        ))}
      </section>
    </>
  );
}
