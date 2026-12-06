import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { describeVideo } from "@/lib/video-library";
import type { SignVideoRow } from "@/lib/site.functions";

// updated_at on these tables is newer than the generated database types.
const db = supabase as unknown as SupabaseClient;

export type ContentStatusRow = {
  id: string;
  /** What the content is («خبر»، «ملف في المكتبة»...), shown under its name. */
  kind: string;
  name: string;
  /** The real file exists and students can open / play it. */
  available: boolean;
  /** Why it is not available to students. */
  reason: string;
  updatedAt: string | null;
};

type NewsRow = { id: string; title: string; updated_at: string | null };
type LibraryRow = { id: string; title: string; dept: string; study_year: string; updated_at: string | null };
type GalleryRow = { id: string; caption: string | null; updated_at: string | null };
type VideoRow = SignVideoRow & { updated_at: string | null };
/** From admin_content_availability: checked against the real files in storage. */
export type Availability = Record<string, { available: boolean; reason: string }>;

/** Content of the site with its real availability to students, newest change first. */
export function buildContentStatus(news: NewsRow[], library: LibraryRow[], gallery: GalleryRow[], videos: VideoRow[], availability: Availability): ContentStatusRow[] {
  const state = (ref: string) => availability[ref] ?? { available: false, reason: "لم يُعثر على الملف" };
  // A video uploaded to the library and also shown on a page is listed once, at its place on the site.
  const shownPaths = new Set(videos.filter((row) => row.video_path && describeVideo(row).section !== "uploads").map((row) => row.video_path));
  const rows: ContentStatusRow[] = [
    ...news.map((item) => ({ id: `news:${item.id}`, kind: "خبر أو إعلان", name: item.title, ...state(`news:${item.id}`), updatedAt: item.updated_at })),
    ...library.map((item) => ({ id: `library:${item.id}`, kind: `ملف في المكتبة · ${item.dept} – ${item.study_year}`, name: item.title, ...state(`library:${item.id}`), updatedAt: item.updated_at })),
    ...gallery.map((item) => ({ id: `gallery:${item.id}`, kind: "صورة في معرض الصور", name: item.caption?.trim() || "صورة بدون عنوان", ...state(`gallery:${item.id}`), updatedAt: item.updated_at })),
    ...videos.flatMap((row) => {
      const entry = describeVideo(row);
      const unlinked = entry.section === "uploads";
      if (unlinked && row.video_path && shownPaths.has(row.video_path)) return [];
      const real = state(`video:${row.key}`);
      const result = unlinked && real.available ? { available: false, reason: "الفيديو مرفوع لكنه غير معروض في أي صفحة" } : real;
      return [{ id: `video:${row.key}`, kind: `فيديو · ${entry.place}`, name: entry.name, ...result, updatedAt: row.updated_at }];
    }),
  ];
  return rows.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") || a.name.localeCompare(b.name, "ar"));
}

const dateFormat = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short" });

/**
 * Admin only: «حالة المحتوى» — each content of the site, green «متاح للطلاب» when its real file
 * exists and students can open / play it, red «غير متاح للطلاب» otherwise, and its last update.
 */
export function ContentPublishStatus({ refreshKey }: { refreshKey?: unknown }) {
  const [rows, setRows] = useState<ContentStatusRow[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [news, library, gallery, videos, availability] = await Promise.all([
      db.from("news_items").select("id,title,updated_at"),
      db.from("library_items").select("id,title,dept,study_year,updated_at"),
      db.from("gallery_images").select("id,caption,updated_at"),
      db.from("sign_videos").select("key,label,page,description,lesson,video_path,file_name,thumbnail_path,updated_at"),
      db.rpc("admin_content_availability"),
    ]);
    const failed = [news, library, gallery, videos, availability].find((result) => result.error);
    if (failed) {
      console.error("Content status load failed", failed.error);
      setError("تعذر تحميل حالة المحتوى. حدّث الصفحة.");
      return;
    }
    const byRef: Availability = {};
    for (const row of (availability.data ?? []) as Array<{ ref: string; available: boolean; reason: string }>) byRef[row.ref] = { available: row.available, reason: row.reason };
    setError("");
    setRows(buildContentStatus((news.data ?? []) as NewsRow[], (library.data ?? []) as LibraryRow[], (gallery.data ?? []) as GalleryRow[], (videos.data ?? []) as VideoRow[], byRef));
  }, []);

  // Reloaded whenever the dashboard's content changes, and when files or videos change anywhere.
  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  useEffect(() => {
    let timer: number | null = null;
    const reload = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => void load(), 1000);
    };
    let channel = supabase.channel("admin-content-status");
    for (const table of ["news_items", "library_items", "gallery_images", "sign_videos", "schedule_lectures", "schedule_exams"]) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, reload);
    }
    channel.subscribe();
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [load]);

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-6" aria-labelledby="content-status-title" data-content-status="">
      <div>
        <h2 id="content-status-title" className="text-xl font-bold text-foreground">حالة المحتوى</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-full bg-success" aria-hidden="true" /> متاح للطلاب: الملف موجود ويمكن فتحه أو تشغيله</span>
          <span className="mx-2 text-border">|</span>
          <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-full bg-destructive" aria-hidden="true" /> غير متاح للطلاب: الملف غير موجود أو لم يُرفع بعد</span>
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {rows === null && !error ? (
        <p className="text-sm text-muted-foreground">جارٍ التحميل...</p>
      ) : rows && rows.length === 0 ? (
        <p className="rounded-xl bg-muted p-5 text-sm text-muted-foreground">لا يوجد محتوى بعد.</p>
      ) : rows && (
        <div className="max-h-[60vh] overflow-auto rounded-xl border border-border">
          <table className="w-full min-w-[560px] border-collapse text-right text-sm">
            <thead className="sticky top-0 bg-muted text-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-bold">اسم المحتوى</th>
                <th scope="col" className="px-3 py-2 font-bold">حالة المحتوى</th>
                <th scope="col" className="px-3 py-2 font-bold">تاريخ آخر تحديث</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-border" data-content-row="">
                  <td className="px-3 py-2">
                    <span className="font-semibold text-foreground">{row.name}</span>
                    <span className="block text-xs text-muted-foreground">{row.kind}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${row.available ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive"}`} data-content-state={row.available ? "available" : "unavailable"}>
                      <span className={`size-2 rounded-full ${row.available ? "bg-success" : "bg-destructive"}`} aria-hidden="true" />
                      {row.available ? "متاح للطلاب" : "غير متاح للطلاب"}
                    </span>
                    {row.reason && <span className="block text-xs text-muted-foreground">{row.reason}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{row.updatedAt ? dateFormat.format(new Date(row.updatedAt)) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
