import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";

type Complaint = {
  id: string;
  kind: string;
  subject: string;
  details: string;
  attachments: string[];
  status: string;
  admin_reply: string | null;
  created_at: string;
};

export const Route = createFileRoute("/student")({
  head: () => ({ meta: [{ title: "حساب الطالب والشكاوى | كلية التربية النوعية – جامعة الإسكندرية" }] }),
  component: StudentPage,
});

function StudentPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [register, setRegister] = useState(false);
  const [kind, setKind] = useState<"complaint" | "suggestion">("complaint");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [items, setItems] = useState<Complaint[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function loadComplaints() {
    const { data, error } = await supabase.from("complaints").select("id,kind,subject,details,attachments,status,admin_reply,created_at").order("created_at", { ascending: false });
    if (error) throw error;
    setItems((data ?? []) as Complaint[]);
  }

  async function loadSession() {
    const { data } = await supabase.auth.getUser();
    if (!data.user) { setUserId(null); return; }
    setUserId(data.user.id);
    await loadComplaints();
  }

  useEffect(() => {
    let live = true;
    supabase.auth.getSession().then(({ data }) => {
      if (live && data.session?.user) {
        setUserId(data.session.user.id);
        loadComplaints().catch((error) => console.error(error));
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (live) {
        setUserId(session?.user.id ?? null);
        if (session?.user) setTimeout(() => { if (live) loadComplaints().catch(console.error); }, 0);
        else setItems([]);
      }
    });
    return () => { live = false; listener.subscription.unsubscribe(); };
  }, []);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (register) {
        if (email.trim().toLowerCase() === "admin@edusp-portal.app") {
          setMessage("هذا البريد مخصص لإدارة الموقع ولا يمكن استخدامه لحساب طالب.");
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() } },
        });
        if (error) throw error;
        if (!data.session) {
          setMessage("تم إنشاء الحساب. راجع بريدك الإلكتروني لتأكيد الحساب ثم سجّل الدخول.");
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
      await loadSession();
      setMessage("تم تسجيل الدخول بنجاح.");
    } catch (error) {
      console.error(error);
      setMessage("تعذر تسجيل الدخول أو إنشاء الحساب. راجع البريد وكلمة المرور وحالة تأكيد البريد.");
    } finally {
      setBusy(false);
    }
  }

  async function submitComplaint(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) return;
    if (!subject.trim() || !details.trim()) {
      setMessage("اكتب عنوان الرسالة والتفاصيل أولًا.");
      return;
    }
    const allowedImageTypes = ["image/jpeg", "image/png", "image/webp"];
    if (files.length > 4 || files.some((file) => !allowedImageTypes.includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setMessage("يمكن إرفاق 4 صور بصيغ JPG أو PNG أو WEBP كحد أقصى، وبحجم 5 ميجابايت للصورة الواحدة.");
      return;
    }
    setBusy(true);
    setMessage("");
    const uploaded: string[] = [];
    let complaintSaved = false;
    try {
      for (const file of files) {
        const ext = file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "") || "jpg";
        const path = `${userId}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("complaint-attachments").upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw error;
        uploaded.push(path);
      }
      const { error } = await supabase.from("complaints").insert({
        user_id: userId,
        kind,
        subject: subject.trim(),
        details: details.trim(),
        attachments: uploaded,
      });
      if (error) throw error;
      complaintSaved = true;
      setSubject("");
      setDetails("");
      setFiles([]);
      setMessage("وصلت رسالتك إلى إدارة الكلية.");
      await loadComplaints().catch((refreshError) => console.error("Complaint saved but inbox refresh failed", refreshError));
    } catch (error) {
      if (!complaintSaved && uploaded.length) {
        await supabase.storage.from("complaint-attachments").remove(uploaded);
      }
      console.error("Complaint submission failed", error);
      setMessage("تعذر إرسال الرسالة. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setUserId(null);
    setItems([]);
  }

  return (
    <section className="mx-auto min-h-[70vh] max-w-5xl px-4 py-12" dir="rtl">
      <p className="text-sm font-semibold text-gold">بوابة الطالب</p>
      <h1 className="mt-2 text-3xl font-bold text-foreground">حساب الطالب والشكاوى والاقتراحات</h1>
      {!userId ? (
        <form onSubmit={authenticate} className="mt-8 max-w-xl space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
          <div className="flex gap-2">
            <button type="button" onClick={() => setRegister(false)} className={`rounded-lg px-4 py-2 text-sm ${!register ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>تسجيل الدخول</button>
            <button type="button" onClick={() => setRegister(true)} className={`rounded-lg px-4 py-2 text-sm ${register ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>إنشاء حساب</button>
          </div>
          {register && <label className="block space-y-2 text-sm text-foreground">الاسم بالكامل<input value={fullName} onChange={(event) => setFullName(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-3" /></label>}
          <label className="block space-y-2 text-sm text-foreground">البريد الإلكتروني<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-3" /></label>
          <label className="block space-y-2 text-sm text-foreground">كلمة المرور<input type="password" autoComplete={register ? "new-password" : "current-password"} minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-3" /></label>
          <button disabled={busy} className="w-full rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ التنفيذ..." : register ? "إنشاء الحساب" : "دخول"}</button>
        </form>
      ) : (
        <div className="mt-8 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-semibold text-success">أنت مسجل الدخول. تظهر هنا رسائلك أنت فقط.</p>
            <button type="button" onClick={signOut} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-muted">تسجيل الخروج</button>
          </div>
          <form onSubmit={submitComplaint} className="grid gap-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <h2 className="text-xl font-bold text-foreground">إرسال شكوى أو اقتراح</h2>
            <label className="space-y-2 text-sm text-foreground">نوع الرسالة
              <select value={kind} onChange={(event) => setKind(event.target.value as "complaint" | "suggestion")} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                <option value="complaint">شكوى</option><option value="suggestion">اقتراح</option>
              </select>
            </label>
            <label className="space-y-2 text-sm text-foreground">عنوان الرسالة<input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} required className="h-11 w-full rounded-lg border border-input bg-background px-3" /></label>
            <label className="space-y-2 text-sm text-foreground">التفاصيل<textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={5000} rows={5} required className="w-full rounded-lg border border-input bg-background p-3" /></label>
            <label className="space-y-2 text-sm text-foreground">صور مرفقة (حتى 4 صور، 5MB للصورة)
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} className="block w-full text-sm" />
            </label>
            <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ الإرسال..." : "إرسال إلى الإدارة"}</button>
          </form>
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-foreground">متابعة رسائلي</h2>
            {items.length === 0 ? <p className="rounded-xl bg-muted p-5 text-muted-foreground">لا توجد رسائل سابقة.</p> : items.map((item) => (
              <article key={item.id} className="space-y-2 rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-foreground">{item.subject}</h3><span className="rounded-full bg-muted px-3 py-1 text-xs text-foreground">{item.status === "new" ? "جديدة" : item.status === "in_review" ? "قيد المراجعة" : "تم الحل"}</span></div>
                <p className="text-sm text-muted-foreground">{item.kind === "complaint" ? "شكوى" : "اقتراح"} · {new Date(item.created_at).toLocaleString("ar-EG")}</p>
                <p className="whitespace-pre-wrap text-foreground">{item.details}</p>
                {item.attachments.length > 0 && <p className="text-xs text-muted-foreground">عدد الصور المرفقة: {item.attachments.length}</p>}
                {item.admin_reply && <div className="rounded-lg bg-secondary p-4"><p className="text-sm font-bold text-foreground">رد الإدارة</p><p className="mt-1 whitespace-pre-wrap text-foreground">{item.admin_reply}</p></div>}
              </article>
            ))}
          </section>
        </div>
      )}
      {message && <p role="status" className="mt-5 rounded-xl border border-border bg-muted p-4 text-sm text-foreground">{message}</p>}
    </section>
  );
}
