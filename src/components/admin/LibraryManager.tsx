import { VideoFrame } from "@/components/site/VideoFrame";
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

// One small size for every button of «المواد المحفوظة».
const materialButton = "inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-border px-1.5 text-[11px] font-semibold leading-none text-foreground hover:bg-muted disabled:opacity-50";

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
  // Filters of «المواد المحفوظة»: "" means every department / every one of the four years.
  const [filterDept, setFilterDept] = useState("");
  const [filterYear, setFilterYear] = useState("");
  const shown = items.filter((item) => (!filterDept || item.dept === filterDept) && (!filterYear || item.study_year === filterYear));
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-bold text-foreground"><FileText className="size-5 text-primary" /> المواد المحفوظة ({shown.length === items.length ? items.length : `${shown.length} من ${items.length}`})</h3>
          <div className="flex flex-wrap gap-2" data-material-filters>
            <select value={filterDept} onChange={(event) => setFilterDept(event.target.value)} aria-label="تصفية المواد حسب القسم" className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">كل الأقسام</option>
              {departments.map((item) => <option key={item.slug} value={item.name}>{item.name}</option>)}
            </select>
            <select value={filterYear} onChange={(event) => setFilterYear(event.target.value)} aria-label="تصفية المواد حسب الفرقة" className="h-9 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">كل الفرق</option>
              {years.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
        </div>
        {items.length > 0 && shown.length === 0 && <p role="status" className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">لا توجد مواد محفوظة لهذا الاختيار.</p>}
        <ul className="space-y-1" aria-label="المواد المحفوظة">
          {shown.map((item) => {
            const video = videos[item.id]?.video_path ? videos[item.id]! : null;
            return (
              <li key={item.id} className="rounded-lg border border-border bg-background px-2 py-1" data-material-row>
                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1 md:grid-cols-[auto_minmax(0,1fr)_auto]">
                  <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary" data-material-thumb aria-hidden="true"><FileText className="size-4" /></span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold leading-5 text-foreground" dir="auto" title={item.title}>{item.title}</p>
                    <p className="flex min-w-0 items-center gap-1 text-[11px] leading-4">
                      <span className="shrink-0 rounded-full bg-primary/10 px-1.5 font-semibold text-primary">{item.dept}</span>
                      <span className="shrink-0 rounded-full bg-gold/15 px-1.5 font-semibold text-terracotta">{item.study_year}</span>
                      <span className={`truncate ${item.file_name ? "text-muted-foreground" : "font-semibold text-destructive"}`} dir="auto" title={item.file_name || undefined}>{item.file_name || "لم يرفع ملف بعد"}</span>
                    </p>
                  </div>
                  <div className="col-span-2 flex flex-nowrap items-center gap-1 overflow-x-auto md:col-span-1 md:justify-end">
                    {item.format && <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">{item.format}</span>}
                    {video && (
                      <span className="flex shrink-0 items-center gap-1" data-testid={`library-video-${item.id}`}>
                        <span className="inline-flex max-w-[9rem] items-center gap-1 truncate text-[11px] font-semibold text-primary" title={video.file_name || "video.mp4"}><FileVideo className="size-3 shrink-0" aria-hidden="true" /> <span className="sr-only">فيديو المحاضرة:</span><span className="truncate" dir="auto">{video.file_name || "video.mp4"}</span></span>
                        <button type="button" onClick={() => setWatchingId(watchingId === item.id ? null : item.id)} aria-label={`مشاهدة فيديو المحاضرة لمادة ${item.title}`} className={materialButton}>{watchingId === item.id ? <X className="size-3" /> : <Play className="size-3" />} {watchingId === item.id ? "إغلاق" : "مشاهدة"}</button>
                        <a href={mediaUrl("sign-videos", video.video_path ?? "", { download: video.file_name || `${item.title}.mp4` })} aria-label={`تحميل فيديو المحاضرة لمادة ${item.title}`} className={materialButton}><Download className="size-3" /> تحميل</a>
                        <button type="button" onClick={() => void deleteVideo(item)} disabled={saving.busy} aria-label={`حذف فيديو المحاضرة لمادة ${item.title}`} className="inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-destructive/40 px-1.5 text-[11px] font-semibold leading-none text-destructive hover:bg-destructive/10 disabled:opacity-50"><Trash2 className="size-3" /> حذف الفيديو</button>
                      </span>
                    )}
                    <button type="button" onClick={() => startEdit(item)} aria-label={`تعديل أو رفع ملف ${item.title}`} className={materialButton}><Pencil className="size-3" /> تعديل / رفع ملف</button>
                    <button type="button" onClick={() => void deleteFile(item)} disabled={saving.busy} aria-label={`حذف ملف ${item.title}`} className="inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-destructive px-1.5 text-[11px] font-bold leading-none text-destructive-foreground hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destructive disabled:opacity-50"><Trash2 className="size-3" aria-hidden="true" /> حذف</button>
                  </div>
                </div>
                {watchingId === item.id && video && <VideoFrame src={mediaUrl("sign-videos", video.video_path ?? "")} controls autoPlay playsInline preload="metadata" maxHeight="60vh" className="mx-0 mt-1.5 max-w-lg rounded-lg" />}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
