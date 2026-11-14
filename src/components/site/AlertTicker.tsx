import { BellRing } from "lucide-react";
import { news } from "@/lib/site-data";

// Visual (not audio) alert strip for urgent announcements — important for deaf and hard-of-hearing students.
export function AlertTicker() {
  const items = news.filter((n) => n.urgent).concat(news.slice(0, 3));
  return (
    <div className="relative z-10 flex items-stretch overflow-hidden bg-alert text-alert-foreground" role="status" aria-live="polite">
      <div className="flex shrink-0 items-center gap-2 bg-ink px-4 py-3 text-sm font-bold text-gold">
        <BellRing className="size-5 animate-flash rounded-full p-0.5 text-ink" /> تنبيه مرئي
      </div>
      <div className="relative flex-1 overflow-hidden">
        <div className="flex w-max animate-marquee gap-12 whitespace-nowrap py-3 text-sm font-semibold">
          {[...items, ...items].map((n, i) => (
            <span key={i} className="flex items-center gap-3">
              <span className="size-2 rounded-full bg-ink" /> {n.title}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
