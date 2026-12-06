import { shortTime } from "@/lib/schedule";

/**
 * «09:00 – 10:00» in the Arabic (RTL) page: the start time on the right, the end time on the
 * left. Each time is written left to right on its own (its digits are never reversed), and the
 * pair follows the page's right-to-left order — the same on phones, computers, print and PDF.
 */
export function TimeRange({ start, end }: { start: string; end: string }) {
  return (
    <span dir="rtl" className="inline-flex items-center gap-1 [direction:rtl] [unicode-bidi:isolate]" data-time-range="">
      <span dir="ltr" className="[unicode-bidi:isolate]" data-time-start="">{shortTime(start)}</span>
      <span aria-hidden="true">–</span>
      <span dir="ltr" className="[unicode-bidi:isolate]" data-time-end="">{shortTime(end)}</span>
    </span>
  );
}

/** Any «from – to» pair (seat numbers...) kept in that order inside RTL text; one value alone as is. */
export function LtrRange({ from, to }: { from: string; to: string }) {
  const start = from.trim();
  const end = to.trim();
  if (!start || !end) return <span dir="ltr">{start || end || "—"}</span>;
  return (
    <span dir="ltr" className="inline-flex items-center gap-1 [direction:ltr] [unicode-bidi:isolate]" data-ltr-range="">
      <span>{start}</span>
      <span aria-hidden="true">–</span>
      <span>{end}</span>
    </span>
  );
}
