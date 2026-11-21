import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type MouseEvent } from "react";
import { ArrowRight, CalendarDays, Megaphone, Play } from "lucide-react";
import heroImg from "@/assets/graduation.jpg";
import newImg from "@/assets/new-students.jpg";
import artImg from "@/assets/dept-art.jpg";
import techImg from "@/assets/dept-tech.jpg";
import eduImg from "@/assets/dept-edu.jpg";
import musicImg from "@/assets/dept-music.jpg";
import { PageHero } from "@/components/site/PageHero";
import { Reveal } from "@/components/site/Reveal";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";
import { NewsVideo } from "@/components/site/NewsVideo";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { NEWS_VIDEO_PREFIX, videosById } from "@/lib/content-videos";

type NewsItem = {
  id: string;
  title: string;
  body: string;
  tag: string;
  published_on: string;
  urgent: boolean;
  image_path: string | null;
  published: boolean;
};

const fallbackImages = [newImg, artImg, techImg, eduImg, musicImg];

export const Route = createFileRoute("/news")({
  staticData: { sitemap: true },
  validateSearch: (search: Record<string, unknown>) => ({
    newsId: typeof search["newsId"] === "string" ? search["newsId"] : undefined,
  }),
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
  const { newsId } = Route.useSearch();
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  // Videos the administrator attached to news items (optional): shown on the news item's page.
  const [newsVideos, setNewsVideos] = useState<Record<string, SignVideoRow>>({});

  useEffect(() => {
    let live = true;
    const loadNews = async () => {
      const { data, error } = await supabase
        .from("news_items")
        .select("id,title,body,tag,published_on,urgent,image_path,published")
        .eq("published", true)
        .order("published_on", { ascending: false })
        .order("created_at", { ascending: false });
      if (!live) return;
      if (error) {
        console.error("News load failed", error);
        setLoadError("تعذر تحميل الأخبار والإعلانات حاليًا.");
      } else {
        setItems((data ?? []) as NewsItem[]);
        setLoadError("");
      }
      setLoading(false);
    };

    const loadVideos = () =>
      getPublicSiteData()
        .then((data) => {
          if (live) setNewsVideos(videosById(data.videos, NEWS_VIDEO_PREFIX));
        })
        .catch((error) => console.error("News videos could not be loaded", error));

    void loadNews();
    void loadVideos();
    const channel = supabase
      .channel("published-news-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "news_items" }, () => {
        void loadNews();
        void loadVideos();
      })
      .subscribe();

    return () => {
      live = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  const selected = newsId ? items.find((item) => item.id === newsId) : undefined;
  const selectedVideo = selected ? newsVideos[selected.id] ?? null : null;
  const navigate = useNavigate();

  // «مشاهدة الفيديو» on a card opens the news item's page at its video.
  function watchVideo(event: MouseEvent, id: string) {
    event.preventDefault();
    event.stopPropagation();
    void navigate({ to: "/news", search: { newsId: id }, hash: "news-video" });
  }

  useEffect(() => {
    if (!selectedVideo || typeof window === "undefined" || window.location.hash !== "#news-video") return;
    const timer = window.setTimeout(() => document.getElementById("news-video")?.scrollIntoView?.({ behavior: "smooth", block: "center" }), 150);
    return () => window.clearTimeout(timer);
  }, [selectedVideo]);

  return (
    <>
      <PageHero
        image={heroImg}
        eyebrow="الأخبار"
        title={newsId ? "تفاصيل الخبر أو الإعلان" : "الأخبار والإعلانات"}
        subtitle={newsId ? "التفاصيل الكاملة للخبر أو الإعلان." : "تابع كل جديد في الكلية لحظة بلحظة."}
      />

      {newsId ? (
        <section className="mx-auto max-w-4xl px-4 py-12 sm:py-16" dir="rtl">
          <Link to="/news" search={{ newsId: undefined }} className="mb-6 inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted">
            <ArrowRight className="size-4" />
            العودة إلى الأخبار
          </Link>
          {loading ? (
            <p className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">جارٍ تحميل تفاصيل الخبر...</p>
          ) : selected ? (
            <article className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-lift">
              {/* A picture, a video or both; the default picture only when there is neither. */}
              {(selected.image_path || !selectedVideo) && (
                <img
                  src={selected.image_path ? mediaUrl("site-media", selected.image_path) : fallbackImages[Math.max(0, items.findIndex((item) => item.id === selected.id)) % fallbackImages.length]}
                  alt={selected.title}
                  className="max-h-[520px] w-full object-cover"
                />
              )}
              <div className="p-6 sm:p-10">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">{selected.tag}</span>
                  {selected.urgent && <span className="rounded-full bg-alert px-3 py-1 text-xs font-bold text-alert-foreground">عاجل</span>}
                </div>
                <h1 className="mt-5 text-3xl font-bold leading-relaxed text-primary sm:text-4xl">{selected.title}</h1>
                <time className="mt-4 flex items-center gap-2 text-sm text-terracotta">
                  <CalendarDays className="size-4" />
                  {new Date(selected.published_on).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}
                </time>
                {selectedVideo?.video_path && <NewsVideo key={selectedVideo.video_path} video={selectedVideo} title={selected.title} />}
                <div className="mt-8 whitespace-pre-wrap text-lg leading-9 text-foreground">{selected.body}</div>
              </div>
            </article>
          ) : (
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <p className="font-bold text-foreground">هذا الخبر غير موجود أو لم يعد منشورًا.</p>
              <Link to="/news" search={{ newsId: undefined }} className="mt-4 inline-flex rounded-full bg-primary px-5 py-3 font-bold text-primary-foreground">عرض الأخبار المتاحة</Link>
            </div>
          )}
        </section>
      ) : (
        <section className="mx-auto max-w-5xl space-y-8 px-4 py-12 sm:py-16" dir="rtl">
          {loading ? (
            <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">جارٍ تحميل الأخبار والإعلانات...</div>
          ) : loadError ? (
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <p className="text-destructive">{loadError}</p>
              <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">إعادة المحاولة</button>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center">
              <Megaphone className="mx-auto size-10 text-gold" />
              <p className="mt-3 font-bold text-foreground">لا توجد أخبار منشورة حاليًا.</p>
            </div>
          ) : items.map((item, index) => (
            <Reveal key={item.id} from={index % 2 ? "left" : "right"}>
              <Link
                to="/news"
                search={{ newsId: item.id }}
                aria-label={`فتح تفاصيل الخبر: ${item.title}${newsVideos[item.id] ? " — يحتوي على فيديو" : ""}`}
                className={`group grid overflow-hidden rounded-[2rem] border border-border bg-card shadow-soft transition-shadow hover:shadow-lift focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold md:grid-cols-2 ${index % 2 ? "md:[direction:ltr]" : ""}`}
              >
                <div className="relative h-64 overflow-hidden md:h-full">
                  <img
                    src={item.image_path ? mediaUrl("site-media", item.image_path) : fallbackImages[index % fallbackImages.length]}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  {item.urgent && <span className="absolute right-4 top-4 rounded-full bg-alert px-3 py-1 text-xs font-bold text-alert-foreground">عاجل</span>}
                </div>
                <div className="flex flex-col p-7 sm:p-8 [direction:rtl]">
                  <span className="w-fit rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">{item.tag}</span>
                  <h2 className="mt-4 text-2xl font-bold leading-relaxed text-primary transition-colors group-hover:text-gold">{item.title}</h2>
                  <p className="mt-3 line-clamp-3 leading-7 text-muted-foreground">{item.body}</p>
                  <time className="mt-5 flex items-center gap-2 text-sm text-terracotta">
                    <CalendarDays className="size-4" />
                    {new Date(item.published_on).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}
                  </time>
                  <div className="mt-6 flex flex-wrap gap-2">
                    <span className="inline-flex w-fit items-center gap-2 rounded-full bg-gold px-5 py-2.5 font-bold text-gold-foreground transition group-hover:brightness-105">
                      اقرأ المزيد
                      <ArrowRight className="size-4" />
                    </span>
                    {newsVideos[item.id] && (
                      <span
                        data-news-watch-video=""
                        onClick={(event) => watchVideo(event, item.id)}
                        className="inline-flex w-fit items-center gap-2 rounded-full bg-gold px-5 py-2.5 font-bold text-gold-foreground transition hover:brightness-105"
                      >
                        <Play className="size-4 fill-current" aria-hidden="true" />
                        مشاهدة الفيديو
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            </Reveal>
          ))}
        </section>
      )}
    </>
  );
}
