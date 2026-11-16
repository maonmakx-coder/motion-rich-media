import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays } from "lucide-react";
import { useEffect, useState } from "react";
import heroImg from "@/assets/graduation.jpg";
import fallbackImg from "@/assets/new-students.jpg";
import { PageHero } from "@/components/site/PageHero";
import { mediaUrl } from "@/lib/media";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type NewsItem = Tables<"news_items">;

export const Route = createFileRoute("/news/$newsId")({
  head: () => ({
    meta: [
      { title: "تفاصيل الخبر | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "تفاصيل أخبار وإعلانات كلية التربية النوعية بجامعة الإسكندرية." },
    ],
  }),
  component: NewsDetailsPage,
});

function NewsDetailsPage() {
  const { newsId } = Route.useParams();
  const [item, setItem] = useState<NewsItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let live = true;
    async function load() {
      const { data, error } = await supabase
        .from("news_items")
        .select("*")
        .eq("id", newsId)
        .eq("published", true)
        .maybeSingle();
      if (!live) return;
      if (error) {
        console.error("News details load failed", error);
        setNotFound(true);
      } else {
        setItem(data as NewsItem | null);
        setNotFound(!data);
      }
      setLoading(false);
    }
    void load();
    return () => { live = false; };
  }, [newsId]);

  return (
    <>
      <PageHero image={heroImg} eyebrow="الأخبار والإعلانات" title="تفاصيل الخبر" subtitle="التفاصيل الكاملة للإعلان أو الخبر المنشور." />
      <section className="mx-auto max-w-4xl px-4 py-12">
        <Link to="/news" className="mb-6 inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted">
          <ArrowRight className="size-4" /> العودة إلى الأخبار
        </Link>
        {loading ? (
          <p className="rounded-xl bg-muted p-8 text-center text-muted-foreground">جارٍ تحميل تفاصيل الخبر...</p>
        ) : notFound || !item ? (
          <div className="rounded-2xl border border-border bg-card p-8 text-center">
            <h2 className="text-xl font-bold text-foreground">الخبر غير موجود أو لم يعد منشورًا</h2>
            <Link to="/news" className="mt-5 inline-flex rounded-full bg-primary px-5 py-3 font-bold text-primary-foreground">العودة إلى الأخبار</Link>
          </div>
        ) : (
          <article className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-soft">
            <img
              src={item.image_path ? mediaUrl("site-media", item.image_path) : fallbackImg}
              alt={item.title}
              className="max-h-[520px] w-full object-cover"
            />
            <div className="p-6 sm:p-10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">{item.tag}</span>
                {item.urgent && <span className="rounded-full bg-alert px-3 py-1 text-xs font-bold text-alert-foreground">عاجل</span>}
              </div>
              <h1 className="mt-5 text-3xl font-bold leading-relaxed text-primary">{item.title}</h1>
              <time className="mt-4 flex items-center gap-2 text-sm text-terracotta">
                <CalendarDays className="size-4" />
                {new Date(item.published_on).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}
              </time>
              <div className="mt-8 whitespace-pre-wrap text-base leading-9 text-foreground">{item.body}</div>
              <Link to="/news" className="mt-10 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 font-bold text-primary-foreground transition hover:opacity-90">
                <ArrowRight className="size-4" /> العودة إلى جميع الأخبار
              </Link>
            </div>
          </article>
        )}
      </section>
    </>
  );
}
