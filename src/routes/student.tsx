import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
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
  department: string;
  study_year: string;
};

export const Route = createFileRoute("/student")({
  head: () => ({
    meta: [{ title: "حساب الطالب والشكاوى | كلية التربية النوعية – جامعة الإسكندرية" }],
  }),
  component: StudentPage,
});

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 shrink-0">
      <path fill="#4285F4" d="M23.49 12.27c0-.8-.07-1.57-.21-2.32H12v4.39h6.44a5.5 5.5 0 0 1-2.39 3.61v2.94h3.88c2.27-2.09 3.56-5.17 3.56-8.62z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-2.94c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.27v3.03A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.27 13.2a7.2 7.2 0 0 1 0-4.4V5.77H1.27a12 12 0 0 0 0 10.46z" />
      <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.6 4.59 1.82l3.44-3.44C17.94 1.17 15.22 0 12 0A12 12 0 0 0 1.27 5.77l4 3.03C6.22 5.96 8.87 4.76 12 4.76z" />
    </svg>
  );
}

function MicrosoftMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 shrink-0">
      <path fill="#F25022" d="M1 1h10.4v10.4H1z" />
      <path fill="#7FBA00" d="M12.6 1H23v10.4H12.6z" />
      <path fill="#00A4EF" d="M1 12.6h10.4V23H1z" />
      <path fill="#FFB900" d="M12.6 12.6H23V23H12.6z" />
    </svg>
  );
}

function StudentPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState("");
  const [providerName, setProviderName] = useState("");
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [department, setDepartment] = useState("");
  const [studyYear, setStudyYear] = useState("");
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

  async function ensureStudentProfile(
    user: { id: string; email?: string; user_metadata?: Record<string, unknown> },
    allowCreate = false,
  ) {
    const { data, error } = await supabase
      .from("profiles")
      .select("full_name,email,department,study_year")
      .eq("id", user.id)
      .maybeSingle();

    if (error) throw error;

    const normalizedAuthEmail = user.email?.trim().toLowerCase();
    const normalizedProfileEmail = data?.email?.trim().toLowerCase();
    if (data && normalizedProfileEmail && normalizedAuthEmail && normalizedProfileEmail !== normalizedAuthEmail) {
      throw new Error("STUDENT_PROFILE_EMAIL_MISMATCH");
    }

    const metadataName =
      (typeof user.user_metadata?.["full_name"] === "string" && user.user_metadata["full_name"]) ||
      (typeof user.user_metadata?.["name"] === "string" && user.user_metadata["name"]) ||
      "";

    if (data) {
      setFullName(data.full_name || metadataName);
      setDepartment(data.department ?? "");
      setStudyYear(data.study_year ?? "");
      if ((!data.full_name && metadataName) || (!data.email && user.email)) {
        const { error: profileUpdateError } = await supabase
          .from("profiles")
          .update({
            ...(!data.full_name && metadataName ? { full_name: metadataName } : {}),
            ...(!data.email && user.email ? { email: user.email } : {}),
          })
          .eq("id", user.id);
        if (profileUpdateError) throw profileUpdateError;
      }
      return;
    }

    // OAuth sign-in must never provision a student profile. Only the explicit
    // email registration flow may create a new student record.
    if (!allowCreate) throw new Error("STUDENT_PROFILE_NOT_FOUND");

    const { error: insertError } = await supabase.from("profiles").insert({
      id: user.id,
      full_name: metadataName,
      email: user.email ?? null,
    });
    if (insertError) throw insertError;
    setFullName(metadataName);
    setDepartment("");
    setStudyYear("");
  }

  async function applySession(session: NonNullable<Awaited<ReturnType<typeof supabase.auth.getSession>>["data"]["session"]>) {
    await ensureStudentProfile(session.user);
    setUserId(session.user.id);
    setUserEmail(session.user.email ?? "");
    setProviderName(
      typeof session.user.app_metadata?.provider === "string"
        ? session.user.app_metadata.provider
        : "email",
    );
    setSessionExpiresAt(session.expires_at ?? null);
    await loadComplaints();
  }

  useEffect(() => {
    let live = true;

    const loadInitialSession = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (!live) return;
      if (error) {
        setMessage("تعذر استعادة جلسة الدخول. حاول تسجيل الدخول مرة أخرى.");
        return;
      }
      if (data.session) {
        try {
          await applySession(data.session);
        } catch (profileError) {
          console.error("Student session setup failed", profileError);
          await supabase.auth.signOut({ scope: "local" });
          setUserId(null);
          setUserEmail("");
          setProviderName("");
          setSessionExpiresAt(null);
          setItems([]);
          setMessage(
            profileError instanceof Error && profileError.message === "STUDENT_PROFILE_NOT_FOUND"
              ? "هذا البريد غير مرتبط بحساب طالب مسجل. استخدم البريد المسجل لدى الكلية أو تواصل مع شؤون الطلاب."
              : profileError instanceof Error && profileError.message === "STUDENT_PROFILE_EMAIL_MISMATCH"
                ? "تعذر مطابقة البريد مع ملف الطالب. استخدم البريد المسجل في حسابك لدى الكلية."
                : "تعذر التحقق من ملف الطالب. تم إنهاء الجلسة لحماية بيانات الحساب.",
          );
        }
      }
    };

    const query = new URLSearchParams(window.location.search);
    const oauthError = query.get("error_description") || query.get("error");
    if (oauthError) {
      setMessage("لم يكتمل تسجيل الدخول عبر مزود الحساب. تأكد من إعداد المزود وعنوان إعادة التوجيه ثم حاول مجددًا.");
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    void loadInitialSession();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!live) return;
      if (!session?.user) {
        setUserId(null);
        setUserEmail("");
        setProviderName("");
        setSessionExpiresAt(null);
        setItems([]);
        return;
      }

      // Do not expose the authenticated student area until the existing
      // profile and its email have both been matched successfully.
      setUserId(null);
      window.setTimeout(() => {
        if (!live) return;
        void ensureStudentProfile(session.user)
          .then(async () => {
            if (!live) return;
            setUserId(session.user.id);
            setUserEmail(session.user.email ?? "");
            setProviderName(
              typeof session.user.app_metadata?.provider === "string"
                ? session.user.app_metadata.provider
                : "email",
            );
            setSessionExpiresAt(session.expires_at ?? null);
            await loadComplaints();
          })
          .catch(async (error) => {
            console.error("Student auth state sync failed", error);
            await supabase.auth.signOut({ scope: "local" });
            if (!live) return;
            setUserId(null);
            setUserEmail("");
            setProviderName("");
            setSessionExpiresAt(null);
            setItems([]);
            setMessage(
              error instanceof Error && error.message === "STUDENT_PROFILE_NOT_FOUND"
                ? "هذا البريد غير مرتبط بحساب طالب مسجل. استخدم البريد المسجل لدى الكلية أو تواصل مع شؤون الطلاب."
                : error instanceof Error && error.message === "STUDENT_PROFILE_EMAIL_MISMATCH"
                  ? "تعذر مطابقة البريد مع ملف الطالب. استخدم البريد المسجل في حسابك لدى الكلية."
                  : "تعذر التحقق من ملف الطالب. تم إنهاء الجلسة لحماية بيانات الحساب.",
            );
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
          options: { data: { full_name: fullName.trim() } },
        });
        if (error) throw error;
        if (!data.session || !data.user) {
          setMessage("تم إنشاء الحساب. راجع بريدك الإلكتروني لتأكيد الحساب ثم سجّل الدخول.");
          return;
        }
        await ensureStudentProfile(data.user, true);
        if (department || studyYear) {
          await supabase.from("profiles").update({
            full_name: fullName.trim(),
            department: department || null,
            study_year: studyYear || null,
          }).eq("id", data.user.id);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
      setPassword("");
      setMessage("تم تسجيل الدخول بنجاح.");
    } catch (error) {
      console.error("Student email authentication failed", error);
      const description = error instanceof Error ? error.message.toLowerCase() : "";
      if (description.includes("invalid login")) {
        setMessage("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
      } else if (description.includes("already registered")) {
        setMessage("هذا البريد مسجل بالفعل. اختر تسجيل الدخول بدل إنشاء حساب جديد.");
      } else if (description.includes("email not confirmed")) {
        setMessage("يجب تأكيد البريد الإلكتروني من الرسالة التي وصلتك قبل تسجيل الدخول.");
      } else {
        setMessage("تعذر تسجيل الدخول أو إنشاء الحساب. راجع البيانات وحاول مرة أخرى.");
      }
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
          scopes: provider === "azure" ? "email" : "openid email profile",
        },
      });
      if (error) throw error;
    } catch (error) {
      console.error(`Student ${provider} OAuth failed`, error);
      setMessage(
        provider === "google"
          ? "تعذر بدء تسجيل الدخول باستخدام Google. قد لا يكون مزود Google مفعّلًا في إعدادات Supabase بعد."
          : "تعذر بدء تسجيل الدخول باستخدام Microsoft. قد لا يكون مزود Azure (Microsoft) مفعّلًا في إعدادات Supabase بعد.",
      );
      setBusy(false);
    }
  }

  async function saveStudentDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.from("profiles").update({
        full_name: fullName.trim(),
        department: department || null,
        study_year: studyYear || null,
      }).eq("id", userId);
      if (error) throw error;
      setMessage("تم حفظ بيانات الطالب. سيُستخدم القسم والفرقة لتخصيص الجدول الدراسي.");
    } catch (error) {
      console.error("Student profile update failed", error);
      setMessage("تعذر حفظ بيانات الطالب. حاول مرة أخرى.");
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
        const { error } = await supabase.storage.from("complaint-attachments").upload(path, file, {
          contentType: file.type,
          upsert: false,
        });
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

  async function signOut(scope: "local" | "global") {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signOut({ scope });
      if (error) throw error;
      setUserId(null);
      setUserEmail("");
      setProviderName("");
      setSessionExpiresAt(null);
      setItems([]);
      setDepartment("");
      setStudyYear("");
      setMessage(scope === "global" ? "تم تسجيل الخروج من جميع الأجهزة." : "تم تسجيل الخروج من هذا الجهاز.");
    } catch (error) {
      console.error("Student sign out failed", error);
      setMessage("تعذر تسجيل الخروج حاليًا. حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto min-h-[70vh] max-w-5xl px-4 py-12" dir="rtl">
      <p className="text-sm font-semibold text-gold">بوابة الطالب</p>
      <h1 className="mt-2 text-3xl font-bold text-foreground">حساب الطالب والشكاوى والاقتراحات</h1>

      {!userId ? (
        <div className="mt-8 max-w-xl space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
          <h2 className="text-lg font-bold text-foreground">تسجيل الدخول الآمن إلى حساب الطالب</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            استخدم البريد الإلكتروني نفسه المسجل في ملفك لدى الكلية. سيتم ربط Google أو Microsoft بالحساب الموجود تلقائيًا فقط بعد التحقق من البريد، ولن يُنشأ ملف طالب جديد عند الدخول الاجتماعي.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => signInWithProvider("google")}
              className="flex min-h-12 items-center justify-center gap-3 rounded-xl border border-border bg-background px-4 py-3 font-semibold text-foreground transition hover:bg-muted disabled:opacity-50"
            >
              <GoogleMark />
              تسجيل الدخول باستخدام Google
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => signInWithProvider("azure")}
              className="flex min-h-12 items-center justify-center gap-3 rounded-xl border border-border bg-background px-4 py-3 font-semibold text-foreground transition hover:bg-muted disabled:opacity-50"
            >
              <MicrosoftMark />
              تسجيل الدخول باستخدام Microsoft
            </button>
          </div>

          <div className="flex items-center gap-3 py-1 text-xs text-muted-foreground">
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
                  <input value={fullName} onChange={(event) => setFullName(event.target.value)} required maxLength={160} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
                </label>
                <label className="block space-y-2 text-sm text-foreground">
                  القسم (اختياري)
                  <select value={department} onChange={(event) => setDepartment(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                    <option value="">اختر القسم</option>
                    {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                  </select>
                </label>
                <label className="block space-y-2 text-sm text-foreground">
                  الفرقة الدراسية (اختياري)
                  <select value={studyYear} onChange={(event) => setStudyYear(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                    <option value="">اختر الفرقة</option>
                    {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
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
              {busy ? "جارٍ التنفيذ..." : register ? "إنشاء حساب جديد" : "دخول بالبريد الإلكتروني"}
            </button>
          </form>
          <p className="text-xs leading-6 text-muted-foreground">
            لا نطلب كلمة مرور حساب Google أو Microsoft داخل الموقع. يتم تسجيل الدخول لدى مزود الخدمة الرسمي عبر صفحة آمنة.
          </p>
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-5">
            <div>
              <p className="font-semibold text-success">أنت مسجل الدخول. تظهر هنا رسائلك أنت فقط.</p>
              <p className="mt-1 text-sm text-muted-foreground">{userEmail} · {providerName === "azure" ? "Microsoft" : providerName === "google" ? "Google" : "البريد الإلكتروني"}</p>
              {sessionExpiresAt && <p className="mt-1 text-xs text-muted-foreground">انتهاء الجلسة: {new Date(sessionExpiresAt * 1000).toLocaleString("ar-EG")}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => signOut("local")} className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-muted disabled:opacity-50">تسجيل الخروج من هذا الجهاز</button>
              <button type="button" disabled={busy} onClick={() => signOut("global")} className="rounded-lg border border-destructive/50 px-4 py-2 text-sm text-destructive hover:bg-destructive/5 disabled:opacity-50">تسجيل الخروج من جميع الأجهزة</button>
            </div>
          </div>

          <form onSubmit={saveStudentDetails} className="grid gap-3 rounded-2xl border border-border bg-card p-6 shadow-soft md:grid-cols-3">
            <div className="md:col-span-3">
              <h2 className="text-xl font-bold text-foreground">بيانات الطالب لتخصيص الجدول الدراسي</h2>
              <p className="mt-1 text-sm text-muted-foreground">احفظ القسم والفرقة مرة واحدة لعرض جدولك تلقائيًا عند فتح صفحة الجداول.</p>
            </div>
            <label className="space-y-2 text-sm text-foreground md:col-span-3">
              الاسم بالكامل
              <input value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={160} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
            </label>
            <label className="space-y-2 text-sm text-foreground">
              القسم
              <select value={department} onChange={(event) => setDepartment(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                <option value="">اختر القسم</option>
                {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm text-foreground">
              الفرقة الدراسية
              <select value={studyYear} onChange={(event) => setStudyYear(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                <option value="">اختر الفرقة</option>
                {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
              </select>
            </label>
            <button disabled={busy} className="self-end rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">حفظ بيانات الطالب</button>
          </form>

          <form onSubmit={submitComplaint} className="grid gap-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <h2 className="text-xl font-bold text-foreground">إرسال شكوى أو اقتراح</h2>
            <label className="space-y-2 text-sm text-foreground">نوع الرسالة
              <select value={kind} onChange={(event) => setKind(event.target.value as "complaint" | "suggestion")} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                <option value="complaint">شكوى</option><option value="suggestion">اقتراح</option>
              </select>
            </label>
            <label className="space-y-2 text-sm text-foreground">عنوان الرسالة
              <input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
            </label>
            <label className="space-y-2 text-sm text-foreground">التفاصيل
              <textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={5000} rows={5} required className="w-full rounded-lg border border-input bg-background p-3" />
            </label>
            <label className="space-y-2 text-sm text-foreground">صور مرفقة (حتى 4 صور، 5MB للصورة)
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} className="block w-full text-sm" />
            </label>
            <button disabled={busy} className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ الإرسال..." : "إرسال إلى الإدارة"}</button>
          </form>

          <section className="space-y-4">
            <h2 className="text-xl font-bold text-foreground">متابعة رسائلي</h2>
            {items.length === 0 ? <p className="rounded-xl bg-muted p-5 text-muted-foreground">لا توجد رسائل سابقة.</p> : items.map((item) => (
              <article key={item.id} className="space-y-2 rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-foreground">{item.subject}</h3>
                  <span className="rounded-full bg-muted px-3 py-1 text-xs text-foreground">{item.status === "new" ? "جديدة" : item.status === "in_review" ? "قيد المراجعة" : "تم الحل"}</span>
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

      {message && <p role="status" className="mt-5 rounded-xl border border-border bg-muted p-4 text-sm text-foreground">{message}</p>}
    </section>
  );
}
