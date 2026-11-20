import { useState, type FormEvent } from "react";
import { CalendarDays, Trash2, Upload } from "lucide-react";
import { deleteSignVideo } from "@/lib/admin.functions";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";
import { SCHEDULE_VIDEO_KEY } from "@/lib/sign-pages";
import { uploadSlotVideo, validateSignVideo } from "@/lib/sign-links-client";
import { useSingleAction } from "@/hooks/use-single-action";
import { useFilePreview } from "@/hooks/use-file-preview";

type Props = { videos: Record<string, SignVideoRow>; onRefresh: () => Promise<void> };

/**
 * Admin only: the explanation video students open with «مشاهدة الفيديو» under the lecture table
 * on the timetable page. Upload, watch, replace or delete it here; the table itself is untouched.
 */
export function ScheduleVideoManager({ videos, onRefresh }: Props) {
  const current = videos[SCHEDULE_VIDEO_KEY]?.video_path ? videos[SCHEDULE_VIDEO_KEY] : null;
  const [file, setFile] = useState<File | null>(null);
  const [inputVersion, setInputVersion] = useState(0);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const { busy, begin, setBusy } = useSingleAction();
  const preview = useFilePreview(file);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return setMessage({ tone: "error", text: "اختر ملف الفيديو من جهازك أولًا." });
    const invalid = validateSignVideo(file);
    if (invalid) return setMessage({ tone: "error", text: invalid });
    if (!begin()) return;
    setMessage(null);
    try {
      await uploadSlotVideo(SCHEDULE_VIDEO_KEY, "شرح جدول المحاضرات", "الجداول الدراسية", file);
      await onRefresh();
      setFile(null);
      setInputVersion((value) => value + 1);
      setMessage({ tone: "success", text: "تم حفظ فيديو شرح الجدول. يظهر الآن للطلاب عند الضغط على «مشاهدة الفيديو» أسفل الجدول." });
    } catch (error) {
      console.error("Schedule video upload failed", error);
      setMessage({ tone: "error", text: "تعذر رفع الفيديو أو حفظه. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!current || !window.confirm("حذف فيديو شرح الجدول الدراسي؟ يبقى الجدول كما هو.")) return;
    if (!begin()) return;
    setMessage(null);
    try {
      await deleteSignVideo({ data: { key: SCHEDULE_VIDEO_KEY } });
      await onRefresh();
      setMessage({ tone: "success", text: "تم حذف فيديو شرح الجدول." });
    } catch (error) {
      console.error("Schedule video delete failed", error);
      setMessage({ tone: "error", text: "تعذر حذف الفيديو. حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="schedule-video-title" className="space-y-4 rounded-2xl border-2 border-primary/25 bg-card p-5 shadow-soft sm:p-6">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-gold"><CalendarDays className="size-4" /> صفحة الجداول الدراسية</p>
        <h2 id="schedule-video-title" className="mt-1 text-2xl font-bold text-foreground">فيديو شرح الجدول الدراسي</h2>
        <p className="mt-1 text-sm text-muted-foreground">ارفع فيديو الشرح من جهازك. يفتح للطلاب عند الضغط على زر «مشاهدة الفيديو» أسفل الجدول مباشرة، ولا يتغير شيء في الجدول نفسه.</p>
      </div>

      {current ? (
        <div className="space-y-2 rounded-xl border border-border bg-background p-4">
          <p className="text-sm font-semibold text-success">الفيديو الحالي — يظهر للطلاب الآن</p>
          <video key={current.video_path} src={mediaUrl("sign-videos", current.video_path!)} poster={current.thumbnail_path ? mediaUrl("site-media", current.thumbnail_path) : undefined} controls playsInline preload="metadata" className="aspect-video w-full max-w-xl rounded-lg bg-black object-contain" />
          <p className="text-xs text-muted-foreground" dir="auto">{current.file_name}</p>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">لم يُرفع فيديو شرح الجدول بعد. حتى تضيفه، يظهر للطالب عند الضغط على الزر أن الفيديو غير متوفر حاليًا.</p>
      )}

      <form onSubmit={save} className="space-y-3 rounded-xl border border-border bg-background p-4" aria-label="رفع فيديو شرح الجدول الدراسي">
        <label className="block space-y-2 text-sm font-semibold text-foreground">
          {current ? "استبدال الفيديو بملف جديد (MP4 حتى 50 ميجابايت)" : "ملف الفيديو من جهازك (MP4 حتى 50 ميجابايت)"}
          <input key={inputVersion} type="file" accept="video/mp4,.mp4" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setMessage(null); }} className="block w-full rounded-lg border border-dashed border-input bg-muted/40 p-2 text-sm font-normal" />
        </label>
        {preview && (
          <div className="space-y-1">
            <p className="text-sm font-semibold text-foreground">معاينة قبل الحفظ</p>
            <video src={preview} controls playsInline className="aspect-video w-full max-w-xl rounded-lg bg-black object-contain" aria-label="معاينة فيديو شرح الجدول قبل الحفظ" />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground disabled:opacity-60">
            <Upload className="size-4" /> {busy ? "جارٍ الحفظ..." : "حفظ الفيديو"}
          </button>
          {current && (
            <button type="button" onClick={() => void remove()} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-destructive/40 px-4 py-2.5 text-sm font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-60">
              <Trash2 className="size-4" /> حذف الفيديو
            </button>
          )}
        </div>
        {message && <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "text-sm font-semibold text-destructive" : "text-sm font-semibold text-success"}>{message.text}</p>}
      </form>
    </section>
  );
}
