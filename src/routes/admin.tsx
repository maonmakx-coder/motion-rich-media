import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { adminLogin, deleteSignVideo, saveSignVideo } from "@/lib/admin.functions";
import { getPublicSiteData, type SignVideoRow } from "@/lib/site.functions";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "إدارة الموقع | كلية التربية النوعية – جامعة الإسكندرية" }] }),
  component: AdminPage,
});

function AdminPage() {
  const [passcode, setPasscode] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [videos, setVideos] = useState<Record<string, SignVideoRow>>({});
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const [page, setPage] = useState("/");
  const [file, setFile] = useState<File | null>(null);

  async function refreshVideos() {
    const data = await getPublicSiteData();
    setVideos(data.videos);
  }

  async function verifySession() {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) return false;
    const { data: isAdmin, error } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
    return !error && Boolean(isAdmin);
  }

  useEffect(() => {
    let live = true;
    verifySession().then(async (ok) => {
      if (!live || !ok) return;
      setAuthenticated(true);
      try { await refreshVideos(); } catch (error) { console.error(error); }
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await adminLogin({ data: { passcode } });
      if (!result.ok) {
        setMessage(result.error === "locked" ? "تم إيقاف المحاولة مؤقتًا بسبب محاولات دخول غير صحيحة." : "بيانات الدخول غير صحيحة أو إعدادات الخادم غير مكتملة.");
        return;
      }
      const { error } = await supabase.auth.setSession({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
      });
      if (error || !(await verifySession())) {
        await supabase.auth.signOut();
        setMessage("تعذر التحقق من صلاحية الأدمن.");
        return;
      }
      setAuthenticated(true);
      setPasscode("");
      await refreshVideos();
    } catch {
      setMessage("تعذر تسجيل الدخول حاليًا. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadVideo(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !key.trim() || !label.trim() || !page.trim()) {
      setMessage("أكمل مفتاح الفيديو والعنوان والصفحة واختر ملف MP4.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".mp4") || file.type !== "video/mp4") {
      setMessage("يسمح برفع فيديو MP4 فقط.");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setMessage("الحد الأقصى لحجم الفيديو 50 ميجابايت.");
      return;
    }
    setBusy(true);
    setMessage("");
    const path = `admin/${crypto.randomUUID()}.mp4`;
    try {
      const { error: uploadError } = await supabase.storage.from("sign-videos").upload(path, file, {
        contentType: "video/mp4",
        upsert: false,
      });
      if (uploadError) throw uploadError;
      try {
        await saveSignVideo({ data: { key: key.trim(), label: label.trim(), page: page.trim(), video_path: path, file_name: file.name } });
      } catch (error) {
        await supabase.storage.from("sign-videos").remove([path]);
        throw error;
      }
      setMessage("تم حفظ الفيديو وربطه بالنص.");
      setFile(null);
      await refreshVideos();
    } catch (error) {
      console.error("Sign video upload failed", error);
      setMessage("فشل رفع الفيديو أو حفظ بياناته. تحقق من صلاحيات التخزين والاتصال.");
    } finally {
      setBusy(false);
    }
  }

  async function removeVideo(videoKey: string) {
    if (!window.confirm("هل تريد حذف فيديو لغة الإشارة هذا؟")) return;
    setBusy(true);
    setMessage("");
    try {
      await deleteSignVideo({ data: { key: videoKey } });
      await refreshVideos();
      setMessage("تم حذف الفيديو.");
    } catch (error) {
      console.error(error);
      setMessage("تعذر حذف الفيديو.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setAuthenticated(false);
    setVideos({});
  }

  return (
    <section className="mx-auto min-h-[70vh] max-w-5xl px-4 py-12" dir="rtl">
      <div className="mb-8">
        <p className="text-sm font-semibold text-gold">بوابة الإدارة</p>
        <h1 className="mt-2 text-3xl font-bold text-foreground">إدارة محتوى الموقع</h1>
        <p className="mt-2 text-muted-foreground">إدارة فيديوهات لغة الإشارة المخزنة في مساحة التخزين الدائمة.</p>
      </div>

      {!authenticated ? (
        <form onSubmit={signIn} className="max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
          <label className="block text-sm font-semibold text-foreground" htmlFor="admin-passcode">رمز دخول الأدمن</label>
          <input id="admin-passcode" type="password" autoComplete="current-password" value={passcode} onChange={(event) => setPasscode(event.target.value)} className="h-12 w-full rounded-xl border border-input bg-background px-4 text-foreground" required />
          <button disabled={busy} className="w-full rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ التحقق..." : "دخول الإدارة"}</button>
        </form>
      ) : (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-semibold text-success">تم التحقق من صلاحية الأدمن</p>
            <button type="button" onClick={signOut} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-muted">تسجيل الخروج</button>
          </div>
          <form onSubmit={uploadVideo} className="grid gap-4 rounded-2xl border border-border bg-card p-6 shadow-soft md:grid-cols-2">
            <h2 className="text-xl font-bold text-foreground md:col-span-2">إضافة فيديو لغة إشارة أو استبداله</h2>
            <label className="space-y-2 text-sm text-foreground">مفتاح الربط الفريد
              <input value={key} onChange={(event) => setKey(event.target.value)} placeholder="مثال: /:p:0" className="h-11 w-full rounded-lg border border-input bg-background px-3" required />
            </label>
            <label className="space-y-2 text-sm text-foreground">عنوان الفيديو
              <input value={label} onChange={(event) => setLabel(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3" required />
            </label>
            <label className="space-y-2 text-sm text-foreground">مسار الصفحة
              <input value={page} onChange={(event) => setPage(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3" required />
            </label>
            <label className="space-y-2 text-sm text-foreground">ملف الفيديو (MP4 – حتى 50MB)
              <input type="file" accept="video/mp4,.mp4" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="block w-full text-sm" required />
            </label>
            <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50 md:col-span-2">{busy ? "جارٍ الحفظ..." : "رفع وحفظ الفيديو"}</button>
          </form>
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-foreground">الفيديوهات المحفوظة</h2>
            {Object.keys(videos).length === 0 ? <p className="rounded-xl bg-muted p-5 text-muted-foreground">لا توجد فيديوهات مرتبطة حتى الآن.</p> : Object.entries(videos).map(([videoKey, video]) => (
              <article key={videoKey} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
                <div>
                  <p className="font-bold text-foreground">{video.label || videoKey}</p>
                  <p className="text-xs text-muted-foreground">{video.page} · {video.file_name || video.video_path || "بدون ملف"}</p>
                  <code className="text-xs text-muted-foreground">{videoKey}</code>
                </div>
                <button type="button" disabled={busy} onClick={() => removeVideo(videoKey)} className="rounded-lg border border-destructive/50 px-3 py-2 text-sm text-destructive disabled:opacity-50">حذف الفيديو</button>
              </article>
            ))}
          </section>
        </div>
      )}
      {message && <p role="status" className="mt-5 rounded-xl border border-border bg-muted p-4 text-sm text-foreground">{message}</p>}
    </section>
  );
}
