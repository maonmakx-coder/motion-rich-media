import { shortTime } from "@/lib/schedule";

/**
 * «08:00 – 09:00»: start on the left, end on the right, whatever the page's RTL direction.
 * Each part is its own box in a left-to-right row, so the browser, the printout and the PDF
 * never swap or mirror them.
 */
export function TimeRange({ start, end }: { start: string; end: string }) {
  return (
    <span dir="ltr" className="inline-flex items-center gap-1 [direction:ltr] [unicode-bidi:isolate]" data-time-range="">
      <span>{shortTime(start)}</span>
      <span aria-hidden="true">–</span>
      <span>{shortTime(end)}</span>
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
