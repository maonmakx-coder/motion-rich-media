import { useMemo, useState, type FormEvent } from "react";
import { BookOpen, FileText, FileVideo, Hand, Pencil, Play, Save, Upload, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";
import { departments, years } from "@/lib/site-data";
import { LIBRARY_VIDEO_PREFIX, LIBRARY_VIDEOS_GROUP, formatFileSize, libraryVideoKey, videosById } from "@/lib/content-videos";
import { uploadVideoFor, validateSignVideo } from "@/lib/sign-links-client";
import { useSingleAction } from "@/hooks/use-single-action";
import { documentType } from "@/lib/library-documents";
import { useFilePreview } from "@/hooks/use-file-preview";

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
  videos: Record<string, SignVideoRow>;
  onRefreshVideos: () => Promise<void>;
};

type Notice = { tone: "error" | "success"; text: string } | null;

const emptyDraft = { title: "", dept: departments[0]?.name ?? "", year: years[0] ?? "" };

function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return <p role={notice.tone === "error" ? "alert" : "status"} className={notice.tone === "error" ? "rounded-lg bg-destructive/10 p-3 text-sm font-semibold text-destructive" : "rounded-lg bg-success/10 p-3 text-sm font-semibold text-success"}>{notice.text}</p>;
}

/**
 * Admin only: «ملفات المكتبة التعليمية» in one section — the subject's data (subject ID, department,
 * year) saved with «حفظ» together with its PDF or Word file, and, separately, sign-language videos
 * for library subjects, which students open with «مشاهدة الفيديو» on the subject's card.
 */
export function LibraryManager({ items, onRefresh, videos, onRefreshVideos }: Props) {
  const [draft, setDraft] = useState(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [documentInput, setDocumentInput] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);
  const saving = useSingleAction();

  const [videoItemId, setVideoItemId] = useState("");
  const [videoTitle, setVideoTitle] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoInput, setVideoInput] = useState(0);
  const [videoNotice, setVideoNotice] = useState<Notice>(null);
  const [watchingId, setWatchingId] = useState<string | null>(null);
  const uploading = useSingleAction();
  const videoPreview = useFilePreview(videoFile);

  const libraryVideos = useMemo(() => videosById(videos, LIBRARY_VIDEO_PREFIX), [videos]);
  const editing = editingId ? items.find((item) => item.id === editingId) ?? null : null;
  const videoItem = items.find((item) => item.id === videoItemId) ?? null;
  const videoCurrent = videoItem ? libraryVideos[videoItem.id] ?? null : null;
  const savedVideos = items.filter((item) => libraryVideos[item.id]);

  function resetDraft() {
    setEditingId(null);
    setDraft(emptyDraft);
    setDocumentFile(null);
    setDocumentInput((value) => value + 1);
  }

  function startEdit(item: LibraryItem) {
    setEditingId(item.id);
    setDraft({ title: item.title, dept: item.dept, year: item.study_year });
    setDocumentFile(null);
    setDocumentInput((value) => value + 1);
    setNotice(null);
    document.getElementById("library-files-form")?.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title) return setNotice({ tone: "error", text: "أدخل ID المادة." });
    if (!draft.dept || !draft.year) return setNotice({ tone: "error", text: "اختر القسم والفرقة." });
    const type = documentFile ? documentType(documentFile) : null;
    if (type && "error" in type) return setNotice({ tone: "error", text: type.error });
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
      await onRefresh();
      setNotice({ tone: "success", text: documentFile ? `تم حفظ بيانات المادة «${title}» ورفع الملف.` : `تم حفظ بيانات المادة «${title}».` });
      resetDraft();
    } catch (error) {
      console.error("Library subject save failed", error);
      if (uploadedPath) await supabase.storage.from("documents").remove([uploadedPath]);
      setNotice({ tone: "error", text: "تعذر حفظ بيانات المادة أو الملف. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      saving.setBusy(false);
    }
  }

  async function saveVideo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!videoItem) return setVideoNotice({ tone: "error", text: "اختر المادة التي يشرحها الفيديو." });
    if (!videoFile) return setVideoNotice({ tone: "error", text: "اختر ملف الفيديو من جهازك (MP4)." });
    const invalid = validateSignVideo(videoFile);
    if (invalid) return setVideoNotice({ tone: "error", text: invalid });
    if (videoCurrent && !window.confirm(`استبدال فيديو لغة الإشارة الحالي للمادة «${videoItem.title}» بالملف الجديد؟`)) return;
    if (!uploading.begin()) return;
    setVideoNotice(null);
    try {
      await uploadVideoFor(libraryVideoKey(videoItem.id), {
        label: videoTitle.trim() || `شرح «${videoItem.title}» بلغة الإشارة`,
        lesson: `${videoItem.dept} – ${videoItem.study_year}`,
        description: videoItem.title,
        page: LIBRARY_VIDEOS_GROUP,
        folder: "library-videos",
      }, videoFile);
      await onRefreshVideos();
      setVideoNotice({ tone: "success", text: `تم حفظ فيديو لغة الإشارة للمادة «${videoItem.title}». يظهر للطلاب بزر «مشاهدة الفيديو» على بطاقة المادة في صفحة المكتبة.` });
      setVideoFile(null);
      setVideoTitle("");
      setVideoInput((value) => value + 1);
    } catch (error) {
      console.error("Library video upload failed", error);
      setVideoNotice({ tone: "error", text: "تعذر رفع الفيديو أو حفظه. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      uploading.setBusy(false);
    }
  }

  const fieldClass = "h-11 w-full rounded-lg border border-input bg-background px-3 font-normal";

  return (
    <section aria-labelledby="library-files-title" className="space-y-6 rounded-2xl border border-border bg-card p-6">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-gold"><BookOpen className="size-4" /> المكتبة التعليمية</p>
        <h2 id="library-files-title" className="mt-1 text-xl font-bold text-foreground">ملفات المكتبة التعليمية</h2>
        <p className="mt-1 text-sm text-muted-foreground">أدخل بيانات المادة وارفع ملفها (PDF أو Word حتى 50 ميجابايت) ثم اضغط «حفظ». الملفات الموجودة تبقى كما هي.</p>
      </div>

      <form id="library-files-form" onSubmit={save} className="grid gap-3 rounded-xl border border-border bg-background p-4 md:grid-cols-3" aria-label="بيانات المادة">
        <h3 className="font-bold text-foreground md:col-span-3">{editing ? `تعديل بيانات المادة «${editing.title}»` : "بيانات المادة"}</h3>
        <label className="space-y-2 text-sm font-semibold text-foreground">
          المادة (ID المادة)
          <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} maxLength={200} placeholder="مثال: EDT101" dir="auto" className={fieldClass} />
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
                <p className="text-xs text-muted-foreground">{item.dept} · {item.study_year} · {item.file_name || "لم يرفع ملف بعد"}{libraryVideos[item.id] ? " · فيديو لغة إشارة ▶" : ""}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{item.format}</span>
                <button type="button" onClick={() => startEdit(item)} aria-label={`تعديل أو رفع ملف ${item.title}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"><Pencil className="size-3.5" /> تعديل / رفع ملف</button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-4 rounded-xl border-2 border-gold/40 bg-gold/5 p-4" aria-labelledby="library-videos-title">
        <div>
          <h3 id="library-videos-title" className="flex items-center gap-2 text-lg font-bold text-foreground"><Hand className="size-5 text-gold" /> فيديوهات لغة الإشارة للمكتبة</h3>
          <p className="mt-1 text-sm text-muted-foreground">منفصلة عن ملفات PDF وWord. اختر المادة وارفع فيديو الشرح (MP4 حتى 50 ميجابايت)؛ يظهر للطلاب زر «مشاهدة الفيديو» على بطاقة المادة في صفحة المكتبة.</p>
        </div>
        <form onSubmit={saveVideo} className="grid gap-3 md:grid-cols-2" aria-label="فيديو لغة الإشارة للمكتبة">
          <label className="space-y-2 text-sm font-semibold text-foreground">
            المادة
            <select value={videoItemId} onChange={(event) => { setVideoItemId(event.target.value); setVideoNotice(null); }} className={fieldClass}>
              <option value="">اختر المادة</option>
              {items.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.dept} · {item.study_year}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm font-semibold text-foreground">
            عنوان الفيديو (اختياري)
            <input value={videoTitle} onChange={(event) => setVideoTitle(event.target.value)} maxLength={200} placeholder={videoItem ? `شرح «${videoItem.title}» بلغة الإشارة` : "مثال: شرح المادة بلغة الإشارة"} className={fieldClass} />
          </label>
          <label className="space-y-2 text-sm font-semibold text-foreground md:col-span-2">
            {videoCurrent ? "استبدال فيديو لغة الإشارة (MP4 حتى 50 ميجابايت)" : "ملف فيديو لغة الإشارة (MP4 حتى 50 ميجابايت)"}
            <input key={videoInput} type="file" accept="video/mp4,.mp4" onChange={(event) => setVideoFile(event.target.files?.[0] ?? null)} className="block w-full rounded-lg border border-dashed border-input bg-background p-2 text-sm font-normal" />
          </label>
          {videoFile && <p className="text-sm text-foreground md:col-span-2">الفيديو المختار: <span className="font-bold" dir="auto">{videoFile.name}</span> <span className="text-muted-foreground">({formatFileSize(videoFile.size)})</span></p>}
          {videoPreview && <video src={videoPreview} controls playsInline aria-label="معاينة فيديو المكتبة قبل الحفظ" className="aspect-video w-full max-w-lg rounded-lg bg-black object-contain md:col-span-2" />}
          {videoCurrent && !videoFile && <p className="text-sm text-muted-foreground md:col-span-2">لهذه المادة فيديو محفوظ: <span dir="auto">{videoCurrent.file_name}</span>. اختر ملفًا جديدًا لاستبداله.</p>}
          <div className="flex flex-wrap gap-2 md:col-span-2">
            <button type="submit" disabled={uploading.busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground disabled:opacity-60"><Upload className="size-4" /> {uploading.busy ? "جارٍ رفع الفيديو..." : videoCurrent ? "استبدال الفيديو" : "حفظ الفيديو"}</button>
          </div>
          <div className="md:col-span-2"><NoticeLine notice={videoNotice} /></div>
        </form>

        <div className="space-y-2">
          <h4 className="flex items-center gap-2 text-sm font-bold text-foreground"><FileVideo className="size-4 text-primary" /> الفيديوهات المحفوظة للمكتبة ({savedVideos.length})</h4>
          {savedVideos.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">لم يُحفظ فيديو لغة إشارة لأي مادة بعد.</p>
          ) : (
            <ul className="space-y-2" aria-label="الفيديوهات المحفوظة للمكتبة">
              {savedVideos.map((item) => {
                const row = libraryVideos[item.id]!;
                return (
                  <li key={item.id} className="space-y-2 rounded-lg border border-border bg-background p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground" dir="auto">{row.label}</p>
                        <p className="text-xs text-muted-foreground">{item.title} · {item.dept} · {item.study_year}</p>
                      </div>
                      <button type="button" onClick={() => setWatchingId(watchingId === item.id ? null : item.id)} aria-label={`${watchingId === item.id ? "إغلاق" : "مشاهدة"} فيديو ${item.title}`} className="inline-flex items-center gap-1 rounded-lg bg-gold px-3 py-1.5 text-xs font-bold text-gold-foreground hover:brightness-105">
                        {watchingId === item.id ? <X className="size-3.5" /> : <Play className="size-3.5 fill-current" />} {watchingId === item.id ? "إغلاق" : "مشاهدة الفيديو"}
                      </button>
                    </div>
                    {watchingId === item.id && row.video_path && <video src={mediaUrl("sign-videos", row.video_path)} controls autoPlay playsInline className="aspect-video w-full max-w-lg rounded-lg bg-black object-contain" />}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
