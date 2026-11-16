import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { mediaUrl } from "@/lib/media";

type NewsRow = {
  id: string;
  title: string;
  body: string;
  tag: string;
  published_on: string;
  urgent: boolean;
  published: boolean;
  image_path: string | null;
  created_at: string;
};

type NewsDraft = {
  title: string;
  body: string;
  tag: string;
  published_on: string;
  urgent: boolean;
  published: boolean;
};

const newDraft = (): NewsDraft => ({
  title: "",
  body: "",
  tag: "عام",
  published_on: new Date().toISOString().slice(0, 10),
  urgent: false,
  published: true,
});

export function NewsManager() {
  const [rows, setRows] = useState<NewsRow[]>([]);
  const [draft, setDraft] = useState<NewsDraft>(newDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [currentImage, setCurrentImage] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    const { data, error } = await supabase
      .from("news_items")
      .select("id,title,body,tag,published_on,urgent,published,image_path,created_at")
      .order("published_on", { ascending: false });
    if (error) throw error;
    setRows((data ?? []) as NewsRow[]);
  }, []);

  useEffect(() => {
    refresh().catch((error) => {
      console.error("News manager load failed", error);
      setMessage("تعذر تحميل الأخبار من قاعدة البيانات.");
    });
  }, [refresh]);

  function update<K extends keyof NewsDraft>(key: K, value: NewsDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function edit(row: NewsRow) {
    setEditingId(row.id);
    setCurrentImage(row.image_path);
    setImageFile(null);
    setDraft({
      title: row.title,
      body: row.body,
      tag: row.tag,
      published_on: row.published_on,
      urgent: row.urgent,
      published: row.published,
    });
    setMessage("");
  }

  function reset() {
    setEditingId(null);
    setCurrentImage(null);
    setImageFile(null);
    setDraft(newDraft());
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.title.trim() || !draft.body.trim() || !draft.published_on) {
      setMessage("أدخل عنوان الخبر والتفاصيل وتاريخ النشر.");
      return;
    }
    if (imageFile && (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(imageFile.type) || imageFile.size > 10 * 1024 * 1024)) {
      setMessage("يسمح بصور JPG وPNG وWEBP وAVIF حتى 10 ميجابايت.");
      return;
    }

    setBusy(true);
    setMessage("");
    let uploadedPath: string | null = null;
    try {
      if (imageFile) {
        const extension = imageFile.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "jpg";
        uploadedPath = `news/${crypto.randomUUID()}.${extension}`;
        const { error } = await supabase.storage.from("site-media").upload(uploadedPath, imageFile, {
          contentType: imageFile.type,
          upsert: false,
        });
        if (error) throw error;
      }

      const payload = {
        title: draft.title.trim(),
        body: draft.body.trim(),
        tag: draft.tag.trim() || "عام",
        published_on: draft.published_on,
        urgent: draft.urgent,
        published: draft.published,
        image_path: uploadedPath ?? currentImage,
      };

      const result = editingId
        ? await supabase.from("news_items").update(payload).eq("id", editingId)
        : await supabase.from("news_items").insert(payload);
      if (result.error) throw result.error;

      await refresh();
      reset();
      setMessage(editingId ? "تم تحديث الخبر." : "تمت إضافة الخبر.");
    } catch (error) {
      if (uploadedPath) await supabase.storage.from("site-media").remove([uploadedPath]);
      console.error("News save failed", error);
      setMessage("تعذر حفظ الخبر. تحقق من الاتصال وصلاحية الإدارة.");
    } finally {
      setBusy(false);
    }
  }

  async function togglePublished(row: NewsRow) {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.from("news_items").update({ published: !row.published }).eq("id", row.id);
      if (error) throw error;
      await refresh();
      setMessage(row.published ? "تم إخفاء الخبر عن الزوار." : "تم نشر الخبر للزوار.");
    } catch (error) {
      console.error("News publish toggle failed", error);
      setMessage("تعذر تغيير حالة النشر.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: NewsRow) {
    if (!window.confirm(`هل تريد حذف الخبر «${row.title}» نهائيًا؟`)) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.from("news_items").delete().eq("id", row.id);
      if (error) throw error;
      if (row.image_path) {
        await supabase.storage.from("site-media").remove([row.image_path]).catch((storageError) => {
          console.error("News image cleanup failed", storageError);
        });
      }
      await refresh();
      if (editingId === row.id) reset();
      setMessage("تم حذف الخبر.");
    } catch (error) {
      console.error("News delete failed", error);
      setMessage("تعذر حذف الخبر.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-card p-6 shadow-soft" dir="rtl">
      <div>
        <h2 className="text-xl font-bold text-foreground">إدارة الأخبار والإعلانات</h2>
        <p className="mt-1 text-sm text-muted-foreground">أضف خبرًا أو عدّل الخبر الحالي أو انشره وأخفه. الأخبار الخمسة الموجودة محفوظة كما هي.</p>
      </div>
      <form onSubmit={save} className="grid gap-3 rounded-xl border border-border bg-background p-4 md:grid-cols-2">
        <label className="space-y-1 text-sm font-semibold text-foreground md:col-span-2">
          عنوان الخبر
          <input value={draft.title} onChange={(event) => update("title", event.target.value)} maxLength={250} required className="h-11 w-full rounded-lg border border-input bg-card px-3" />
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground">
          التصنيف
          <input value={draft.tag} onChange={(event) => update("tag", event.target.value)} maxLength={80} className="h-11 w-full rounded-lg border border-input bg-card px-3" />
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground">
          تاريخ النشر
          <input type="date" value={draft.published_on} onChange={(event) => update("published_on", event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-card px-3" />
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground md:col-span-2">
          تفاصيل الخبر
          <textarea value={draft.body} onChange={(event) => update("body", event.target.value)} rows={5} required className="w-full rounded-lg border border-input bg-card p-3" />
        </label>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input type="checkbox" checked={draft.urgent} onChange={(event) => update("urgent", event.target.checked)} />
          إعلان عاجل
        </label>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input type="checkbox" checked={draft.published} onChange={(event) => update("published", event.target.checked)} />
          منشور للزوار
        </label>
        <label className="space-y-1 text-sm font-semibold text-foreground md:col-span-2">
          صورة الخبر (اختياري، JPG/PNG/WEBP/AVIF حتى 10MB)
          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setImageFile(event.target.files?.[0] ?? null)} className="block w-full text-sm" />
          {currentImage && !imageFile && <span className="block text-xs font-normal text-muted-foreground">توجد صورة محفوظة، وسيتم الاحتفاظ بها ما لم تختر صورة جديدة.</span>}
        </label>
        <div className="flex flex-wrap gap-2 md:col-span-2">
          <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">
            {editingId ? <Pencil className="size-4" /> : <Plus className="size-4" />}
            {busy ? "جارٍ الحفظ..." : editingId ? "حفظ تعديل الخبر" : "إضافة خبر"}
          </button>
          {editingId && <button type="button" onClick={reset} className="inline-flex items-center gap-2 rounded-xl border border-border px-5 py-3 font-semibold text-foreground"><X className="size-4" /> إلغاء التعديل</button>}
        </div>
      </form>

      <div className="space-y-3">
        <h3 className="font-bold text-foreground">الأخبار الحالية ({rows.length})</h3>
        {rows.map((row) => (
          <article key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="font-bold text-foreground">{row.title}</h4>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${row.published ? "bg-emerald-100 text-emerald-800" : "bg-muted text-muted-foreground"}`}>{row.published ? "منشور" : "مخفي"}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{row.body}</p>
              <p className="mt-1 text-xs text-muted-foreground">{row.tag} · {row.published_on}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => edit(row)} className="rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50">تعديل</button>
              <button type="button" disabled={busy} onClick={() => togglePublished(row)} className="rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50">{row.published ? "إخفاء" : "نشر"}</button>
              <button type="button" disabled={busy} onClick={() => remove(row)} className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-3 py-2 text-sm text-destructive disabled:opacity-50"><Trash2 className="size-4" /> حذف</button>
            </div>
          </article>
        ))}
      </div>
      {message && <p role="status" className="rounded-xl border border-border bg-muted p-4 text-sm text-foreground">{message}</p>}
    </section>
  );
}
