import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { buildVideoLibrary } from "@/lib/video-library";
import { formatWatchTime } from "@/lib/video-watch";
import type { SignVideoRow } from "@/lib/site.functions";

// The statistics function and table are newer than the generated database types.
const db = supabase as unknown as SupabaseClient;

export type VideoWatchTotals = { video_path: string; students: number; views: number; total_seconds: number };

type VideoItem = { path: string; name: string; place: string };

/** One line per video file of the site (a file used in several places is one video). */
export function siteVideoList(videos: Record<string, SignVideoRow>): VideoItem[] {
  const byPath = new Map<string, VideoItem>();
  for (const entry of buildVideoLibrary(videos)) {
    const path = entry.row.video_path;
    if (path && !byPath.has(path)) byPath.set(path, { path, name: entry.name, place: entry.place });
  }
  return [...byPath.values()];
}

/**
 * Admin only: «متابعة مشاهدة الفيديوهات» — for each video, how many students watched it, how many
 * times, and for how long in total, from the students' real watching. Updates by itself when new
 * watching is recorded.
 */
export function VideoWatchStats({ videos }: { videos: Record<string, SignVideoRow> }) {
  const [totals, setTotals] = useState<Record<string, VideoWatchTotals>>({});
  const [error, setError] = useState("");
  const [openPath, setOpenPath] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  const load = useCallback(async () => {
    const { data, error: loadError } = await db.rpc("admin_video_watch_stats");
    if (loadError) {
      console.error("Video watching stats load failed", loadError);
      setError("تعذر تحميل إحصائيات المشاهدة.");
      return;
    }
    setError("");
    const byPath: Record<string, VideoWatchTotals> = {};
    for (const row of (data ?? []) as VideoWatchTotals[]) {
      byPath[row.video_path] = { video_path: row.video_path, students: Number(row.students), views: Number(row.views), total_seconds: Number(row.total_seconds) };
    }
    setTotals(byPath);
  }, []);

  useEffect(() => {
    void load();
    // New watching recorded by students → reload the numbers (grouped, at most once a second).
    const channel = supabase
      .channel("admin-video-watching")
      .on("postgres_changes", { event: "*", schema: "public", table: "video_watch_sessions" }, () => {
        if (timer.current !== null) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void load(), 1000);
      })
      .subscribe();
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      void supabase.removeChannel(channel);
    };
  }, [load]);

  const list = useMemo(() => {
    const items = siteVideoList(videos);
    return items.sort((a, b) => (totals[b.path]?.views ?? 0) - (totals[a.path]?.views ?? 0) || a.name.localeCompare(b.name, "ar"));
  }, [videos, totals]);

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-6" aria-labelledby="video-watching-title" data-video-watching="">
      <div>
        <h2 id="video-watching-title" className="text-xl font-bold text-foreground">متابعة مشاهدة الفيديوهات</h2>
        <p className="mt-1 text-sm text-muted-foreground">اضغط على أي فيديو لعرض تفاصيل مشاهدته من الطلاب. تتحدث الأرقام تلقائيًا عند تسجيل مشاهدات جديدة.</p>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {list.length === 0 ? (
        <p className="rounded-xl bg-muted p-5 text-sm text-muted-foreground">لا توجد فيديوهات في الموقع بعد.</p>
      ) : (
        <ul className="max-h-[60vh] space-y-1.5 overflow-auto">
          {list.map((item) => {
            const open = openPath === item.path;
            const stats = totals[item.path];
            return (
              <li key={item.path} className="rounded-xl border border-border" data-watch-video="">
                <button type="button" aria-expanded={open} onClick={() => setOpenPath(open ? null : item.path)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-right hover:bg-muted">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">{item.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{item.place}</span>
                  </span>
                  {open ? <ChevronUp className="size-4 shrink-0" aria-hidden="true" /> : <ChevronDown className="size-4 shrink-0" aria-hidden="true" />}
                </button>
                {open && (
                  <dl className="grid gap-2 border-t border-border bg-muted/40 p-3 text-sm sm:grid-cols-4" data-watch-details="">
                    <div><dt className="text-xs text-muted-foreground">اسم الفيديو</dt><dd className="mt-0.5 font-semibold text-foreground">{item.name}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">عدد الطلاب الذين شاهدوا الفيديو</dt><dd className="mt-0.5 text-lg font-bold text-primary" data-watch-students="">{stats?.students ?? 0}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">عدد مرات المشاهدة</dt><dd className="mt-0.5 text-lg font-bold text-primary" data-watch-views="">{stats?.views ?? 0}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">إجمالي مدة المشاهدة</dt><dd className="mt-0.5 text-lg font-bold text-primary" data-watch-time="">{formatWatchTime(stats?.total_seconds ?? 0)}</dd></div>
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
