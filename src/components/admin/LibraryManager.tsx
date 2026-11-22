import { useState, type FormEvent } from "react";
import { BookOpen, Download, FileText, FileVideo, Pencil, Play, Save, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { departments, years } from "@/lib/site-data";
import { LIBRARY_LECTURE_VIDEOS_GROUP, formatFileSize, libraryLectureVideoKey } from "@/lib/content-videos";
import { useSingleAction } from "@/hooks/use-single-action";
import { documentType } from "@/lib/library-documents";
import { LectureVideoField } from "@/components/admin/LectureVideoField";
import { unlinkVideo, uploadVideoFor, validateSignVideo } from "@/lib/sign-links-client";
import { deleteSignVideo } from "@/lib/admin.functions";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";

export type LibraryItem = {
  id: string;
  title: string;
  dept: string;
  study_year: string;
  item_type: string;
  format: string;
  file_path: string | null;
  file_name: string | null;
};

type Props = {
  items: LibraryItem[];
  onRefresh: () => Promise<void>;
  /** «فيديو المحاضرة» of each subject, by subject id. */
  videos?: Record<string, SignVideoRow>;
  onVideosRefresh?: () => Promise<void>;
};

type Notice = { tone: "error" | "success"; text: string } | null;

const emptyDraft = { title: "", dept: departments[0]?.name ?? "", year: years[0] ?? "" };

function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return <p role={notice.tone === "error" ? "alert" : "status"} className={notice.tone === "error" ? "rounded-lg bg-destructive/10 p-3 text-sm font-semibold text-destructive" : "rounded-lg bg-success/10 p-3 text-sm font-semibold text-success"}>{notice.text}</p>;
}

/**
 * Admin only: «ملفات المكتبة التعليمية» in one section — the subject's data (subject name, department,
 * year) saved with «حفظ» together with its PDF or Word file. Each entry can be edited or have its
 * file replaced («تعديل / رفع ملف»), or be deleted («حذف», after confirming).
 */
export function LibraryManager({ items, onRefresh, videos = {}, onVideosRefresh = async () => undefined }: Props) {
  const [draft, setDraft] = useState(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [documentInput, setDocumentInput] = useState(0);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoInput, setVideoInput] = useState(0);
  const [watchingId, setWatchingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const saving = useSingleAction();

  const editing = editingId ? items.find((item) => item.id === editingId) ?? null : null;

  function resetDraft() {
    setEditingId(null);
    setDraft(emptyDraft);
    setDocumentFile(null);
    setDocumentInput((value) => value + 1);
    setVideoFile(null);
    setVideoInput((value) => value + 1);
  }

  function startEdit(item: LibraryItem) {
    setEditingId(item.id);
    setDraft({ title: item.title, dept: item.dept, year: item.study_year });
    setDocumentFile(null);
    setDocumentInput((value) => value + 1);
    setVideoFile(null);
    setVideoInput((value) => value + 1);
    setNotice(null);
    document.getElementById("library-files-form")?.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title) return setNotice({ tone: "error", text: "اكتب اسم المادة." });
    if (!draft.dept || !draft.year) return setNotice({ tone: "error", text: "اختر القسم والفرقة." });
    const type = documentFile ? documentType(documentFile) : null;
    if (type && "error" in type) return setNotice({ tone: "error", text: type.error });
    const videoProblem = videoFile ? validateSignVideo(videoFile) : null;
    if (videoProblem) return setNotice({ tone: "error", text: videoProblem });
    if (!saving.begin()) return;
    setNotice(null);
    let uploadedPath: string | null = null;
    try {
      // The same subject (ID, department and year) is updated, never added twice.
      const existing = editing ?? items.find((item) => item.title.trim() === title && item.dept === draft.dept && item.study_year === draft.year) ?? null;
      let id = existing?.id ?? null;
      if (existing) {
        const { error } = await supabase.from("library_items").update({ title, dept: draft.dept, study_year: draft.year }).eq("id", existing.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("library_items")
          .insert({ title, dept: draft.dept, study_year: draft.year, item_type: "محاضرة", format: type && !("error" in type) ? type.format : "PDF" })
          .select("id")
          .single();
        if (error) throw error;
        id = data.id;
      }
      if (documentFile && type && !("error" in type) && id) {
        uploadedPath = `library/${crypto.randomUUID()}.${type.extension}`;
        const { error: uploadError } = await supabase.storage.from("documents").upload(uploadedPath, documentFile, { contentType: type.mime, upsert: false });
        if (uploadError) throw uploadError;
        const { error } = await supabase.from("library_items").update({ file_path: uploadedPath, file_name: documentFile.name, format: type.format }).eq("id", id);
        if (error) throw error;
        // The replaced file is removed only after the new one is saved.
        if (existing?.file_path && existing.file_path !== uploadedPath) await supabase.storage.from("documents").remove([existing.file_path]);
        uploadedPath = null;
      }
      let videoNote = "";
      if (videoFile && id) {
        // The video is linked to exactly this subject (its id, department and year); a saved one is replaced.
        try {
          await uploadVideoFor(libraryLectureVideoKey(id), { label: title, lesson: `${draft.dept} – ${draft.year}`, page: LIBRARY_LECTURE_VIDEOS_GROUP, folder: "library-lecture-videos", validate: validateSignVideo }, videoFile);
          videoNote = videos[id] ? " وتم استبدال فيديو المحاضرة." : " وتم حفظ فيديو المحاضرة.";
        } catch (videoError) {
          console.error("Library lecture video upload failed", videoError);
          videoNote = " لكن تعذر رفع فيديو المحاضرة؛ اضغط «تعديل / رفع ملف» واختر الفيديو مرة أخرى ثم «حفظ».";
        }
        await onVideosRefresh().catch((refreshError) => console.error("Videos refresh failed", refreshError));
      }
      await onRefresh();
      setNotice({ tone: videoNote.includes("تعذر") ? "error" : "success", text: (documentFile ? `تم حفظ بيانات المادة «${title}» ورفع الملف` : `تم حفظ بيانات المادة «${title}»`) + (videoNote || ".") });
      resetDraft();
    } catch (error) {
      console.error("Library subject save failed", error);
      if (uploadedPath) await supabase.storage.from("documents").remove([uploadedPath]);
      setNotice({ tone: "error", text: "تعذر حفظ بيانات المادة أو الملف. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      saving.setBusy(false);
    }
  }

  async function deleteFile(item: LibraryItem) {
    const hasVideo = Boolean(videos[item.id]);
    if (!window.confirm(hasVideo ? "هل أنت متأكد من حذف هذا الملف؟ فيديو المحاضرة لن يُحذف، وسيُحفظ في «إدارة فيديوهات لغة الإشارة» (غير منشور)." : "هل أنت متأكد من حذف هذا الملف؟")) return;
    if (!saving.begin()) return;
    setNotice(null);
    try {
      // Removes this entry from the database and the list, then its stored PDF / Word file (if any).
      const { error } = await supabase.from("library_items").delete().eq("id", item.id);
      if (error) throw error;
      if (item.file_path) {
        const { error: storageError } = await supabase.storage.from("documents").remove([item.file_path]);
        if (storageError) console.error("Library file could not be removed from storage", storageError);
      }
      if (hasVideo) {
        // Keep the lecture video: it moves to the video library instead of being deleted with the subject.
        await unlinkVideo(libraryLectureVideoKey(item.id)).catch((videoError) => console.error("Library lecture video could not be moved to the library", videoError));
        await onVideosRefresh().catch(() => undefined);
      }
      if (editingId === item.id) resetDraft();
      await onRefresh();
      setNotice({ tone: "success", text: `تم حذف «${item.title}» من ملفات المكتبة.` });
    } catch (error) {
      console.error("Library file delete failed", error);
      setNotice({ tone: "error", text: "تعذر حذف الملف. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      saving.setBusy(false);
    }
  }

  async function deleteVideo(item: LibraryItem) {
    if (!window.confirm(`هل أنت متأكد من حذف فيديو المحاضرة لمادة «${item.title}»؟ ملف المادة لن يُحذف.`)) return;
    if (!saving.begin()) return;
    setNotice(null);
    try {
      await deleteSignVideo({ data: { key: libraryLectureVideoKey(item.id) } });
      if (watchingId === item.id) setWatchingId(null);
      await onVideosRefresh();
      setNotice({ tone: "success", text: `تم حذف فيديو المحاضرة لمادة «${item.title}».` });
    } catch (error) {
      console.error("Library lecture video delete failed", error);
      setNotice({ tone: "error", text: "تعذر حذف فيديو المحاضرة. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      saving.setBusy(false);
    }
  }

  const fieldClass = "h-11 w-full rounded-lg border border-input bg-background px-3 font-normal";

  return (
    <section aria-labelledby="library-files-title" className="space-y-6 rounded-2xl border border-border bg-card p-6">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-gold"><BookOpen className="size-4" /> المكتبة التعليمية</p>
        <h2 id="library-files-title" className="mt-1 text-xl font-bold text-foreground">ملفات المكتبة التعليمية</h2>
        <p className="mt-1 text-sm text-muted-foreground">أدخل بيانات المادة وارفع ملفها (PDF أو Word حتى 50 ميجابايت) وفيديو المحاضرة إن وُجد (MP4 حتى 50 ميجابايت) ثم اضغط «حفظ». الملفات الموجودة تبقى كما هي.</p>
      </div>

      <form id="library-files-form" onSubmit={save} className="grid gap-3 rounded-xl border border-border bg-background p-4 md:grid-cols-3" aria-label="بيانات المادة">
        <h3 className="font-bold text-foreground md:col-span-3">{editing ? `تعديل بيانات المادة «${editing.title}»` : "بيانات المادة"}</h3>
        <label className="space-y-2 text-sm font-semibold text-foreground">
          المادة
          <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} maxLength={200} placeholder="اكتب اسم المادة" dir="auto" className={fieldClass} />
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground">
          القسم
          <select value={draft.dept} onChange={(event) => setDraft({ ...draft, dept: event.target.value })} className={fieldClass}>
            {departments.map((item) => <option key={item.slug} value={item.name}>{item.name}</option>)}
            {draft.dept && !departments.some((item) => item.name === draft.dept) && <option value={draft.dept}>{draft.dept}</option>}
          </select>
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground">
          الفرقة
          <select value={draft.year} onChange={(event) => setDraft({ ...draft, year: event.target.value })} className={fieldClass}>
            {years.map((item) => <option key={item} value={item}>{item}</option>)}
            {draft.year && !years.includes(draft.year) && <option value={draft.year}>{draft.year}</option>}
          </select>
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground md:col-span-3">
          {editing?.file_path ? "استبدال ملف المادة – PDF أو Word حتى 50 ميجابايت (اختياري)" : "ملف المادة – PDF أو Word حتى 50 ميجابايت (اختياري)"}
          <input key={documentInput} type="file" accept="application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.doc,.docx" onChange={(event) => setDocumentFile(event.target.files?.[0] ?? null)} className="block w-full rounded-lg border border-dashed border-input bg-muted/40 p-2 text-sm font-normal" />
        </label>
        {documentFile && <p className="text-sm text-foreground md:col-span-3">الملف المختار: <span className="font-bold" dir="auto">{documentFile.name}</span> <span className="text-muted-foreground">({formatFileSize(documentFile.size)})</span></p>}
        {editing?.file_name && !documentFile && <p className="text-sm text-muted-foreground md:col-span-3">الملف الحالي: <span dir="auto">{editing.file_name}</span></p>}
        <LectureVideoField current={editing ? videos[editing.id] ?? null : null} file={videoFile} onFileChange={setVideoFile} inputKey={videoInput} className="md:col-span-3" owner="المادة" />
        <div className="flex flex-wrap gap-2 md:col-span-3">
          <button type="submit" disabled={saving.busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground disabled:opacity-60"><Save className="size-4" /> {saving.busy ? "جارٍ الحفظ..." : "حفظ"}</button>
          {editing && <button type="button" onClick={resetDraft} disabled={saving.busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-5 py-3 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-60"><X className="size-4" /> إلغاء التعديل</button>}
        </div>
        <div className="md:col-span-3"><NoticeLine notice={notice} /></div>
      </form>

      <div className="space-y-2">
        <h3 className="flex items-center gap-2 font-bold text-foreground"><FileText className="size-5 text-primary" /> المواد المحفوظة ({items.length})</h3>
        <ul className="space-y-2" aria-label="المواد المحفوظة">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground" dir="auto">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.dept} · {item.study_year} · {item.file_name || "لم يرفع ملف بعد"}</p>
                {videos[item.id]?.video_path && (
                  <div className="mt-2 flex flex-wrap items-center gap-2" data-testid={`library-video-${item.id}`}>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary"><FileVideo className="size-3.5" aria-hidden="true" /> فيديو المحاضرة: <span dir="auto">{videos[item.id]!.file_name || "video.mp4"}</span></span>
                    <button type="button" onClick={() => setWatchingId(watchingId === item.id ? null : item.id)} aria-label={`مشاهدة فيديو المحاضرة لمادة ${item.title}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-semibold text-foreground hover:bg-muted">{watchingId === item.id ? <X className="size-3.5" /> : <Play className="size-3.5" />} {watchingId === item.id ? "إغلاق" : "مشاهدة"}</button>
                    <a href={mediaUrl("sign-videos", (videos[item.id]!.video_path ?? ""), { download: videos[item.id]!.file_name || `${item.title}.mp4` })} aria-label={`تحميل فيديو المحاضرة لمادة ${item.title}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-semibold text-foreground hover:bg-muted"><Download className="size-3.5" /> تحميل</a>
                    <button type="button" onClick={() => void deleteVideo(item)} disabled={saving.busy} aria-label={`حذف فيديو المحاضرة لمادة ${item.title}`} className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-2 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-50"><Trash2 className="size-3.5" /> حذف الفيديو</button>
                  </div>
                )}
                {watchingId === item.id && videos[item.id]?.video_path && <video src={mediaUrl("sign-videos", (videos[item.id]!.video_path ?? ""))} controls autoPlay playsInline preload="metadata" className="mt-2 aspect-video w-full max-w-lg rounded-lg bg-black object-contain" />}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{item.format}</span>
                <button type="button" onClick={() => startEdit(item)} aria-label={`تعديل أو رفع ملف ${item.title}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"><Pencil className="size-3.5" /> تعديل / رفع ملف</button>
                <button type="button" onClick={() => void deleteFile(item)} disabled={saving.busy} aria-label={`حذف ملف ${item.title}`} className="inline-flex items-center gap-1 rounded-lg bg-destructive px-2.5 py-1.5 text-xs font-bold text-destructive-foreground shadow-sm hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destructive disabled:opacity-50"><Trash2 className="size-3.5" aria-hidden="true" /> حذف</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
