import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bell, CheckCheck, ChevronDown, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  formatNotificationDate,
  isUnread,
  loadReadIds,
  NOTIFICATION_LIMIT,
  saveReadIds,
  type SiteNotification,
} from "@/lib/notifications";

type NotificationBellProps = {
  /** Matches the header style: solid background or transparent over the hero. */
  solid: boolean;
};

export function NotificationBell({ solid }: NotificationBellProps) {
  const [items, setItems] = useState<SiteNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [open, setOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pulse, setPulse] = useState(false);
  const knownIdsRef = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("news_items")
      .select("id,title,body,tag,published_on,urgent")
      .eq("published", true)
      .order("published_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(NOTIFICATION_LIMIT);
    if (error) {
      console.error("Notifications load failed", error);
      return;
    }
    const next = (data ?? []) as SiteNotification[];
    // A notification that arrives while the page is open gets a visual cue (no sound).
    const known = knownIdsRef.current;
    if (known) {
      const fresh = next.filter((item) => !known.has(item.id));
      if (fresh.length > 0) {
        setPulse(true);
        window.setTimeout(() => setPulse(false), 6000);
        const first = fresh[0]!;
        toast(first.urgent ? "تنبيه عاجل جديد" : "تنبيه جديد", { description: first.title });
      }
    }
    knownIdsRef.current = new Set(next.map((item) => item.id));
    setItems(next);
  }, []);

  useEffect(() => {
    setReadIds(loadReadIds());
    void load();
    const channel = supabase
      .channel("header-notifications")
      .on("postgres_changes", { event: "*", schema: "public", table: "news_items" }, () => void load())
      .subscribe();
    // Fallback refresh in case the live connection drops.
    const timer = window.setInterval(() => void load(), 5 * 60 * 1000);
    return () => {
      window.clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const now = Date.now();
  const unread = items.filter((item) => isUnread(item, readIds, now));
  const read = items.filter((item) => !isUnread(item, readIds, now));
  const count = unread.length;

  const markRead = useCallback(
    (ids: string[]) => {
      setReadIds((current) => {
        const next = new Set(current);
        ids.forEach((id) => next.add(id));
        saveReadIds(next, items.map((item) => item.id));
        return next;
      });
    },
    [items],
  );

  const toggleItem = (item: SiteNotification) => {
    setExpandedId((current) => (current === item.id ? null : item.id));
    if (isUnread(item, readIds, now)) markRead([item.id]);
  };

  const renderItem = (item: SiteNotification, isNew: boolean) => {
    const expanded = expandedId === item.id;
    return (
      <li key={item.id} className={cn("rounded-xl border transition", isNew ? "border-gold/50 bg-gold/10" : "border-transparent bg-transparent")}>
        <button
          type="button"
          onClick={() => toggleItem(item)}
          aria-expanded={expanded}
          className="flex w-full items-start gap-3 rounded-xl p-3 text-start transition hover:bg-muted/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        >
          <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", isNew ? (item.urgent ? "bg-alert" : "bg-gold") : "bg-border")} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              {item.urgent && <span className="rounded-full bg-alert px-2 py-0.5 text-[10px] font-bold text-alert-foreground">عاجل</span>}
              {item.tag && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">{item.tag}</span>}
              <span className="text-[11px] text-muted-foreground">{formatNotificationDate(item.published_on)}</span>
            </span>
            <span className={cn("mt-1 block text-sm leading-6 text-foreground", isNew ? "font-bold" : "font-medium", !expanded && "line-clamp-2")}>{item.title}</span>
          </span>
          <ChevronDown className={cn("mt-1 size-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} aria-hidden="true" />
        </button>
        {expanded && (
          <div className="px-3 pb-3 ps-8">
            {item.body && <p className="whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{item.body}</p>}
            <Link
              to="/news"
              search={{ newsId: item.id }}
              onClick={() => setOpen(false)}
              className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              <ExternalLink className="size-3.5" aria-hidden="true" /> فتح الخبر كاملًا
            </Link>
          </div>
        )}
      </li>
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={count > 0 ? `التنبيهات: ${count} غير مقروء` : "التنبيهات"}
          className={cn(
            "relative grid size-9 shrink-0 place-items-center rounded-full border sm:size-10 transition-all hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
            solid ? "border-border bg-card text-primary" : "border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground backdrop-blur",
            pulse && "ring-2 ring-gold ring-offset-2 ring-offset-background",
          )}
        >
          <Bell className={cn("size-[18px]", pulse && "animate-flash text-gold")} aria-hidden="true" />
          {count > 0 && (
            <span className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-background bg-alert px-1 text-[10px] font-bold leading-none text-alert-foreground">
              {count > 9 ? "9+" : count}
            </span>
          )}
          {pulse && <span className="absolute inset-0 animate-ping rounded-full bg-gold/30" aria-hidden="true" />}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={10}
        dir="rtl"
        className="w-[min(92vw,380px)] overflow-hidden rounded-2xl border-border p-0 shadow-lift"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border bg-primary px-4 py-3 text-primary-foreground">
          <div className="flex items-center gap-2">
            <Bell className="size-4 text-gold" aria-hidden="true" />
            <h2 className="text-sm font-bold">التنبيهات</h2>
            {count > 0 && <span className="rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold text-gold-foreground">{count} جديد</span>}
          </div>
          {count > 0 && (
            <button
              type="button"
              onClick={() => markRead(unread.map((item) => item.id))}
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-primary-foreground/90 transition hover:bg-primary-foreground/10"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" /> تحديد الكل كمقروء
            </button>
          )}
        </div>
        <div className="max-h-[min(70vh,480px)] overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">لا توجد تنبيهات حاليًا.</p>
          ) : (
            <>
              {unread.length > 0 && (
                <section aria-label="تنبيهات جديدة">
                  <p className="px-3 pb-1 pt-2 text-xs font-bold text-gold">جديدة</p>
                  <ul className="space-y-1">{unread.map((item) => renderItem(item, true))}</ul>
                </section>
              )}
              {read.length > 0 && (
                <section aria-label="تنبيهات مقروءة">
                  <p className="px-3 pb-1 pt-3 text-xs font-bold text-muted-foreground">مقروءة</p>
                  <ul className="space-y-1">{read.map((item) => renderItem(item, false))}</ul>
                </section>
              )}
            </>
          )}
        </div>
        <div className="border-t border-border p-2 text-center">
          <Link to="/news" search={{ newsId: undefined }} onClick={() => setOpen(false)} className="inline-block rounded-full px-3 py-1.5 text-xs font-semibold text-primary hover:bg-muted">
            عرض كل الأخبار والإعلانات
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
