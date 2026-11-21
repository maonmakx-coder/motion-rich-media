import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import { ArrowLeft, CalendarClock, CalendarDays, ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { IMPORTANT_DATES, type ImportantDateLink } from "@/lib/important-dates";

/** Where a related-page link goes (the news list opens without a selected item). */
function linkTarget(link: ImportantDateLink) {
  if (link.to === "/news") return { to: "/news", search: { newsId: undefined } } as const;
  if (link.to === "/departments/$slug") return { to: "/departments/$slug", params: { slug: link.params?.slug ?? "" } } as const;
  return { to: link.to } as const;
}

type RelatedNews = { id: string; title: string; body: string; published_on: string } | null;

/**
 * «مواعيد مهمة» on the home page. Each whole card opens a window with the date's details: the
 * «قريباً» notice, the related published news item (read from the news, with a link to it) and
 * the related pages of the site.
 */
export function ImportantDates() {
  const [openId, setOpenId] = useState<string | null>(null);
  const [news, setNews] = useState<Record<string, RelatedNews | undefined>>({});
  const current = IMPORTANT_DATES.find((date) => date.id === openId) ?? null;

  useEffect(() => {
    if (!current || news[current.id] !== undefined) return;
    let live = true;
    supabase
      .from("news_items")
      .select("id,title,body,published_on")
      .eq("published", true)
      .ilike("title", `%${current.newsKeyword}%`)
      .order("published_on", { ascending: false })
      .limit(1)
      .then(({ data, error }) => {
        if (error) console.error("Important date details could not be loaded", error);
        if (live) setNews((all) => ({ ...all, [current.id]: ((data ?? [])[0] as RelatedNews) ?? null }));
      });
    return () => {
      live = false;
    };
  }, [current, news]);

  const related = current ? news[current.id] : undefined;
  const close = () => setOpenId(null);

  return (
    <div className="h-full rounded-3xl bg-gradient-sea p-7 text-primary-foreground shadow-lift">
      <h3 className="flex items-center gap-2 text-2xl font-bold">
        <CalendarDays className="text-gold" /> مواعيد مهمة
      </h3>
      <ul className="mt-6 space-y-4">
        {IMPORTANT_DATES.map((d) => (
          <motion.li whileHover={{ x: -6 }} key={d.id}>
            <button
              type="button"
              onClick={() => setOpenId(d.id)}
              aria-haspopup="dialog"
              aria-label={`${d.title} — ${d.kind}، ${d.badge}: عرض التفاصيل`}
              className="flex w-full cursor-pointer items-center gap-4 rounded-2xl bg-primary-foreground/10 p-4 text-right focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              <span className="rounded-xl bg-gold px-3 py-2 text-center text-xs font-bold text-gold-foreground">{d.badge}</span>
              <span>
                <span className="block font-semibold">{d.title}</span>
                <span className="text-xs text-primary-foreground/70">{d.kind}</span>
              </span>
            </button>
          </motion.li>
        ))}
      </ul>

      <Dialog open={Boolean(current)} onOpenChange={(open) => !open && close()}>
        {current && (
          <DialogContent dir="rtl" className="max-h-[88vh] overflow-y-auto text-right sm:max-w-lg">
            <DialogHeader className="pr-8 text-right sm:text-right">
              <span className="w-fit rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{current.kind}</span>
              <DialogTitle className="text-xl text-primary">{current.title}</DialogTitle>
              <DialogDescription>{current.summary}</DialogDescription>
            </DialogHeader>

            <p role="status" className="flex items-start gap-2 rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm text-foreground">
              <CalendarClock className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
              <span>
                <span className="font-bold">الموعد: {current.badge}.</span> ستتوفر التفاصيل والمواعيد الدقيقة قريباً، وسيُعلن عنها في الأخبار والتنبيهات.
              </span>
            </p>

            <ul className="list-disc space-y-1 pr-5 text-sm leading-7 text-muted-foreground">
              {current.details.map((line) => <li key={line}>{line}</li>)}
            </ul>

            {related === undefined ? (
              <p className="text-sm text-muted-foreground">جارٍ تحميل التفاصيل من الأخبار...</p>
            ) : related ? (
              <div className="rounded-xl border border-border bg-muted/40 p-4">
                <p className="text-xs font-semibold text-muted-foreground">من الأخبار والإعلانات</p>
                <p className="mt-1 font-bold text-foreground">{related.title}</p>
                <p className="mt-2 line-clamp-6 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{related.body}</p>
                <Link to="/news" search={{ newsId: related.id }} onClick={close} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:brightness-110">
                  <ExternalLink className="size-4" aria-hidden="true" /> عرض الخبر كاملاً
                </Link>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              {current.links.map((link) => (
                <Link key={link.label} {...linkTarget(link)} onClick={close} className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted">
                  {link.label} <ArrowLeft className="size-4" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
