import { VideoFrame } from "@/components/site/VideoFrame";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Pencil, Play, Plus, Trash2, X } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { departments, years } from "@/lib/site-data";
import { EXAM_VIDEOS_GROUP, examVideoKey } from "@/lib/content-videos";
import { EXAM_COLUMNS, EXAM_TYPES, examDayName, examTypeColor, examTypeLabel, formatExamDate, sortExams, type Exam, type ExamType } from "@/lib/exams";
import { shortTime } from "@/lib/schedule";
import { useSingleAction } from "@/hooks/use-single-action";
import { LectureVideoField } from "@/components/admin/LectureVideoField";
import { LtrRange, TimeRange } from "@/components/site/TimeRange";
import { unlinkVideo, uploadVideoFor, validateSignVideo } from "@/lib/sign-links-client";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";

// schedule_exams is newer than the generated database types.
const examDb = supabase as unknown as SupabaseClient;

type Props = {
  /** «فيديو الامتحان» of each exam, by exam id. */
  videos?: Record<string, SignVideoRow>;
  onVideosRefresh?: () => Promise<void>;
};

type Notice = { tone: "error" | "success"; text: string } | null;

const emptyDraft = () => ({
  dept_slug: departments[0]?.slug ?? "",
  year_index: "0",
  exam_type: "theoretical" as ExamType,
  subject_name: "",
  exam_date: "",
  start_time: "09:00",
  end_time: "11:00",
  committee: "",
  room: "",
  seat_from: "",
  seat_to: "",
  seat_count: "",
});

const field = "h-11 w-full rounded-lg border border-input bg-background px-3";
const filterSelect = "h-8 w-full rounded-md border border-input bg-background px-2 text-xs";

/**
 * Admin only: «إدارة جداول الامتحانات», separate from the lectures — its own «إضافة امتحان جديد»
 * form (type, department, year, subject, date, time, committee, room, seats and an optional video),
 * and its own list with edit and delete.
 */
export function ExamsManager({ videos = {}, onVideosRefresh = async () => undefined }: Props) {
  const [exams, setExams] = useState<Exam[]>([]);
  const [loadError, setLoadError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoInput, setVideoInput] = useState(0);
  const [watchingId, setWatchingId] = useState<string | null>(null);
  const [filters, setFilters] = useState({ dept: "", year: "" });
  const [notice, setNotice] = useState<Notice>(null);
  const saving = useSingleAction();

  const refresh = useCallback(async () => {
    const { data, error } = await examDb.from("schedule_exams").select(EXAM_COLUMNS).order("exam_date", { ascending: true }).order("start_time", { ascending: true });
    if (error) {
      console.error("Exams load failed", error);
      setLoadError("تعذر تحميل جداول الامتحانات. اضغط «تحديث القائمة».");
      return;
    }
    setLoadError("");
    setExams((data ?? []) as Exam[]);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const visible = useMemo(
    () => sortExams(exams.filter((exam) => (!filters.dept || exam.dept_slug === filters.dept) && (!filters.year || String(exam.year_index) === filters.year))),
    [exams, filters],
  );

  const set = <K extends keyof ReturnType<typeof emptyDraft>>(key: K, value: ReturnType<typeof emptyDraft>[K]) => setDraft((current) => ({ ...current, [key]: value }));

  function resetForm(close = true) {
    setEditingId(null);
    setDraft(emptyDraft());
    setVideoFile(null);
    setVideoInput((value) => value + 1);
    if (close) setFormOpen(false);
  }

  function openNew() {
    resetForm(false);
    setNotice(null);
    setFormOpen(true);
  }

  function startEdit(exam: Exam) {
    setEditingId(exam.id);
    setDraft({
      dept_slug: exam.dept_slug,
      year_index: String(exam.year_index),
      exam_type: exam.exam_type,
      subject_name: exam.subject_name,
      exam_date: exam.exam_date,
      start_time: shortTime(exam.start_time),
      end_time: shortTime(exam.end_time),
      committee: exam.committee,
      room: exam.room,
      seat_from: exam.seat_from,
      seat_to: exam.seat_to,
      seat_count: exam.seat_count === null ? "" : String(exam.seat_count),
    });
    setVideoFile(null);
    setVideoInput((value) => value + 1);
    setNotice(null);
    setFormOpen(true);
    window.setTimeout(() => document.getElementById("admin-exam-form")?.scrollIntoView?.({ behavior: "smooth", block: "center" }), 0);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subject = draft.subject_name.trim();
    if (!subject) return setNotice({ tone: "error", text: "اكتب اسم المادة." });
    if (!draft.exam_date) return setNotice({ tone: "error", text: "اختر تاريخ الامتحان." });
    if (draft.end_time <= draft.start_time) return setNotice({ tone: "error", text: "وقت نهاية الامتحان يجب أن يكون بعد وقت البداية." });
    const count = draft.seat_count.trim();
    if (count && !/^\d{1,6}$/.test(count)) return setNotice({ tone: "error", text: "العدد يجب أن يكون رقمًا صحيحًا." });
    const videoProblem = videoFile ? validateSignVideo(videoFile) : null;
    if (videoProblem) return setNotice({ tone: "error", text: videoProblem });
    if (!saving.begin()) return;
    setNotice(null);
    const payload = {
      dept_slug: draft.dept_slug,
      year_index: Number(draft.year_index),
      exam_type: draft.exam_type,
      subject_name: subject,
      exam_date: draft.exam_date,
      start_time: draft.start_time,
      end_time: draft.end_time,
      committee: draft.committee.trim(),
      room: draft.room.trim(),
      seat_from: draft.seat_from.trim(),
      seat_to: draft.seat_to.trim(),
      seat_count: count ? Number(count) : null,
    };
    try {
      let id = editingId;
      if (editingId) {
        const { error } = await examDb.from("schedule_exams").update(payload).eq("id", editingId);
        if (error) throw error;
      } else {
        const { data, error } = await examDb.from("schedule_exams").insert(payload).select("id").single();
        if (error) throw error;
        id = (data as { id: string }).id;
      }
      let videoNote = "";
      if (videoFile && id) {
        // The video belongs to exactly this exam (its id); a video saved before is replaced.
        try {
          await uploadVideoFor(examVideoKey(id), {
            label: subject,
            lesson: `${departments.find((item) => item.slug === payload.dept_slug)?.name ?? ""} – ${years[payload.year_index] ?? ""}`,
            description: `${examTypeLabel(payload.exam_type)} · ${formatExamDate(payload.exam_date)}`,
            page: EXAM_VIDEOS_GROUP,
            folder: "exam-videos",
            validate: validateSignVideo,
          }, videoFile);
          videoNote = videos[id] ? " وتم استبدال فيديو الامتحان." : " وتم حفظ فيديو الامتحان.";
        } catch (videoError) {
          console.error("Exam video upload failed", videoError);
          videoNote = " لكن تعذر رفع فيديو الامتحان؛ اضغط «تعديل» واختر الفيديو مرة أخرى ثم «حفظ».";
        }
        await onVideosRefresh().catch((refreshError) => console.error("Videos refresh failed", refreshError));
      }
      await refresh();
      setNotice({ tone: videoNote.includes("تعذر") ? "error" : "success", text: (editingId ? `تم تعديل امتحان «${subject}»` : `تمت إضافة امتحان «${subject}» إلى جدول الامتحانات`) + (videoNote || ".") });
      resetForm();
    } catch (error) {
      console.error("Exam save failed", error);
      setNotice({ tone: "error", text: "تعذر حفظ الامتحان. تحقق من البيانات والاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      saving.setBusy(false);
    }
  }

  async function remove(exam: Exam) {
    const hasVideo = Boolean(videos[exam.id]);
    if (!window.confirm(hasVideo ? `هل أنت متأكد من حذف امتحان «${exam.subject_name}»؟ فيديو الامتحان لن يُحذف، وسيُحفظ في «مكتبة فيديوهات الموقع».` : `هل أنت متأكد من حذف امتحان «${exam.subject_name}»؟`)) return;
    if (!saving.begin()) return;
    setNotice(null);
    try {
      const { error } = await examDb.from("schedule_exams").delete().eq("id", exam.id);
      if (error) throw error;
      if (hasVideo) {
        // Keep the video: it moves to the video library instead of being deleted with the exam.
        await unlinkVideo(examVideoKey(exam.id)).catch((videoError) => console.error("Exam video could not be moved to the library", videoError));
        await onVideosRefresh().catch(() => undefined);
      }
      if (editingId === exam.id) resetForm();
      await refresh();
      setNotice({ tone: "success", text: `تم حذف امتحان «${exam.subject_name}».` });
    } catch (error) {
      console.error("Exam delete failed", error);
      setNotice({ tone: "error", text: "تعذر حذف الامتحان. حاول مرة أخرى." });
    } finally {
      saving.setBusy(false);
    }
  }

  const deptName = (slug: string) => departments.find((item) => item.slug === slug)?.name ?? slug;

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-card p-6" data-admin-exams="">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-gold">جداول الامتحانات</p>
          <h2 className="mt-1 text-xl font-bold text-foreground">إدارة جداول الامتحانات</h2>
          <p className="mt-1 text-sm text-muted-foreground">منفصلة عن المحاضرات: كل إضافة أو تعديل أو حذف يظهر مباشرة في جدول امتحانات الطلاب حسب القسم والفرقة.</p>
        </div>
        {!formOpen && (
          <button type="button" onClick={openNew} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-90">
            <Plus className="size-4" aria-hidden="true" /> إضافة امتحان جديد
          </button>
        )}
      </div>

      {notice && <p role={notice.tone === "error" ? "alert" : "status"} className={notice.tone === "error" ? "rounded-lg bg-destructive/10 p-3 text-sm font-semibold text-destructive" : "rounded-lg bg-success/10 p-3 text-sm font-semibold text-success"}>{notice.text}</p>}

      {formOpen && (
        <form id="admin-exam-form" onSubmit={save} aria-label={editingId ? "تعديل امتحان" : "إضافة امتحان جديد"} className="grid gap-3 rounded-xl border border-primary/20 bg-primary/[0.03] p-4 sm:grid-cols-2 lg:grid-cols-4">
          <h3 className="font-bold text-foreground sm:col-span-2 lg:col-span-4">{editingId ? "تعديل امتحان" : "إضافة امتحان جديد"}</h3>
          <label className="space-y-2 text-sm text-foreground">نوع الامتحان
            <select value={draft.exam_type} onChange={(event) => set("exam_type", event.target.value as ExamType)} className={field}>
              {EXAM_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm text-foreground">القسم
            <select value={draft.dept_slug} onChange={(event) => set("dept_slug", event.target.value)} className={field}>
              {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm text-foreground">الفرقة الدراسية
            <select value={draft.year_index} onChange={(event) => set("year_index", event.target.value)} className={field}>
              {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm text-foreground">المادة
            <input value={draft.subject_name} onChange={(event) => set("subject_name", event.target.value)} maxLength={200} required className={field} />
          </label>
          <label className="space-y-2 text-sm text-foreground">تاريخ الامتحان
            <input type="date" value={draft.exam_date} onChange={(event) => set("exam_date", event.target.value)} required className={field} />
          </label>
          <div className="space-y-2 text-sm text-foreground">
            <span className="block">اليوم</span>
            <p className="flex h-11 items-center rounded-lg border border-input bg-muted px-3 font-semibold" data-exam-day="">{draft.exam_date ? examDayName(draft.exam_date) : "يُحدد تلقائيًا من التاريخ"}</p>
          </div>
          <label className="space-y-2 text-sm text-foreground">من الساعة
            <input type="time" value={draft.start_time} onChange={(event) => set("start_time", event.target.value)} required className={field} />
          </label>
          <label className="space-y-2 text-sm text-foreground">إلى الساعة
            <input type="time" value={draft.end_time} onChange={(event) => set("end_time", event.target.value)} required className={field} />
          </label>
          <label className="space-y-2 text-sm text-foreground sm:col-span-2">مقر اللجنة
            <input value={draft.committee} onChange={(event) => set("committee", event.target.value)} maxLength={160} placeholder="مثال: مبنى الكلية – الدور الثاني" className={field} />
          </label>
          <label className="space-y-2 text-sm text-foreground sm:col-span-2">القاعة
            <input value={draft.room} onChange={(event) => set("room", event.target.value)} maxLength={120} className={field} />
          </label>
          <label className="space-y-2 text-sm text-foreground">أرقام الجلوس من
            <input value={draft.seat_from} onChange={(event) => set("seat_from", event.target.value)} maxLength={40} dir="ltr" className={field} />
          </label>
          <label className="space-y-2 text-sm text-foreground">أرقام الجلوس إلى
            <input value={draft.seat_to} onChange={(event) => set("seat_to", event.target.value)} maxLength={40} dir="ltr" className={field} />
          </label>
          <label className="space-y-2 text-sm text-foreground">العدد
            <input value={draft.seat_count} onChange={(event) => set("seat_count", event.target.value)} inputMode="numeric" maxLength={6} dir="ltr" className={field} />
          </label>
          <LectureVideoField title="فيديو الامتحان" owner="الامتحان" current={editingId ? videos[editingId] ?? null : null} file={videoFile} onFileChange={setVideoFile} inputKey={videoInput} />
          <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
            <button disabled={saving.busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{saving.busy ? (videoFile ? "جارٍ حفظ الامتحان ورفع الفيديو..." : "جارٍ الحفظ...") : editingId ? "حفظ التعديل" : "حفظ الامتحان"}</button>
            <button type="button" onClick={() => resetForm()} className="rounded-xl border border-border px-5 py-3 font-semibold text-foreground">{editingId ? "إلغاء التعديل" : "إغلاق"}</button>
          </div>
        </form>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-foreground">الامتحانات المسجلة ({exams.length})</h3>
          <button type="button" onClick={() => void refresh()} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground">تحديث القائمة</button>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <select value={filters.dept} onChange={(event) => setFilters((current) => ({ ...current, dept: event.target.value }))} aria-label="تصفية الامتحانات حسب القسم" className={filterSelect}>
            <option value="">كل الأقسام</option>
            {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
          <select value={filters.year} onChange={(event) => setFilters((current) => ({ ...current, year: event.target.value }))} aria-label="تصفية الامتحانات حسب الفرقة" className={filterSelect}>
            <option value="">كل الفرق</option>
            {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
          </select>
          <p className="self-center text-xs text-muted-foreground" data-exams-shown="">المعروض: {visible.length} من {exams.length} امتحان</p>
        </div>
        {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
        {exams.length === 0 ? (
          <p className="rounded-xl bg-muted p-5 text-sm text-muted-foreground">لم تتم إضافة امتحانات بعد. اضغط «إضافة امتحان جديد».</p>
        ) : (
          <div className="max-h-[70vh] overflow-auto rounded-xl border border-border">
            <table className="w-full min-w-[860px] border-collapse text-right text-[11px]">
              <thead className="sticky top-0 bg-muted text-foreground">
                <tr>
                  {["اليوم والتاريخ", "الوقت", "المادة", "النوع", "القسم والفرقة", "مقر اللجنة والقاعة", "أرقام الجلوس", "العدد", "إجراءات"].map((title) => <th key={title} scope="col" className="border-b border-border px-2 py-1.5 font-bold">{title}</th>)}
                </tr>
              </thead>
              <tbody>
                {visible.map((exam) => (
                  <tr key={exam.id} className="border-b border-border last:border-0" data-exam-row="">
                    <td className="whitespace-nowrap px-2 py-1.5"><span className="font-semibold">{examDayName(exam.exam_date)}</span> <bdi dir="ltr">{formatExamDate(exam.exam_date)}</bdi></td>
                    <td className="whitespace-nowrap px-2 py-1.5 tabular-nums"><TimeRange start={exam.start_time} end={exam.end_time} /></td>
                    <td className="px-2 py-1.5 font-semibold">{exam.subject_name}{videos[exam.id] && <span className="mr-1 rounded bg-primary/10 px-1 text-[10px] text-primary">فيديو ▶</span>}</td>
                    <td className={`whitespace-nowrap px-2 py-1.5 ${examTypeColor(exam.exam_type)}`} data-exam-type={exam.exam_type}>{examTypeLabel(exam.exam_type)}</td>
                    <td className="px-2 py-1.5">{deptName(exam.dept_slug)} · {years[exam.year_index] ?? ""}</td>
                    <td className="px-2 py-1.5">{[exam.committee, exam.room].filter(Boolean).join(" – ") || "—"}</td>
                    <td className="whitespace-nowrap px-2 py-1.5"><LtrRange from={exam.seat_from} to={exam.seat_to} /></td>
                    <td className="px-2 py-1.5 tabular-nums">{exam.seat_count ?? "—"}</td>
                    <td className="px-2 py-1.5">
                      <div className="flex flex-wrap gap-1">
                        {videos[exam.id]?.video_path && (
                          <button type="button" onClick={() => setWatchingId(watchingId === exam.id ? null : exam.id)} aria-label={`مشاهدة فيديو امتحان ${exam.subject_name}`} className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 font-semibold hover:bg-muted">
                            {watchingId === exam.id ? <X className="size-3" /> : <Play className="size-3" />} فيديو
                          </button>
                        )}
                        <button type="button" onClick={() => startEdit(exam)} disabled={saving.busy} aria-label={`تعديل امتحان ${exam.subject_name}`} className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 font-semibold hover:bg-muted disabled:opacity-50"><Pencil className="size-3" /> تعديل</button>
                        <button type="button" onClick={() => void remove(exam)} disabled={saving.busy} aria-label={`حذف امتحان ${exam.subject_name}`} className="inline-flex h-7 items-center gap-1 rounded-md bg-destructive px-2 font-semibold text-white hover:opacity-90 disabled:opacity-50"><Trash2 className="size-3" /> حذف</button>
                      </div>
                      {watchingId === exam.id && videos[exam.id]?.video_path && (
                        <VideoFrame src={mediaUrl("sign-videos", videos[exam.id]!.video_path!)} controls playsInline preload="metadata" maxHeight="60vh" className="mx-0 mt-1 max-w-64 rounded" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
