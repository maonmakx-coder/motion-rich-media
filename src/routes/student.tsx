import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, KeyRound, LogOut, ShieldCheck, UserRound } from "lucide-react";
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
  email: string | null;
  department: string | null;
  study_year: string | null;
};

type SocialProvider = "google" | "azure";

export const Route = createFileRoute("/student")({
  head: () => ({ meta: [{ title: "حساب الطالب والشكاوى | كلية التربية النوعية – جامعة الإسكندرية" }] }),
  component: StudentPage,
});

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-5">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.89c-.58 2.96-2.27 5.47-4.8 7.16l7.73 6C44.33 38.04 46.98 31.89 46.98 24.55Z" />
      <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.14.78-4.59l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19Z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.94-2.13 15.92-5.82l-7.73-6c-2.15 1.45-4.9 2.3-8.19 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
    </svg>
  );
}

function MicrosoftMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5">
      <path fill="#F35325" d="M1 1h10v10H1z" />
      <path fill="#81BC06" d="M13 1h10v10H13z" />
      <path fill="#05A6F0" d="M1 13h10v10H1z" />
      <path fill="#FFBA08" d="M13 13h10v10H13z" />
    </svg>
  );
}

function StudentPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState("");
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [department, setDepartment] = useState("");
  const [studyYear, setStudyYear] = useState("");
  const [profileEditing, setProfileEditing] = useState(false);
  const [register, setRegister] = useState(false);
  const [kind, setKind] = useState<"complaint" | "suggestion">("complaint");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [items, setItems] = useState<Complaint[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function loadComplaints() {
    const { data, error } = await supabase
      .from("complaints")
      .select("id,kind,subject,details,attachments,status,admin_reply,created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    setItems((data ?? []) as Complaint[]);
  }

  async function loadSession() {
    const { data: userResult, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    const user = userResult.user;
    if (!user) {
      setUserId(null);
      setUserEmail("");
      setSessionExpiresAt(null);
      setProfile(null);
      setItems([]);
      return;
    }

    if (user.email?.toLowerCase() === "admin@edusp-portal.app") {
      await supabase.auth.signOut({ scope: "local" });
      setMessage("هذا الحساب مخصص لإدارة الموقع. استخدم بوابة الإدارة للدخول.");
      return;
    }

    setUserId(user.id);
    setUserEmail(user.email ?? "");
    const { data: sessionData } = await supabase.auth.getSession();
    setSessionExpiresAt(sessionData.session?.expires_at ?? null);

    const { data: savedProfile, error: profileError } = await supabase
      .from("profiles")
      .select("full_name,email,department,study_year")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;

    const metadata = user.user_metadata as Record<string, unknown> | undefined;
    const profileData: StudentProfile = {
      full_name: savedProfile?.full_name || String(metadata?.full_name ?? metadata?.name ?? ""),
      email: savedProfile?.email ?? user.email ?? null,
      department: savedProfile?.department ?? (typeof metadata?.department === "string" ? metadata.department : null),
      study_year: savedProfile?.study_year ?? (typeof metadata?.study_year === "string" ? metadata.study_year : null),
    };

    // Persist provider metadata and first-signup fields into the existing profile row.
    // The auth trigger creates this row; upsert also safely repairs it if the row is missing.
    const { error: profileSaveError } = await supabase.from("profiles").upsert({
      id: user.id,
      full_name: profileData.full_name,
      email: profileData.email,
      department: profileData.department,
      study_year: profileData.study_year,
    }, { onConflict: "id" });
    if (profileSaveError) throw profileSaveError;

    setProfile(profileData);
    setDepartment(profileData.department ?? "");
    setStudyYear(profileData.study_year ?? "");
    setProfileEditing(!profileData.department || !profileData.study_year);
    await loadComplaints();
  }

  useEffect(() => {
    let live = true;

    const oauthParams = new URLSearchParams(window.location.search);
    new URLSearchParams(window.location.hash.replace(/^#/, "")).forEach((value, key) => {
      if (!oauthParams.has(key)) oauthParams.set(key, value);
    });
    const oauthError = oauthParams.get("error_description") || oauthParams.get("error");
    if (oauthError) {
      console.error("OAuth callback returned an error", oauthError);
      setMessage("لم يكتمل تسجيل الدخول عبر الحساب الخارجي. حاول مرة أخرى أو استخدم البريد الإلكتروني.");
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    void loadSession().catch((error) => {
      console.error("Student session restore failed", error);
      if (live) setMessage("تعذر استعادة جلسة الدخول. سجّل الدخول مرة أخرى.");
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!live) return;
      if (event === "SIGNED_OUT" || !session) {
        setUserId(null);
        setUserEmail("");
        setSessionExpiresAt(null);
        setProfile(null);
        setItems([]);
        return;
      }
      // Defer network calls until after the Supabase auth event callback releases its lock.
      window.setTimeout(() => {
        if (live) void loadSession().catch((error) => {
          console.error("Student profile refresh failed", error);
          setMessage("تم تسجيل الدخول، لكن تعذر تحميل بيانات الطالب. حدّث الصفحة.");
        });
      }, 0);
    });

    return () => {
      live = false;
      listener.subscription.unsubscribe();
    };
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
          options: {
            data: {
              full_name: fullName.trim(),
              department,
              study_year: studyYear,
            },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setMessage("تم إنشاء الحساب. راجع بريدك الإلكتروني لتأكيد الحساب، ثم سجّل الدخول.");
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
      await loadSession();
      setMessage("تم تسجيل الدخول بنجاح.");
    } catch (error) {
      console.error("Student email authentication failed", error);
      setMessage("تعذر تسجيل الدخول أو إنشاء الحساب. راجع البريد وكلمة المرور وتأكيد البريد الإلكتروني.");
    } finally {
      setBusy(false);
    }
  }

  async function socialLogin(provider: SocialProvider) {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/student`,
          scopes: provider === "azure" ? "email" : "openid email profile",
          queryParams: provider === "google" ? { prompt: "select_account" } : { prompt: "select_account" },
        },
      });
      if (error) throw error;
      // Supabase redirects to the provider; the saved session is restored on /student.
    } catch (error) {
      console.error(`${provider} OAuth sign-in failed`, error);
      setMessage(
        provider === "google"
          ? "تعذر بدء الدخول باستخدام Google. تأكد من تفعيل Google OAuth في إعدادات Supabase."
          : "تعذر بدء الدخول باستخدام Microsoft. تأكد من تفعيل Azure (Microsoft) OAuth في إعدادات Supabase.",
      );
      setBusy(false);
    }
  }

  async function saveStudentProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || !profile) return;
    if (!department || !studyYear) {
      setMessage("اختر القسم والفرقة الدراسية أولًا حتى يظهر جدولك الصحيح.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.from("profiles").upsert({
        id: userId,
        full_name: profile.full_name || fullName.trim(),
        email: userEmail || null,
        department,
        study_year: studyYear,
      }, { onConflict: "id" });
      if (error) throw error;
      setProfile((current) => current ? { ...current, department, study_year: studyYear } : current);
      setProfileEditing(false);
      setMessage("تم حفظ بيانات الطالب. سيُستخدم القسم والفرقة لعرض جدولك الدراسي.");
    } catch (error) {
      console.error("Student profile save failed", error);
      setMessage("تعذر حفظ بيانات الطالب. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeOtherSessions() {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signOut({ scope: "others" });
      if (error) throw error;
      setMessage("تم إنهاء جلسات الدخول الأخرى مع الإبقاء على هذه الجلسة.");
    } catch (error) {
      console.error("Other sessions revoke failed", error);
      setMessage("تعذر إنهاء الجلسات الأخرى. حاول مرة أخرى.");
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
        const attachmentPath = `${userId}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("complaint-attachments").upload(attachmentPath, file, {
          contentType: file.type,
          upsert: false,
        });
        if (error) throw error;
        uploaded.push(attachmentPath);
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
      setMessage("وصلت رسالتك إلى إدارة الكلية، وستظل محفوظة في حسابك بعد تسجيل الخروج.");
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
    setBusy(true);
    const { error } = await supabase.auth.signOut({ scope: "local" });
    setBusy(false);
    if (error) {
      setMessage("تعذر تسجيل الخروج من هذه الجلسة. حاول مرة أخرى.");
      return;
    }
    setMessage("تم تسجيل الخروج من هذا الجهاز. ستظل شكاواك واقتراحاتك محفوظة.");
  }

  return (
    <section className="mx-auto min-h-[70vh] max-w-5xl px-4 py-12" dir="rtl">
      <p className="text-sm font-semibold text-gold">بوابة الطالب</p>
      <h1 className="mt-2 text-3xl font-bold text-foreground">حساب الطالب والشكاوى والاقتراحات</h1>

      {!userId ? (
        <div className="mt-8 max-w-xl space-y-5 rounded-2xl border border-border bg-card p-6 shadow-soft">
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-foreground">الدخول إلى حسابك</h2>
            <p className="text-sm text-muted-foreground">يمكنك استخدام البريد الجامعي أو حساب Google أو Microsoft. لن نطلب كلمة مرور حسابك الخارجي داخل الموقع.</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void socialLogin("google")}
              className="inline-flex min-h-12 items-center justify-center gap-3 rounded-xl border border-border bg-background px-4 py-3 font-semibold text-foreground transition hover:bg-muted disabled:opacity-50"
            >
              <GoogleMark /> تسجيل الدخول باستخدام Google
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void socialLogin("azure")}
              className="inline-flex min-h-12 items-center justify-center gap-3 rounded-xl border border-border bg-background px-4 py-3 font-semibold text-foreground transition hover:bg-muted disabled:opacity-50"
            >
              <MicrosoftMark /> تسجيل الدخول باستخدام Microsoft
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            أو باستخدام البريد الإلكتروني
            <span className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={authenticate} className="space-y-4">
            <div className="flex gap-2">
              <button type="button" onClick={() => setRegister(false)} className={`rounded-lg px-4 py-2 text-sm ${!register ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>تسجيل الدخول</button>
              <button type="button" onClick={() => setRegister(true)} className={`rounded-lg px-4 py-2 text-sm ${register ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>إنشاء حساب جديد</button>
            </div>

            {register && (
              <>
                <label className="block space-y-2 text-sm text-foreground">
                  الاسم بالكامل
                  <input value={fullName} onChange={(event) => setFullName(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
                </label>
                <label className="block space-y-2 text-sm text-foreground">
                  القسم
                  <select value={department} onChange={(event) => setDepartment(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-3">
                    <option value="">اختر القسم</option>
                    {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                  </select>
                </label>
                <label className="block space-y-2 text-sm text-foreground">
                  الفرقة الدراسية
                  <select value={studyYear} onChange={(event) => setStudyYear(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-3">
                    <option value="">اختر الفرقة</option>
                    {years.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
              </>
            )}

            <label className="block space-y-2 text-sm text-foreground">
              البريد الإلكتروني
              <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
            </label>
            <label className="block space-y-2 text-sm text-foreground">
              كلمة المرور
              <input type="password" autoComplete={register ? "new-password" : "current-password"} minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
            </label>
            <button disabled={busy} className="w-full rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">
              {busy ? "جارٍ التنفيذ..." : register ? "إنشاء الحساب" : "دخول بالبريد الإلكتروني"}
            </button>
          </form>
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-12 place-items-center rounded-full bg-secondary text-primary"><UserRound className="size-6" /></span>
                <div>
                  <p className="font-bold text-foreground">{profile?.full_name || "حساب الطالب"}</p>
                  <p className="text-sm text-muted-foreground" dir="ltr">{userEmail}</p>
                  <p className="mt-1 text-xs text-success">جلسة دخول آمنة وبيانات محفوظة</p>
                </div>
              </div>
              <button type="button" onClick={() => void signOut()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted disabled:opacity-50">
                <LogOut className="size-4" /> تسجيل الخروج
              </button>
            </div>

            <div className="mt-5 border-t border-border pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-foreground">بيانات الطالب والجلسات</h2>
                  <p className="text-xs text-muted-foreground">
                    {sessionExpiresAt ? `تنتهي صلاحية الجلسة الحالية تقريبًا: ${new Date(sessionExpiresAt * 1000).toLocaleString("ar-EG")}` : "الجلسة الحالية نشطة"}
                  </p>
                </div>
                <button type="button" onClick={() => void revokeOtherSessions()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50">
                  <ShieldCheck className="size-4" /> إنهاء الجلسات الأخرى
                </button>
              </div>

              {(!profile?.department || !profile?.study_year || profileEditing) && (
                <form onSubmit={saveStudentProfile} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="space-y-2 text-sm text-foreground">
                    القسم
                    <select value={department} onChange={(event) => setDepartment(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-3">
                      <option value="">اختر القسم</option>
                      {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                    </select>
                  </label>
                  <label className="space-y-2 text-sm text-foreground">
                    الفرقة الدراسية
                    <select value={studyYear} onChange={(event) => setStudyYear(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-3">
                      <option value="">اختر الفرقة</option>
                      {years.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                  <button disabled={busy} className="rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground sm:col-span-2 disabled:opacity-50">حفظ بيانات الطالب</button>
                </form>
              )}

              {profile?.department && profile?.study_year && !profileEditing && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted-foreground">
                    القسم: {departments.find((item) => item.slug === profile.department)?.name ?? profile.department} · {profile.study_year}
                  </p>
                  <button type="button" onClick={() => setProfileEditing(true)} className="text-xs font-semibold text-primary underline">تعديل بياناتي</button>
                </div>
              )}
            </div>
          </section>

          <form onSubmit={submitComplaint} className="grid gap-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <h2 className="text-xl font-bold text-foreground">إرسال شكوى أو اقتراح</h2>
            <label className="space-y-2 text-sm text-foreground">
              نوع الرسالة
              <select value={kind} onChange={(event) => setKind(event.target.value as "complaint" | "suggestion")} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                <option value="complaint">شكوى</option>
                <option value="suggestion">اقتراح</option>
              </select>
            </label>
            <label className="space-y-2 text-sm text-foreground">
              عنوان الرسالة
              <input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
            </label>
            <label className="space-y-2 text-sm text-foreground">
              التفاصيل
              <textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={5000} rows={5} required className="w-full rounded-lg border border-input bg-background p-3" />
            </label>
            <label className="space-y-2 text-sm text-foreground">
              صور مرفقة (حتى 4 صور، 5MB للصورة)
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} className="block w-full text-sm" />
            </label>
            <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">
              {busy ? "جارٍ الإرسال..." : "إرسال إلى الإدارة"}
            </button>
          </form>

          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-foreground">متابعة رسائلي</h2>
              <button type="button" onClick={() => void loadComplaints()} className="text-sm font-semibold text-primary underline">تحديث الرسائل</button>
            </div>
            {items.length === 0 ? (
              <p className="rounded-xl bg-muted p-5 text-muted-foreground">لا توجد رسائل سابقة.</p>
            ) : items.map((item) => (
              <article key={item.id} className="space-y-2 rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-foreground">{item.subject}</h3>
                  <span className="rounded-full bg-muted px-3 py-1 text-xs text-foreground">
                    {item.status === "new" ? "جديدة" : item.status === "in_review" ? "قيد المراجعة" : "تم الحل"}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">{item.kind === "complaint" ? "شكوى" : "اقتراح"} · {new Date(item.created_at).toLocaleString("ar-EG")}</p>
                <p className="whitespace-pre-wrap text-foreground">{item.details}</p>
                {item.attachments.length > 0 && <p className="text-xs text-muted-foreground">عدد الصور المرفقة: {item.attachments.length}</p>}
                {item.admin_reply && (
                  <div className="rounded-lg bg-secondary p-4">
                    <p className="text-sm font-bold text-foreground">رد الإدارة</p>
                    <p className="mt-1 whitespace-pre-wrap text-foreground">{item.admin_reply}</p>
                  </div>
                )}
              </article>
            ))}
          </section>
        </div>
      )}

      {message && (
        <p role="status" aria-live="polite" className="mt-5 flex items-start gap-2 rounded-xl border border-border bg-muted p-4 text-sm text-foreground">
          <AlertCircle className="mt-0.5 size-4 shrink-0" /> {message}
        </p>
      )}
    </section>
  );
}
