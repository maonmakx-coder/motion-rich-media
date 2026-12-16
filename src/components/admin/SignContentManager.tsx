import { VideoFrame } from "@/components/site/VideoFrame";
import { useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, CheckSquare, Eye, EyeOff, FileVideo, Hand, Pencil, Play, Plus, Save, Search, Square, Trash2, X } from "lucide-react";
import { deleteSignVideo, saveSignVideo } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";
import { SIGN_LIBRARY_GROUP, SIGN_LIBRARY_PREFIX } from "@/lib/sign-pages";
import { SIGN_CONTENT_GROUP, uploadCover, uploadLibraryVideo, uploadVideoFile, validateSignVideo } from "@/lib/sign-links-client";
import { departments } from "@/lib/site-data";
import { useSingleAction } from "@/hooks/use-single-action";
import { useFilePreview } from "@/hooks/use-file-preview";
import { resetPublicSignVideos } from "@/lib/public-sign-videos";

type Props = { videos: Record<string, SignVideoRow>; onRefresh: () => Promise<void> };
type Draft = { title: string; category: string; description: string; published: boolean };

const emptyDraft: Draft = { title: "", category: "", description: "", published: true };
const DEFAULT_CATEGORY = "عام";

function LocalPreview({ file, label }: { file: File | null; label: string }) {
  const url = useFilePreview(file);
  if (!url) return null;
  return (
    <div className="space-y-1 md:col-span-2">
      <p className="text-sm font-semibold text-foreground">معاينة الفيديو قبل النشر</p>
      <VideoFrame src={url} controls playsInline aria-label={label} maxHeight="60vh" className="mx-0 max-w-xl rounded-lg" />
    </div>
  );
}

/**
 * Admin only (inside «المسؤول»): «إدارة فيديوهات لغة الإشارة» — upload a video from the computer
 * with its title, watch it before publishing, then edit, hide or delete it. Published videos appear
 * to students on the «لغة الإشارة» page, where they can only watch them.
 */
export function SignContentManager({ videos, onRefresh }: Props) {
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [file, setFile] = useState<File | null>(null);
  const [inputVersion, setInputVersion] = useState(0);
  const { busy, begin, setBusy } = useSingleAction();
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ key: string; draft: Draft; file: File | null } | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  // Videos the administrator ticked to delete; nothing is deleted before «نعم، احذف».
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);

  const items = useMemo(
    () =>
      Object.entries(videos)
        .filter(([key, row]) => key.startsWith(SIGN_LIBRARY_PREFIX) && row.video_path)
        .map(([key, row]) => ({ key, row, published: row.page === SIGN_CONTENT_GROUP }))
        .sort((a, b) => a.row.label.localeCompare(b.row.label, "ar")),
    [videos],
  );
  const publishedCount = items.filter((item) => item.published).length;
  const categories = useMemo(() => [...new Set([...departments.map((d) => d.name), ...items.map((item) => item.row.lesson)])].filter(Boolean), [items]);
  const shown = items.filter((item) => !query.trim() || `${item.row.label} ${item.row.lesson} ${item.row.description}`.includes(query.trim()));
  const chosen = items.filter((item) => selected.has(item.key));
  const allShownSelected = shown.length > 0 && shown.every((item) => selected.has(item.key));

  function toggle(key: string) {
    setConfirming(false);
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleShown() {
    setConfirming(false);
    setSelected((current) => {
      const next = new Set(current);
      for (const item of shown) {
        if (allShownSelected) next.delete(item.key);
        else next.add(item.key);
      }
      return next;
    });
  }

  function closeForm() {
    setFormOpen(false);
    setDraft(emptyDraft);
    setFile(null);
    setInputVersion((value) => value + 1);
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.title.trim()) return setMessage({ tone: "error", text: "اكتب عنوان الفيديو." });
    if (!file) return setMessage({ tone: "error", text: "اختر ملف الفيديو من جهازك (MP4)." });
    const invalid = validateSignVideo(file);
    if (invalid) return setMessage({ tone: "error", text: invalid });
    if (!begin()) return;
    setMessage(null);
    const title = draft.title.trim();
    try {
      await uploadLibraryVideo(file, title, { category: draft.category.trim() || DEFAULT_CATEGORY, description: draft.description, published: draft.published });
      await onRefresh();
      setMessage({ tone: "success", text: draft.published ? `تم حفظ «${title}» ونشره للطلاب في صفحة «لغة الإشارة».` : `تم حفظ «${title}». لن يظهر للطلاب حتى تضغط «نشر».` });
      closeForm();
    } catch (error) {
      console.error("Sign video upload failed", error);
      setMessage({ tone: "error", text: "تعذر رفع الفيديو أو حفظه. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(key: string, row: SignVideoRow, next: Draft, newFile: File | null) {
    if (!next.title.trim()) return setMessage({ tone: "error", text: "عنوان الفيديو مطلوب." });
    if (newFile) {
      const invalid = validateSignVideo(newFile);
      if (invalid) return setMessage({ tone: "error", text: invalid });
    }
    if (!begin()) return;
    setMessage(null);
    let uploaded: string | null = null;
    let cover: string | null = null;
    try {
      if (newFile) {
        uploaded = await uploadVideoFile(newFile);
        cover = await uploadCover(newFile);
      }
      await saveSignVideo({
        data: {
          key,
          label: next.title.trim(),
          description: next.description.trim().slice(0, 500),
          lesson: next.category.trim().slice(0, 200) || DEFAULT_CATEGORY,
          page: next.published ? SIGN_CONTENT_GROUP : SIGN_LIBRARY_GROUP,
          video_path: uploaded ?? row.video_path ?? "",
          file_name: newFile?.name ?? row.file_name ?? "video.mp4",
          // A new video gets a cover from the new video; otherwise the cover is kept.
          ...(uploaded ? { thumbnail_path: cover } : {}),
        },
      });
      await onRefresh();
      setEditing(null);
      setMessage({ tone: "success", text: "تم حفظ التعديلات." });
    } catch (error) {
      console.error("Sign video update failed", error);
      if (uploaded) await supabase.storage.from("sign-videos").remove([uploaded]);
      if (cover) await supabase.storage.from("site-media").remove([cover]);
      setMessage({ tone: "error", text: "تعذر حفظ التعديلات. حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  }

  /** «حذف» beside a video: asks first, like «حذف المحدد». */
  function remove(key: string) {
    setSelected(new Set([key]));
    setConfirming(true);
    setMessage(null);
  }

  /** Deletes only the ticked videos (record, video file and cover, unless used elsewhere). */
  async function deleteChosen() {
    const list = chosen;
    if (!list.length || !begin()) return;
    setMessage(null);
    const failed: string[] = [];
    for (const item of list) {
      try {
        await deleteSignVideo({ data: { key: item.key } });
      } catch (error) {
        console.error("Sign video delete failed", item.key, error);
        failed.push(item.key);
      }
    }
    resetPublicSignVideos();
    try {
      await onRefresh();
    } catch (error) {
      console.error("Sign video list refresh failed", error);
    }
    if (previewKey && list.some((item) => item.key === previewKey && !failed.includes(item.key))) setPreviewKey(null);
    setSelected(new Set(failed));
    setConfirming(false);
    setBusy(false);
    const deleted = list.length - failed.length;
    const names = (keys: string[]) => list.filter((item) => keys.includes(item.key)).map((item) => `«${item.row.label}»`).join("، ");
    setMessage(failed.length
      ? { tone: "error", text: `تم حذف ${deleted.toLocaleString("ar-EG")} من ${list.length.toLocaleString("ar-EG")}. تعذر حذف ${names(failed)}، حاول مرة أخرى.` }
      : { tone: "success", text: `تم حذف ${deleted === 1 ? names(list.map((item) => item.key)) : `${deleted.toLocaleString("ar-EG")} فيديوهات`} من القائمة وقاعدة البيانات، وتحدثت صفحة «لغة الإشارة». باقي الفيديوهات كما هي.` });
  }

  return (
    <section aria-labelledby="sign-content-title" className="space-y-6 rounded-2xl border-2 border-primary/25 bg-card p-5 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-gold"><Hand className="size-4" /> للمسؤول فقط</p>
          <h2 id="sign-content-title" className="mt-1 text-2xl font-bold text-foreground">إدارة فيديوهات لغة الإشارة</h2>
          <p className="mt-1 text-sm text-muted-foreground">ارفع الفيديو من جهازك واكتب عنوانه، وشاهده قبل النشر. الفيديوهات المنشورة تظهر للطلاب تلقائيًا في صفحة «لغة الإشارة» للمشاهدة فقط.</p>
        </div>
        {!formOpen && (
          <button type="button" onClick={() => { setFormOpen(true); setMessage(null); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground shadow-soft hover:brightness-110">
            <Plus className="size-4" /> إضافة فيديو جديد
          </button>
        )}
      </div>

      {formOpen && (
        <form onSubmit={add} className="grid gap-4 rounded-2xl border border-border bg-background p-4 sm:p-5 md:grid-cols-2" aria-label="إضافة فيديو جديد">
          <h3 className="text-lg font-bold text-foreground md:col-span-2">إضافة فيديو جديد</h3>
          <label className="space-y-2 text-sm font-semibold text-foreground">
            عنوان الفيديو
            <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} maxLength={200} placeholder="مثال: التحية" className="h-11 w-full rounded-lg border border-input bg-background px-3 font-normal" />
          </label>
          <label className="space-y-2 text-sm font-semibold text-foreground">
            رفع ملف الفيديو من الكمبيوتر (MP4 حتى 50 ميجابايت)
            <input key={inputVersion} type="file" accept="video/mp4,video/webm,.mp4,.webm" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="block w-full rounded-lg border border-dashed border-input bg-muted/40 p-2 text-sm font-normal" />
          </label>
          <LocalPreview file={file} label="معاينة الفيديو الجديد قبل النشر" />
          <label className="space-y-2 text-sm font-semibold text-foreground">
            القسم / التصنيف (اختياري)
            <input value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} list="sign-content-categories" maxLength={200} placeholder="مثال: تكنولوجيا التعليم أو مصطلحات جامعية" className="h-11 w-full rounded-lg border border-input bg-background px-3 font-normal" />
            <datalist id="sign-content-categories">{categories.map((name) => <option key={name} value={name} />)}</datalist>
          </label>
          <label className="flex items-center gap-2 self-end text-sm text-foreground">
            <input type="checkbox" checked={draft.published} onChange={(event) => setDraft({ ...draft, published: event.target.checked })} /> نشر للطلاب في صفحة «لغة الإشارة» بعد الحفظ
          </label>
          <label className="space-y-2 text-sm font-semibold text-foreground md:col-span-2">
            شرح أو وصف الفيديو (اختياري)
            <textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} maxLength={500} rows={3} className="w-full rounded-lg border border-input bg-background p-3 font-normal" />
          </label>
          <div className="flex flex-wrap items-center gap-3 md:col-span-2">
            <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground disabled:opacity-60">
              <Save className="size-4" /> {busy ? "جارٍ رفع الفيديو وحفظه..." : "حفظ الفيديو"}
            </button>
            <button type="button" onClick={closeForm} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-5 py-3 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-60">
              <X className="size-4" /> إلغاء
            </button>
          </div>
        </form>
      )}

      {message && <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "rounded-lg bg-destructive/10 p-3 text-sm font-semibold text-destructive" : "rounded-lg bg-success/10 p-3 text-sm font-semibold text-success"}>{message.text}</p>}

      <div className="space-y-3">
        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/60 p-3">
            <button type="button" onClick={toggleShown} disabled={!shown.length} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50">
              {allShownSelected ? <CheckSquare className="size-4" aria-hidden="true" /> : <Square className="size-4" aria-hidden="true" />} {allShownSelected ? "إلغاء تحديد الكل" : "تحديد الكل"}
            </button>
            <span className="text-sm text-foreground" data-selected-count>المحدد: {chosen.length.toLocaleString("ar-EG")}</span>
            {chosen.length > 0 && <button type="button" onClick={() => { setSelected(new Set()); setConfirming(false); }} className="inline-flex min-h-9 items-center rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted">إلغاء التحديد</button>}
            <button type="button" onClick={() => { setConfirming(true); setMessage(null); }} disabled={!chosen.length || busy} className="ms-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-destructive px-3 py-1.5 text-sm font-bold text-destructive-foreground disabled:opacity-40">
              <Trash2 className="size-4" aria-hidden="true" /> حذف المحدد ({chosen.length.toLocaleString("ar-EG")})
            </button>
          </div>
        )}
        {confirming && chosen.length > 0 && (
          <div role="alertdialog" aria-labelledby="sign-content-confirm-title" className="space-y-3 rounded-2xl border-2 border-destructive/50 bg-destructive/5 p-4">
            <p id="sign-content-confirm-title" className="flex items-center gap-2 font-bold text-destructive"><AlertTriangle className="size-5" aria-hidden="true" /> هل تريد حذف {chosen.length === 1 ? "هذا الفيديو" : `هذه الفيديوهات (${chosen.length.toLocaleString("ar-EG")})`}؟</p>
            <ul className="list-inside list-disc space-y-1 text-sm text-foreground">
              {chosen.map((item) => <li key={item.key}><span className="font-semibold">{item.row.label}</span>{item.row.lesson ? ` — ${item.row.lesson}` : ""}</li>)}
            </ul>
            <p className="text-sm text-muted-foreground">سيُحذف من القائمة وقاعدة البيانات والتخزين ويختفي من صفحة «لغة الإشارة». لن يُحذف أي فيديو آخر.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void deleteChosen()} disabled={busy} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-destructive px-4 py-2 text-sm font-bold text-destructive-foreground disabled:opacity-50">
                <Trash2 className="size-4" aria-hidden="true" /> {busy ? "جارٍ الحذف..." : "نعم، احذف"}
              </button>
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="inline-flex min-h-10 items-center rounded-lg border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted">إلغاء</button>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-lg font-bold text-foreground"><FileVideo className="size-5 text-primary" /> الفيديوهات المحفوظة ({items.length}، المنشور منها {publishedCount})</h3>
          <label className="relative w-full sm:w-72">
            <span className="sr-only">البحث في الفيديوهات</span>
            <Search className="absolute right-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث بالعنوان أو القسم..." className="h-10 w-full rounded-lg border border-input bg-background pr-9 pl-3 text-sm" />
          </label>
        </div>
        {shown.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{items.length === 0 ? "لا توجد فيديوهات بعد. اضغط «إضافة فيديو جديد» لرفع أول فيديو." : "لا توجد فيديوهات مطابقة للبحث."}</p>
        ) : (
          <ul className="space-y-3" aria-label="الفيديوهات المحفوظة">
            {shown.map(({ key, row, published }) => {
              const edit = editing?.key === key ? editing : null;
              return (
                <li key={key} className={`space-y-3 rounded-xl border p-4 ${selected.has(key) ? "border-destructive/50 bg-destructive/5" : "border-border bg-background"}`}>
                  {edit ? (
                    <div className="grid gap-3 md:grid-cols-2">
                      <label className="space-y-1 text-sm font-semibold text-foreground">عنوان الفيديو<input value={edit.draft.title} onChange={(event) => setEditing({ ...edit, draft: { ...edit.draft, title: event.target.value } })} maxLength={200} className="h-10 w-full rounded-lg border border-input bg-background px-3 font-normal" /></label>
                      <label className="space-y-1 text-sm font-semibold text-foreground">القسم / التصنيف<input value={edit.draft.category} onChange={(event) => setEditing({ ...edit, draft: { ...edit.draft, category: event.target.value } })} list="sign-content-categories" maxLength={200} className="h-10 w-full rounded-lg border border-input bg-background px-3 font-normal" /></label>
                      <label className="space-y-1 text-sm font-semibold text-foreground md:col-span-2">شرح أو وصف الفيديو<textarea value={edit.draft.description} onChange={(event) => setEditing({ ...edit, draft: { ...edit.draft, description: event.target.value } })} maxLength={500} rows={2} className="w-full rounded-lg border border-input bg-background p-2 font-normal" /></label>
                      <label className="space-y-1 text-sm font-semibold text-foreground">استبدال الفيديو بملف جديد (اختياري)<input type="file" accept="video/mp4,video/webm,.mp4,.webm" onChange={(event) => setEditing({ ...edit, file: event.target.files?.[0] ?? null })} className="block w-full text-sm font-normal" /></label>
                      <label className="flex items-center gap-2 self-end text-sm text-foreground"><input type="checkbox" checked={edit.draft.published} onChange={(event) => setEditing({ ...edit, draft: { ...edit.draft, published: event.target.checked } })} /> منشور للطلاب</label>
                      <LocalPreview file={edit.file} label="معاينة الفيديو البديل قبل الحفظ" />
                      <div className="flex gap-2 md:col-span-2">
                        <button type="button" disabled={busy} onClick={() => void saveEdit(key, row, edit.draft, edit.file)} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-60">{busy ? "جارٍ الحفظ..." : "حفظ التعديلات"}</button>
                        <button type="button" disabled={busy} onClick={() => setEditing(null)} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-60">إلغاء</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-start gap-3">
                      <input type="checkbox" checked={selected.has(key)} onChange={() => toggle(key)} aria-label={`تحديد ${row.label}`} className="mt-1 size-5 shrink-0 accent-primary" />
                      {row.thumbnail_path ? (
                        <img src={mediaUrl("site-media", row.thumbnail_path)} alt="" loading="lazy" className="h-16 w-28 shrink-0 rounded-lg bg-muted object-cover" />
                      ) : (
                        <span className="grid h-16 w-28 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Hand className="size-6" aria-hidden="true" /></span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-foreground">{row.label}</p>
                        <p className="mt-0.5 text-xs"><span className="rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-primary">{row.lesson}</span> <span className={published ? "text-success" : "text-muted-foreground"}>{published ? "منشور في صفحة «لغة الإشارة»" : "غير منشور في صفحة «لغة الإشارة»"}</span></p>
                        {row.description && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{row.description}</p>}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => setPreviewKey(previewKey === key ? null : key)} aria-label={`${previewKey === key ? "إخفاء" : "مشاهدة"} ${row.label}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted">{previewKey === key ? <X className="size-3.5" /> : <Play className="size-3.5" />} {previewKey === key ? "إغلاق" : "مشاهدة"}</button>
                        <button type="button" disabled={busy} onClick={() => setEditing({ key, draft: { title: row.label, category: row.lesson, description: row.description ?? "", published }, file: null })} aria-label={`تعديل ${row.label}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"><Pencil className="size-3.5" /> تعديل</button>
                        <button type="button" disabled={busy} onClick={() => void saveEdit(key, row, { title: row.label, category: row.lesson, description: row.description ?? "", published: !published }, null)} aria-label={`${published ? "إخفاء" : "نشر"} ${row.label}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50">{published ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} {published ? "إخفاء" : "نشر"}</button>
                        <button type="button" disabled={busy} onClick={() => remove(key)} aria-label={`حذف ${row.label}`} className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-2.5 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-50"><Trash2 className="size-3.5" /> حذف</button>
                      </div>
                    </div>
                  )}
                  {previewKey === key && row.video_path && <VideoFrame src={mediaUrl("sign-videos", row.video_path)} controls autoPlay playsInline maxHeight="60vh" className="mx-0 max-w-xl rounded-lg" />}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
