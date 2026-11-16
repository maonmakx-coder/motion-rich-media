import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { LockKeyhole, LogOut, Mail, ShieldCheck, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { departments, years } from "@/lib/site-data";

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

type StudentProfile = {
  full_name: string;
  email: string;
  department: string;
  study_year: string;
};

type AuthUser = {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
  app_metadata?: Record<string, unknown>;
};

const emptyProfile: StudentProfile = {
  full_name: "",
  email: "",
  department: "",
  study_year: "",
};

function friendlyAuthMessage(message: string) {
  let safeMessage = message;
  try {
    safeMessage = decodeURIComponent(message.replace(/\\+/g, " "));
  } catch {
    // Use the original provider message if it contains an invalid encoded sequence.
  }
  const value = safeMessage.toLowerCase();
  if (value.includes("invalid login") || value.includes("invalid credentials")) return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  if (value.includes("email not confirmed")) return "يجب تأكيد بريدك الإلكتروني من رسالة التأكيد قبل تسجيل الدخول.";
  if (value.includes("already registered") || value.includes("already exists")) return "هذا البريد مسجل بالفعل. اختر تسجيل الدخول بدل إنشاء حساب جديد.";
  if (value.includes("provider is not enabled") || value.includes("unsupported provider")) return "تسجيل الدخول بهذا المزوّد غير مفعّل في إعدادات Supabase بعد.";
  if (value.includes("access_denied") || value.includes("user denied")) return "تم إلغاء تسجيل الدخول من مزوّد الحساب.";
  if (value.includes("network") || value.includes("fetch")) return "تعذر الاتصال بخدمة تسجيل الدخول. تحقق من الإنترنت وحاول مرة أخرى.";
  return "تعذر إكمال تسجيل الدخول. حاول مرة أخرى أو استخدم البريد الإلكتروني وكلمة المرور.";
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-5 shrink-0">
      <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11a9.4 9.4 0 0 1-4.1 6.1v5h6.6c3.9-3.6 6.1-8.8 6.1-14.7Z" />
      <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.2A20 20 0 0 0 24 44Z" />
      <path fill="#FBBC05" d="M12.6 27.8a12 12 0 0 1 0-7.6V15H5.8a20 20 0 0 0 0 18l6.8-5.2Z" />
      <path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 6 29.5 4 24 4A20 20 0 0 0 5.8 15l6.8 5.2C14.2 15.6 18.7 12 24 12Z" />
    </svg>
  );
}

function MicrosoftMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 shrink-0">
      <path fill="#F25022" d="M1 1h10.5v10.5H1z" />
      <path fill="#7FBA00" d="M12.5 1H23v10.5H12.5z" />
      <path fill="#00A4EF" d="M1 12.5h10.5V23H1z" />
      <path fill="#FFB900" d="M12.5 12.5H23V23H12.5z" />
    </svg>
  );
}

export const Route = createFileRoute("/student")({
  head: () => ({ meta: [{ title: "حساب الطالب والشكاوى | كلية التربية النوعية – جامعة الإسكندرية" }] }),
  component: StudentPage,
});

function StudentPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<StudentProfile>(emptyProfile);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [register, setRegister] = useState(false);
  const [kind, setKind] = useState<"complaint" | "suggestion">("complaint");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [items, setItems] = useState<Complaint[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [sessionExpiry, setSessionExpiry] = useState<number | null>(null);

  const loadComplaints = useCallback(async () => {
    const { data, error } = await supabase
      .from("complaints")
      .select("id,kind,subject,details,attachments,status,admin_reply,created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    setItems((data ?? []) as Complaint[]);
  }, []);

  const ensureStudentProfile = useCallback(async (signedInUser: AuthUser, overrides: Partial<StudentProfile> = {}): Promise<boolean> => {
    const signedInEmail = (signedInUser.email ?? "").trim().toLowerCase();
    if (signedInEmail === "admin@edusp-portal.app") {
      await supabase.auth.signOut({ scope: "local" });
      setUser(null);
      setItems([]);
      setMessage("هذا الحساب مخصص لإدارة الموقع ولا يمكن استخدامه كحساب طالب.");
      return false;
    }

    const { data: existing, error: readError } = await supabase
      .from("profiles")
      .select("full_name,email,department,study_year")
      .eq("id", signedInUser.id)
      .maybeSingle();
    if (readError) throw readError;

    const metadata = signedInUser.user_metadata ?? {};
    const metadataName = String(metadata["full_name"] ?? metadata["name"] ?? "").trim();
    const fullName = overrides.full_name?.trim() || existing?.full_name || metadataName || signedInEmail.split("@")[0] || "طالب";
    const department = overrides.department || existing?.department || "";
    const studyYear = overrides.study_year || existing?.study_year || "";
    const { error: saveError } = await supabase.from("profiles").upsert({
      id: signedInUser.id,
      full_name: fullName,
      email: signedInEmail,
      department: department || null,
      study_year: studyYear || null,
    }, { onConflict: "id" });
    if (saveError) throw saveError;

    setUser(signedInUser);
    setProfile({
      full_name: fullName,
      email: signedInEmail,
      department,
      study_year: studyYear,
    });
    await loadComplaints();
    return true;
  }, [loadComplaints]);

  useEffect(() => {
    let live = true;

    const handleOAuthError = () => {
      const params = new URLSearchParams(window.location.search);
      const error = params.get("error_description") ?? params.get("error");
      if (error) {
        setMessage(friendlyAuthMessage(decodeURIComponent(error.replace(/\+/g, " "))));
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    };
    handleOAuthError();

    supabase.auth.getSession().then(({ data, error }) => {
      if (!live) return;
      if (error) {
        setMessage("تعذر استعادة جلسة الدخول. سجّل الدخول مرة أخرى.");
        return;
      }
      setSessionExpiry(data.session?.expires_at ?? null);
      if (data.session?.user) {
        void ensureStudentProfile(data.session.user as AuthUser).catch((profileError) => {
          console.error("Student profile bootstrap failed", profileError);
          if (live) setMessage("تم تسجيل الدخول، لكن تعذر تحميل ملف الطالب. حدّث الصفحة وحاول مرة أخرى.");
        });
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!live) return;
      setSessionExpiry(session?.expires_at ?? null);
      if (session?.user) {
        const signedInUser = session.user as AuthUser;
        window.setTimeout(() => {
          if (live) {
            void ensureStudentProfile(signedInUser).catch((profileError) => {
              console.error("Student session refresh failed", profileError);
              if (live) setMessage("تعذر تحميل بيانات الحساب أو الشكاوى.");
            });
          }
        }, 0);
      } else {
        setUser(null);
        setItems([]);
        setProfile(emptyProfile);
      }
    });

    return () => {
      live = false;
      listener.subscription.unsubscribe();
    };
  }, [ensureStudentProfile]);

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
          options: {
            data: {
              full_name: profile.full_name.trim(),
              department: profile.department,
              study_year: profile.study_year,
            },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setMessage("تم إنشاء الحساب. افتح رسالة تأكيد البريد الإلكتروني ثم سجّل الدخول.");
          return;
        }
        const allowed = await ensureStudentProfile(data.user as AuthUser, {
          full_name: profile.full_name.trim(),
          department: profile.department,
          study_year: profile.study_year,
        });
        if (!allowed) return;
        setMessage("تم إنشاء حساب الطالب وتسجيل الدخول.");
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        if (data.user) {
          const allowed = await ensureStudentProfile(data.user as AuthUser);
          if (!allowed) return;
        }
        setMessage("تم تسجيل الدخول بنجاح.");
      }
    } catch (error) {
      console.error("Student authentication failed", error);
      const text = error instanceof Error ? error.message : String(error);
      setMessage(friendlyAuthMessage(text));
    } finally {
      setBusy(false);
    }
  }

  async function signInWithProvider(provider: "google" | "azure") {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/student`,
          scopes: provider === "azure" ? "email" : undefined,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) throw error;
    } catch (error) {
      console.error(`${provider} sign-in failed`, error);
      const text = error instanceof Error ? error.message : String(error);
      setMessage(friendlyAuthMessage(text));
      setBusy(false);
    }
  }

  async function saveStudentProfile() {
    if (!user) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.from("profiles").upsert({
        id: user.id,
        full_name: profile.full_name.trim(),
        email: profile.email,
        department: profile.department || null,
        study_year: profile.study_year || null,
      }, { onConflict: "id" });
      if (error) throw error;
      setMessage("تم حفظ بيانات القسم والفرقة الدراسية.");
    } catch (error) {
      console.error("Student profile update failed", error);
      setMessage("تعذر حفظ بيانات الطالب.");
    } finally {
      setBusy(false);
    }
  }

  async function submitComplaint(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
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
        const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("complaint-attachments").upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw error;
        uploaded.push(path);
      }

      const { error } = await supabase.from("complaints").insert({
        user_id: user.id,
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
      setMessage("وصلت رسالتك إلى إدارة الكلية، وتم حفظها في حسابك.");
      await loadComplaints().catch((refreshError) => console.error("Complaint saved but refresh failed", refreshError));
    } catch (error) {
      if (!complaintSaved && uploaded.length) await supabase.storage.from("complaint-attachments").remove(uploaded);
      console.error("Complaint submission failed", error);
      setMessage("تعذر إرسال الرسالة. راجع الاتصال وحاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  async function openAttachment(path: string) {
    const { data, error } = await supabase.storage.from("complaint-attachments").createSignedUrl(path, 300);
    if (error || !data.signedUrl) {
      setMessage("تعذر فتح الصورة المرفقة.");
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function signOut(scope: "local" | "global") {
    setBusy(true);
    try {
      const { error } = await supabase.auth.signOut({ scope });
      if (error) throw error;
      setMessage(scope === "global" ? "تم تسجيل الخروج من جميع الجلسات." : "تم تسجيل الخروج من هذا الجهاز.");
      setUser(null);
      setItems([]);
      setProfile(emptyProfile);
    } catch (error) {
      console.error("Student sign out failed", error);
      setMessage("تعذر تسجيل الخروج. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto min-h-[70vh] max-w-5xl px-4 py-12" dir="rtl">
      <p className="text-sm font-semibold text-gold">بوابة الطالب</p>
      <h1 className="mt-2 text-3xl font-bold text-foreground">حساب الطالب والشكاوى والاقتراحات</h1>

      {!user ? (
        <form onSubmit={authenticate} className="mt-8 max-w-xl space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
          <div className="flex gap-2">
            <button type="button" onClick={() => { setRegister(false); setMessage(""); }} className={`rounded-lg px-4 py-2 text-sm ${!register ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>تسجيل الدخول</button>
            <button type="button" onClick={() => { setRegister(true); setMessage(""); }} className={`rounded-lg px-4 py-2 text-sm ${register ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>إنشاء حساب جديد</button>
          </div>

          <div className="space-y-3">
            <button type="button" disabled={busy} onClick={() => signInWithProvider("google")} className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-border bg-background px-4 py-3 font-semibold text-foreground transition hover:bg-muted disabled:opacity-50">
              <GoogleMark />
              تسجيل الدخول باستخدام Google
            </button>
            <button type="button" disabled={busy} onClick={() => signInWithProvider("azure")} className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-border bg-background px-4 py-3 font-semibold text-foreground transition hover:bg-muted disabled:opacity-50">
              <MicrosoftMark />
              تسجيل الدخول باستخدام Microsoft
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />أو باستخدام البريد الإلكتروني<span className="h-px flex-1 bg-border" /></div>

          {register && (
            <label className="block space-y-2 text-sm text-foreground">
              الاسم بالكامل
              <input value={profile.full_name} onChange={(event) => setProfile((current) => ({ ...current, full_name: event.target.value }))} required maxLength={180} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
            </label>
          )}
          <label className="block space-y-2 text-sm text-foreground">
            البريد الإلكتروني
            <span className="relative block">
              <Mail className="absolute right-3 top-3 size-4 text-muted-foreground" />
              <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-10" dir="ltr" />
            </span>
          </label>
          <label className="block space-y-2 text-sm text-foreground">
            كلمة المرور
            <span className="relative block">
              <LockKeyhole className="absolute right-3 top-3 size-4 text-muted-foreground" />
              <input type="password" autoComplete={register ? "new-password" : "current-password"} minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-10" dir="ltr" />
            </span>
          </label>

          {register && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-2 text-sm text-foreground">
                القسم الدراسي
                <select value={profile.department} onChange={(event) => setProfile((current) => ({ ...current, department: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  <option value="">اختر القسم</option>
                  {departments.filter((dept) => dept.slug !== "educational-psychological-sciences").map((dept) => <option key={dept.slug} value={dept.slug}>{dept.name}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm text-foreground">
                الفرقة الدراسية
                <select value={profile.study_year} onChange={(event) => setProfile((current) => ({ ...current, study_year: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  <option value="">اختر الفرقة</option>
                  {years.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
            </div>
          )}

          <button disabled={busy} className="w-full rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">
            {busy ? "جارٍ التنفيذ..." : register ? "إنشاء الحساب" : "دخول بالبريد الإلكتروني"}
          </button>
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" />
            عند Google أو Microsoft ستنتقل إلى صفحة المزود الرسمية لإتمام المصادقة. لا نطلب كلمة مرور حسابك الخارجي داخل الموقع.
          </p>
        </form>
      ) : (
        <div className="mt-8 space-y-8">
          <section className="rounded-2xl border border-border bg-card p-6 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 font-semibold text-success"><UserRound className="size-4" />تم تسجيل الدخول</p>
                <p className="mt-1 text-sm text-muted-foreground" dir="ltr">{profile.email}</p>
                {sessionExpiry && <p className="mt-1 text-xs text-muted-foreground">انتهاء الجلسة: {new Date(sessionExpiry * 1000).toLocaleString("ar-EG")}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => signOut("local")} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:bg-muted disabled:opacity-50"><LogOut className="size-4" />خروج من هذا الجهاز</button>
                <button type="button" disabled={busy} onClick={() => signOut("global")} className="rounded-lg border border-destructive/40 px-3 py-2 text-sm text-destructive hover:bg-destructive/10 disabled:opacity-50">خروج من كل الأجهزة</button>
              </div>
            </div>
            <form onSubmit={(event) => { event.preventDefault(); void saveStudentProfile(); }} className="mt-5 grid gap-3 border-t border-border pt-5 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-semibold text-foreground">
                اسم الطالب
                <input value={profile.full_name} onChange={(event) => setProfile((current) => ({ ...current, full_name: event.target.value }))} maxLength={180} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
              </label>
              <label className="space-y-2 text-sm font-semibold text-foreground">
                القسم الدراسي
                <select value={profile.department} onChange={(event) => setProfile((current) => ({ ...current, department: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  <option value="">لم يتم تحديد القسم</option>
                  {departments.filter((dept) => dept.slug !== "educational-psychological-sciences").map((dept) => <option key={dept.slug} value={dept.slug}>{dept.name}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm font-semibold text-foreground">
                الفرقة الدراسية
                <select value={profile.study_year} onChange={(event) => setProfile((current) => ({ ...current, study_year: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                  <option value="">لم يتم تحديد الفرقة</option>
                  {years.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
              <button disabled={busy} className="self-end rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ الحفظ..." : "حفظ بيانات الطالب"}</button>
            </form>
          </section>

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
                {item.attachments.length > 0 && <div className="flex flex-wrap gap-2">{item.attachments.map((path) => <button key={path} type="button" onClick={() => openAttachment(path)} className="rounded-lg border border-border px-3 py-2 text-xs text-foreground hover:bg-muted">فتح صورة مرفقة</button>)}</div>}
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
