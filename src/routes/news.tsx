import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import heroImg from "@/assets/graduation.jpg";
import newImg from "@/assets/new-students.jpg";
import artImg from "@/assets/dept-art.jpg";
import techImg from "@/assets/dept-tech.jpg";
import eduImg from "@/assets/dept-edu.jpg";
import musicImg from "@/assets/dept-music.jpg";
import { PageHero } from "@/components/site/PageHero";
import { Reveal } from "@/components/site/Reveal";
import { news } from "@/lib/site-data";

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

const imgs = [newImg, artImg, techImg, eduImg, musicImg];

function NewsPage() {
  return (
    <>
      <PageHero image={heroImg} eyebrow="الأخبار" title="الأخبار والإعلانات" subtitle="تابع كل جديد في الكلية لحظة بلحظة." />
      <section className="mx-auto max-w-5xl space-y-10 px-4 py-20">
        {news.map((n, i) => (
          <Reveal key={n.id} from={i % 2 ? "left" : "right"}>
            <article className={`group grid overflow-hidden rounded-[2rem] border border-border bg-card shadow-soft transition-shadow hover:shadow-lift md:grid-cols-2 ${i % 2 ? "md:[direction:ltr]" : ""}`}>
              <div className="relative h-64 overflow-hidden md:h-full">
                <img src={imgs[i % imgs.length]} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-1000 group-hover:scale-110" />
                {n.urgent && <span className="absolute right-4 top-4 rounded-full bg-alert px-3 py-1 text-xs font-bold text-alert-foreground animate-flash">عاجل</span>}
              </div>
              <div className="p-8 [direction:rtl]">
                <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">{n.tag}</span>
                <h2 className="mt-4 text-2xl font-bold text-primary">{n.title}</h2>
                <p className="mt-3 text-muted-foreground">{n.body}</p>
                <time className="mt-5 flex items-center gap-2 text-sm text-terracotta">
                  <CalendarDays className="size-4" /> {new Date(n.date).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}
                </time>
              </div>
            </article>
          </Reveal>
        ))}
      </section>
    </>
  );
}
