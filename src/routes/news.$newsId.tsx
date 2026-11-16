import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, Megaphone } from "lucide-react";
import heroImg from "@/assets/graduation.jpg";
import newStudentsImg from "@/assets/new-students.jpg";
import artImg from "@/assets/dept-art.jpg";
import techImg from "@/assets/dept-tech.jpg";
import eduImg from "@/assets/dept-edu.jpg";
import musicImg from "@/assets/dept-music.jpg";
import { PageHero } from "@/components/site/PageHero";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";

const legacyImages: Record<string, string> = {
  "بدء التسجيل الإلكتروني لطلاب الفرقة الأولى": newStudentsImg,
  "معرض الفنون السنوي لقسم التربية الفنية": artImg,
  "ورشة إنتاج الفيديو التعليمي": techImg,
  "إعلان مواعيد امتحانات منتصف الفصل": eduImg,
  "حفل الكلية الموسيقي": musicImg,
};

type NewsDetail = {
  id: string;
  title: string;
  body: string;
  tag: string;
  published_on: string;
  urgent: boolean;
  image_path: string | null;
};

export const Route = createFileRoute("/news/$newsId")({
  head: () => ({
    meta: [
      { title: "تفاصيل الخبر | كلية التربية النوعية – جامعة الإسكندرية" },
      { name: "description", content: "التفاصيل الكاملة لأخبار وإعلانات كلية التربية النوعية." },
    ],
  }),
  component: NewsDetailPage,
});

function NewsDetailPage() {
  const { newsId } = Route.useParams();
  const [item, setItem] = useState<NewsDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    supabase
      .from("news_items")
      .select("id,title,body,tag,published_on,urgent,image_path")
      .eq("id", newsId)
      .eq("published", true)
      .maybeSingle()
      .then(({ data, error: queryError }) => {
        if (!live) return;
        if (queryError) throw queryError;
        setItem((data ?? null) as NewsDetail | null);
      })
      .catch((loadError) => {
        console.error("News detail load failed", loadError);
        if (live) setError("تعذر تحميل تفاصيل الخبر. حاول مرة أخرى.");
      })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [newsId]);

  return (
    <>
      <PageHero image={heroImg} eyebrow="الأخبار والإعلانات" title={item?.title ?? "تفاصيل الخبر"} subtitle="كل تفاصيل أخبار وإعلانات الكلية." />
      <section className="mx-auto max-w-4xl px-4 py-14" dir="rtl">
        <Link to="/news" className="mb-7 inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-3 text-sm font-semibold text-foreground transition hover:bg-muted">
          <ArrowRight className="size-4" /> الرجوع إلى الأخبار
        </Link>
        {loading && <p className="rounded-xl bg-card p-6 text-center text-muted-foreground">جارٍ تحميل تفاصيل الخبر...</p>}
        {error && <p role="alert" className="rounded-xl border border-border bg-card p-6 text-center text-destructive">{error}</p>}
        {!loading && !error && !item && (
          <div className="rounded-2xl border border-border bg-card p-10 text-center">
            <Megaphone className="mx-auto size-10 text-gold" />
            <h2 className="mt-3 text-xl font-bold text-foreground">هذا الخبر غير متاح</h2>
            <p className="mt-2 text-sm text-muted-foreground">قد يكون الإعلان مخفيًا أو لم يعد منشورًا.</p>
          </div>
        )}
        {item && (
          <article className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-soft">
            <img src={item.image_path ? mediaUrl("site-media", item.image_path) : legacyImages[item.title] ?? newStudentsImg} alt={item.title} className="max-h-[520px] w-full object-cover" />
            <div className="space-y-6 p-6 sm:p-10">
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full bg-secondary px-4 py-2 text-sm font-semibold text-primary">{item.tag}</span>
                {item.urgent && <span className="rounded-full bg-alert px-4 py-2 text-sm font-bold text-alert-foreground">إعلان عاجل</span>}
              </div>
              <h1 className="text-3xl font-bold leading-relaxed text-primary sm:text-4xl">{item.title}</h1>
              <time className="flex items-center gap-2 text-sm text-terracotta">
                <CalendarDays className="size-4" />
                {new Date(item.published_on).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}
              </time>
              <div className="whitespace-pre-wrap text-base leading-9 text-foreground">{item.body}</div>
              <Link to="/news" className="inline-flex items-center gap-2 rounded-full bg-gold px-6 py-3 font-bold text-gold-foreground transition hover:brightness-105">
                <ArrowRight className="size-4" /> الرجوع إلى صفحة الأخبار
              </Link>
            </div>
          </article>
        )}
      </section>
    </>
  );
}
