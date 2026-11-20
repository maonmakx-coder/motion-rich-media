import { useMemo, useState, type FormEvent } from "react";
import { Eye, EyeOff, FileVideo, Hand, Pencil, Play, Plus, Search, Trash2, X } from "lucide-react";
import { deleteSignVideo, saveSignVideo } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";
import type { SignVideoRow } from "@/lib/site.functions";
import { SIGN_LIBRARY_GROUP, SIGN_LIBRARY_PREFIX } from "@/lib/sign-pages";
import { SIGN_CONTENT_GROUP, uploadLibraryVideo, validateSignVideo } from "@/lib/sign-links-client";
import { departments } from "@/lib/site-data";

type Props = { videos: Record<string, SignVideoRow>; onRefresh: () => Promise<void> };
type Draft = { title: string; category: string; description: string; published: boolean };

const emptyDraft: Draft = { title: "", category: "", description: "", published: true };

/**
 * Admin only (inside «المسؤول»): add sign-language content — title, category, description and the
 * video — and manage the content library. Visitors only watch the published content.
 */
export function SignContentManager({ videos, onRefresh }: Props) {
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [file, setFile] = useState<File | null>(null);
  const [inputVersion, setInputVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ key: string; draft: Draft; file: File | null } | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  const items = useMemo(
    () =>
      Object.entries(videos)
        .filter(([key, row]) => key.startsWith(SIGN_LIBRARY_PREFIX) && row.video_path)
        .map(([key, row]) => ({ key, row, published: row.page === SIGN_CONTENT_GROUP }))
        .sort((a, b) => a.row.label.localeCompare(b.row.label, "ar")),
    [videos],
  );
  const categories = useMemo(() => [...new Set([...departments.map((d) => d.name), ...items.map((item) => item.row.lesson)])].filter(Boolean), [items]);
  const shown = items.filter((item) => !query.trim() || `${item.row.label} ${item.row.lesson} ${item.row.description}`.includes(query.trim()));

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!draft.title.trim()) return setMessage({ tone: "error", text: "اكتب عنوان المحتوى." });
    if (!draft.category.trim()) return setMessage({ tone: "error", text: "اكتب القسم أو التصنيف." });
    if (!file) return setMessage({ tone: "error", text: "اختر ملف فيديو لغة الإشارة (MP4)." });
    const invalid = validateSignVideo(file);
    if (invalid) return setMessage({ tone: "error", text: invalid });
    setBusy(true);
    setMessage(null);
    try {
      await uploadLibraryVideo(file, draft.title, draft);
      await onRefresh();
      setMessage({ tone: "success", text: `تمت إضافة «${draft.title.trim()}» إلى مكتبة إدارة المحتوى.` });
      setDraft(emptyDraft);
      setFile(null);
      setInputVersion((value) => value + 1);
    } catch (error) {
      console.error("Sign content upload failed", error);
      setMessage({ tone: "error", text: "تعذر رفع الفيديو أو حفظ المحتوى. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(key: string, row: SignVideoRow, next: Draft, newFile: File | null) {
    if (!next.title.trim() || !next.category.trim()) return setMessage({ tone: "error", text: "العنوان والقسم مطلوبان." });
    if (newFile) {
      const invalid = validateSignVideo(newFile);
      if (invalid) return setMessage({ tone: "error", text: invalid });
    }
    setBusy(true);
    setMessage(null);
    let uploaded: string | null = null;
    try {
      if (newFile) {
        uploaded = `sign-library/${crypto.randomUUID()}.mp4`;
        const { error } = await supabase.storage.from("sign-videos").upload(uploaded, newFile, { contentType: "video/mp4", upsert: false });
        if (error) throw error;
      }
      await saveSignVideo({
        data: {
          key,
          label: next.title.trim(),
          description: next.description.trim().slice(0, 500),
          lesson: next.category.trim().slice(0, 200),
          page: next.published ? SIGN_CONTENT_GROUP : SIGN_LIBRARY_GROUP,
          video_path: uploaded ?? row.video_path ?? "",
          file_name: newFile?.name ?? row.file_name ?? "video.mp4",
          // A new video drops the old cover; otherwise the cover is kept.
          ...(uploaded ? { thumbnail_path: null } : {}),
        },
      });
      await onRefresh();
      setEditing(null);
      setMessage({ tone: "success", text: "تم حفظ التعديلات." });
    } catch (error) {
      console.error("Sign content update failed", error);
      if (uploaded) await supabase.storage.from("sign-videos").remove([uploaded]);
      setMessage({ tone: "error", text: "تعذر حفظ التعديلات. حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  }

  async function remove(key: string, title: string) {
    if (!window.confirm(`حذف «${title}» من مكتبة المحتوى؟`)) return;
    setBusy(true);
    setMessage(null);
    try {
      await deleteSignVideo({ data: { key } });
      await onRefresh();
      setMessage({ tone: "success", text: `تم حذف «${title}».` });
    } catch (error) {
      console.error("Sign content delete failed", error);
      setMessage({ tone: "error", text: "تعذر الحذف. حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="sign-content-title" className="space-y-6 rounded-2xl border-2 border-primary/25 bg-card p-5 shadow-soft sm:p-6">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-gold"><Hand className="size-4" /> للمسؤول فقط</p>
        <h2 id="sign-content-title" className="mt-1 text-2xl font-bold text-foreground">إدارة محتوى لغة الإشارة</h2>
        <p className="mt-1 text-sm text-muted-foreground">أضف فيديو لغة الإشارة مع عنوانه وقسمه وشرحه. المحتوى المنشور يظهر للطلاب في صفحة «لغة الإشارة»، وكل فيديوهات المكتبة يمكن ربطها بأي جزء من الموقع من لوحة «ربط فيديوهات لغة الإشارة بمحتوى الموقع».</p>
      </div>

      <form onSubmit={add} className="grid gap-4 rounded-2xl border border-border bg-background p-4 sm:p-5 md:grid-cols-2" aria-label="إضافة محتوى لغة الإشارة">
        <label className="space-y-2 text-sm font-semibold text-foreground">
          عنوان المحتوى
          <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} maxLength={200} className="h-11 w-full rounded-lg border border-input bg-background px-3 font-normal" />
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground">
          القسم / التصنيف
          <input value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} list="sign-content-categories" maxLength={200} placeholder="مثال: تكنولوجيا التعليم أو مصطلحات جامعية" className="h-11 w-full rounded-lg border border-input bg-background px-3 font-normal" />
          <datalist id="sign-content-categories">{categories.map((name) => <option key={name} value={name} />)}</datalist>
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground md:col-span-2">
          شرح أو وصف المحتوى
          <textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} maxLength={500} rows={3} className="w-full rounded-lg border border-input bg-background p-3 font-normal" />
        </label>
        <label className="space-y-2 text-sm font-semibold text-foreground">
          رفع ملف الفيديو (MP4 حتى 50 ميجابايت)
          <input key={inputVersion} type="file" accept="video/mp4,.mp4" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="block w-full rounded-lg border border-dashed border-input bg-muted/40 p-2 text-sm font-normal" />
        </label>
        <label className="flex items-center gap-2 self-end text-sm text-foreground">
          <input type="checkbox" checked={draft.published} onChange={(event) => setDraft({ ...draft, published: event.target.checked })} /> متاح للطلاب في صفحة «لغة الإشارة»
        </label>
        <div className="flex flex-wrap items-center gap-3 md:col-span-2">
          <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground disabled:opacity-60">
            <Plus className="size-4" /> {busy ? "جارٍ الحفظ..." : "إضافة المحتوى"}
          </button>
          {message && <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "text-sm font-semibold text-destructive" : "text-sm font-semibold text-success"}>{message.text}</p>}
        </div>
      </form>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-lg font-bold text-foreground"><FileVideo className="size-5 text-primary" /> مكتبة إدارة المحتوى ({items.length})</h3>
          <label className="relative w-full sm:w-72">
            <span className="sr-only">البحث في مكتبة المحتوى</span>
            <Search className="absolute right-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث بالعنوان أو القسم..." className="h-10 w-full rounded-lg border border-input bg-background pr-9 pl-3 text-sm" />
          </label>
        </div>
        {shown.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{items.length === 0 ? "لم يُضف محتوى بعد. أضف أول فيديو من النموذج أعلاه." : "لا يوجد محتوى مطابق للبحث."}</p>
        ) : (
          <ul className="space-y-3" aria-label="مكتبة إدارة المحتوى">
            {shown.map(({ key, row, published }) => {
              const edit = editing?.key === key ? editing : null;
              return (
                <li key={key} className="space-y-3 rounded-xl border border-border bg-background p-4">
                  {edit ? (
                    <div className="grid gap-3 md:grid-cols-2">
                      <label className="space-y-1 text-sm font-semibold text-foreground">عنوان المحتوى<input value={edit.draft.title} onChange={(event) => setEditing({ ...edit, draft: { ...edit.draft, title: event.target.value } })} maxLength={200} className="h-10 w-full rounded-lg border border-input bg-background px-3 font-normal" /></label>
                      <label className="space-y-1 text-sm font-semibold text-foreground">القسم / التصنيف<input value={edit.draft.category} onChange={(event) => setEditing({ ...edit, draft: { ...edit.draft, category: event.target.value } })} list="sign-content-categories" maxLength={200} className="h-10 w-full rounded-lg border border-input bg-background px-3 font-normal" /></label>
                      <label className="space-y-1 text-sm font-semibold text-foreground md:col-span-2">شرح أو وصف المحتوى<textarea value={edit.draft.description} onChange={(event) => setEditing({ ...edit, draft: { ...edit.draft, description: event.target.value } })} maxLength={500} rows={2} className="w-full rounded-lg border border-input bg-background p-2 font-normal" /></label>
                      <label className="space-y-1 text-sm font-semibold text-foreground">استبدال الفيديو (اختياري)<input type="file" accept="video/mp4,.mp4" onChange={(event) => setEditing({ ...edit, file: event.target.files?.[0] ?? null })} className="block w-full text-sm font-normal" /></label>
                      <label className="flex items-center gap-2 self-end text-sm text-foreground"><input type="checkbox" checked={edit.draft.published} onChange={(event) => setEditing({ ...edit, draft: { ...edit.draft, published: event.target.checked } })} /> متاح للطلاب</label>
                      <div className="flex gap-2 md:col-span-2">
                        <button type="button" disabled={busy} onClick={() => void saveEdit(key, row, edit.draft, edit.file)} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-60">حفظ التعديلات</button>
                        <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted">إلغاء</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-foreground">{row.label}</p>
                        <p className="mt-0.5 text-xs"><span className="rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-primary">{row.lesson}</span> <span className={published ? "text-success" : "text-muted-foreground"}>{published ? "منشور في صفحة «لغة الإشارة»" : "غير منشور في صفحة «لغة الإشارة»"}</span></p>
                        {row.description && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{row.description}</p>}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => setPreviewKey(previewKey === key ? null : key)} aria-label={`${previewKey === key ? "إخفاء" : "تشغيل"} ${row.label}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted">{previewKey === key ? <X className="size-3.5" /> : <Play className="size-3.5" />} {previewKey === key ? "إخفاء" : "تشغيل"}</button>
                        <button type="button" disabled={busy} onClick={() => setEditing({ key, draft: { title: row.label, category: row.lesson, description: row.description ?? "", published }, file: null })} aria-label={`تعديل ${row.label}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"><Pencil className="size-3.5" /> تعديل</button>
                        <button type="button" disabled={busy} onClick={() => void saveEdit(key, row, { title: row.label, category: row.lesson, description: row.description ?? "", published: !published }, null)} aria-label={`${published ? "إخفاء" : "نشر"} ${row.label}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50">{published ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} {published ? "إخفاء" : "نشر"}</button>
                        <button type="button" disabled={busy} onClick={() => void remove(key, row.label)} aria-label={`حذف ${row.label}`} className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-2.5 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-50"><Trash2 className="size-3.5" /> حذف</button>
                      </div>
                    </div>
                  )}
                  {previewKey === key && row.video_path && <video src={mediaUrl("sign-videos", row.video_path)} controls autoPlay playsInline className="aspect-video w-full max-w-xl rounded-lg bg-black object-contain" />}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
