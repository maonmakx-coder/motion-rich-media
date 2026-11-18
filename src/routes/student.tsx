import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { IconTutorialButton } from "@/components/site/IconTutorialButton";
import { departments, years } from "@/lib/site-data";
import {
  authRedirectErrorMessage,
  emailAuthErrorMessage,
  getAuthProviderSettings,
  oauthAuthErrorMessage,
  readAuthRedirectError,
  readHashSessionTokens,
  type AuthProviderSettings,
  type OAuthProvider,
} from "@/lib/student-auth";
import { verifyStudentSignIn, type StudentSignInCheck } from "@/lib/student-auth.functions";
import { hasMessageDraft, takeMessageDraft } from "@/lib/message-draft";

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
  staticData: { sitemap: "exclude-subtree" },
  head: () => ({
    meta: [{ title: "حساب الطالب والشكاوى | كلية التربية النوعية – جامعة الإسكندرية" }],
  }),
  component: StudentPage,
});

type AuthUser = { id: string; email?: string | undefined; user_metadata?: Record<string, unknown> };

function rejectionMessage(reason: Exclude<StudentSignInCheck, { ok: true }>["reason"]) {
  switch (reason) {
    case "duplicate":
      return "هذا البريد مسجل بالفعل بحساب طالب. سجّل الدخول بالبريد الإلكتروني وكلمة المرور.";
    case "unverified":
      return "لم يتم التحقق من بريدك الإلكتروني بعد. أكّد البريد من الرسالة التي وصلتك ثم سجّل الدخول.";
    case "admin":
      return "هذا الحساب مخصص لإدارة الموقع ولا يمكن استخدامه في بوابة الطالب.";
    case "no_email":
      return "لا يحتوي هذا الحساب على بريد إلكتروني، لذلك لا يمكن ربطه بملف طالب.";
  }
}

function metadataString(user: AuthUser, key: string) {
  const value = user.user_metadata?.[key];
  return typeof value === "string" ? value.trim() : "";
}

/** Official Google "G" mark. */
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

/** Official Microsoft four-square logo. */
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

const PROVIDER_LABEL: Record<OAuthProvider, string> = { google: "Google", azure: "Microsoft" };

function StudentPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState("");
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
  // Text dictated with the speech-to-text tool, waiting to be sent to the administration.
  const [draftWaiting, setDraftWaiting] = useState(false);
  const [draftApplied, setDraftApplied] = useState(false);
  const messageFormRef = useRef<HTMLFormElement>(null);
  const subjectInputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [items, setItems] = useState<Complaint[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [canResendConfirmation, setCanResendConfirmation] = useState(false);
  // Which sign-in providers are enabled in Supabase Auth (null while checking).
  const [providers, setProviders] = useState<AuthProviderSettings | null>(null);
  const [providersLoadError, setProvidersLoadError] = useState(false);
  const [providerName, setProviderName] = useState("email");
  const providerOptions = ["google", "azure"] as const;
  const enabledProviders = providers
    ? providerOptions.filter((provider) => providers[provider])
    : providersLoadError
      ? providerOptions
      : [];
  const unavailableProviders = providers
    ? providerOptions.filter((provider) => !providers[provider])
    : [];
  const verifiedUserRef = useRef<string | null>(null);
  const pendingUserRef = useRef<string | null>(null);

  async function loadComplaints() {
    const { data, error } = await supabase
      .from("complaints")
      .select("id,kind,subject,details,attachments,status,admin_reply,created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    setItems((data ?? []) as Complaint[]);
  }

  /**
   * Loads the student's profile row (public.profiles, keyed by auth user id).
   * The database trigger `on_auth_user_created` creates that row for every new
   * account, so existing students keep their department/year data.
   */
  async function ensureStudentProfile(user: AuthUser) {
    const { data, error } = await supabase
      .from("profiles")
      .select("full_name,email,department,study_year")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw error;

    const metadataName = metadataString(user, "full_name") || metadataString(user, "name");
    const metadataDepartment = metadataString(user, "department");
    const metadataYear = metadataString(user, "study_year");
    const validDepartment = departments.some((item) => item.slug === metadataDepartment) ? metadataDepartment : "";
    const validYear = years.some((_item, index) => String(index) === metadataYear) ? metadataYear : "";

    if (!data) {
      // Safety net in case the trigger did not run (RLS allows inserting own row).
      const { error: insertError } = await supabase.from("profiles").insert({
        id: user.id,
        full_name: metadataName,
        email: user.email ?? null,
        department: validDepartment || null,
        study_year: validYear || null,
      });
      if (insertError) {
        // A concurrent insert by the trigger is fine; anything else is not.
        if (insertError.code !== "23505") throw insertError;
        return ensureStudentProfile(user);
      }
      setFullName(metadataName);
      setDepartment(validDepartment);
      setStudyYear(validYear);
      return;
    }

    // Fill gaps from data the student entered at registration (kept in auth
    // metadata so it survives the email-confirmation round trip) without ever
    // overwriting values already saved in the profile.
    const patch: { full_name?: string; email?: string; department?: string; study_year?: string } = {};
    if (!data.full_name && metadataName) patch.full_name = metadataName;
    if (user.email && data.email?.trim().toLowerCase() !== user.email.trim().toLowerCase()) patch.email = user.email;
    if (!data.department && validDepartment) patch.department = validDepartment;
    if (!data.study_year && validYear) patch.study_year = validYear;

    setFullName(patch.full_name ?? data.full_name ?? "");
    setDepartment(patch.department ?? data.department ?? "");
    setStudyYear(patch.study_year ?? data.study_year ?? "");

    if (Object.keys(patch).length > 0) {
      const { error: profileUpdateError } = await supabase.from("profiles").update(patch).eq("id", user.id);
      if (profileUpdateError) console.error("Student profile sync failed", profileUpdateError);
    }
  }

  function clearStudentState() {
    verifiedUserRef.current = null;
    setUserId(null);
    setUserEmail("");
    setSessionExpiresAt(null);
    setItems([]);
  }

  async function syncSession(session: Session | null) {
    if (!session?.user) {
      clearStudentState();
      return;
    }
    const user = session.user;
    // Token refreshes and duplicate events for an already verified student must
    // not hide the student area (that used to discard what the student typed).
    if (verifiedUserRef.current === user.id) {
      setUserEmail(user.email ?? "");
      setSessionExpiresAt(session.expires_at ?? null);
      return;
    }
    if (pendingUserRef.current === user.id) return;
    pendingUserRef.current = user.id;
    try {
      // Server-side check (service role): verified email, no duplicate account.
      const check = await verifyStudentSignIn();
      if (!check.ok) {
        await supabase.auth.signOut({ scope: "local" });
        clearStudentState();
        setMessage(rejectionMessage(check.reason));
        return;
      }
      await ensureStudentProfile(user);
      verifiedUserRef.current = user.id;
      setUserId(user.id);
      setUserEmail(user.email ?? "");
      setProviderName(typeof user.app_metadata?.provider === "string" ? user.app_metadata.provider : "email");
      setSessionExpiresAt(session.expires_at ?? null);
      setPassword("");
      const draft = takeMessageDraft();
      if (draft) {
        setDetails((current) => (current.trim() ? `${current.trim()}\n${draft}` : draft).slice(0, 5000));
        setDraftWaiting(false);
        setDraftApplied(true);
      }
      try {
        await loadComplaints();
      } catch (complaintsError) {
        console.error("Loading student messages failed", complaintsError);
        setMessage("تم تسجيل الدخول، لكن تعذر تحميل رسائلك السابقة حاليًا.");
      }
    } catch (profileError) {
      console.error("Student session setup failed", profileError);
      await supabase.auth.signOut({ scope: "local" });
      clearStudentState();
      setMessage("تعذر التحقق من ملف الطالب. تم إنهاء الجلسة لحماية بيانات الحساب، حاول تسجيل الدخول مرة أخرى.");
    } finally {
      pendingUserRef.current = null;
    }
  }

  useEffect(() => {
    setDraftWaiting(hasMessageDraft());
  }, []);

  // Show the student where the dictated text went.
  useEffect(() => {
    if (!draftApplied || !userId) return;
    setMessage("تم نقل النص الذي سجلته بالصوت إلى خانة «التفاصيل». اكتب عنوانًا للرسالة ثم اضغط «إرسال إلى الإدارة».");
    const form = messageFormRef.current;
    if (form && typeof form.scrollIntoView === "function") form.scrollIntoView({ behavior: "smooth", block: "center" });
    subjectInputRef.current?.focus({ preventScroll: true });
    setDraftApplied(false);
  }, [draftApplied, userId]);

  useEffect(() => {
    let live = true;

    // Restore a session returned by an email confirmation link, if present.
    const hashTokens = readHashSessionTokens(window.location.hash);
    if (hashTokens) {
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
      void supabase.auth.setSession(hashTokens).then(({ error }) => {
        if (error) {
          console.error("Could not restore the returned session", error);
          if (live) setMessage("لم يكتمل تسجيل الدخول. حاول مرة أخرى.");
        }
      });
    }

    const redirectError = readAuthRedirectError(window.location);
    if (redirectError) {
      console.error("Auth redirect returned an error", redirectError);
      setMessage(authRedirectErrorMessage(redirectError));
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    getAuthProviderSettings({ refresh: true })
      .then((settings) => {
        if (live) {
          setProviders(settings);
          setProvidersLoadError(false);
        }
      })
      .catch((error) => {
        // If the public settings endpoint is temporarily unreachable, keep
        // the real OAuth actions available; Supabase Auth remains authoritative.
        console.error("Could not read enabled sign-in providers", error);
        if (live) setProvidersLoadError(true);
      });

    // onAuthStateChange emits INITIAL_SESSION right away (including a session
    // returned from Google, Microsoft or an email confirmation link), so it is
    // the single place the page reacts to sign-in and sign-out.
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer: Supabase calls must not run inside this callback.
      window.setTimeout(() => {
        if (live) void syncSession(session);
      }, 0);
    });

    return () => {
      live = false;
      listener.subscription.unsubscribe();
    };
    // Subscribe once per mount; syncSession only uses refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setCanResendConfirmation(false);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (register) {
        if (normalizedEmail.toLowerCase() === "admin@edusp-portal.app") {
          setMessage("هذا البريد مخصص لإدارة الموقع ولا يمكن استخدامه لحساب طالب.");
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/student`,
            data: {
              full_name: fullName.trim(),
              ...(department ? { department } : {}),
              ...(studyYear ? { study_year: studyYear } : {}),
            },
          },
        });
        if (error) throw error;
        // With email confirmation on, Supabase hides existing accounts by
        // returning a user without identities instead of an error.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setRegister(false);
          setMessage("هذا البريد مسجل بالفعل. اختر تسجيل الدخول بدل إنشاء حساب جديد.");
          return;
        }
        if (!data.session) {
          setRegister(false);
          setPassword("");
          setMessage("تم إنشاء الحساب. راجع بريدك الإلكتروني واضغط رابط التأكيد، وستعود مباشرة إلى صفحة الطالب.");
          return;
        }
        // The new session is picked up by onAuthStateChange → syncSession.
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
        if (error) throw error;
      }
      setPassword("");
      setMessage(register ? "تم إنشاء الحساب وتسجيل الدخول بنجاح." : "تم تسجيل الدخول بنجاح.");
    } catch (error) {
      console.error("Student email authentication failed", error);
      const code =
        typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
          ? error.code
          : "";
      setCanResendConfirmation(code === "email_not_confirmed" || (error instanceof Error && /email not confirmed/i.test(error.message)));
      setMessage(emailAuthErrorMessage(error, register));
    } finally {
      setBusy(false);
    }
  }

  async function resendSignupConfirmation() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setMessage("اكتب البريد الإلكتروني أولًا لإعادة إرسال رابط التأكيد.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: normalizedEmail,
        options: { emailRedirectTo: `${window.location.origin}/student` },
      });
      if (error) throw error;
      setCanResendConfirmation(false);
      setMessage("إذا كان البريد مسجلًا ويحتاج إلى التأكيد، فسيصلك رابط جديد. راجع صندوق الوارد والرسائل غير المرغوب فيها.");
    } catch (error) {
      console.error("Student confirmation email resend failed", error);
      setMessage(emailAuthErrorMessage(error, false));
    } finally {
      setBusy(false);
    }
  }

  /**
   * Real Google / Microsoft sign-in through Supabase Auth. Supabase opens the
   * provider's own page (Google account chooser, Microsoft login), then returns
   * to /student, where the server-side check confirms the verified email and
   * blocks duplicate accounts before the student area opens. A Google or
   * Microsoft login with an email already registered in the college is linked
   * by Supabase to that same student account.
   */
  async function signInWithProvider(provider: OAuthProvider) {
    setBusy(true);
    setMessage("");
    try {
      const settings = await getAuthProviderSettings({ refresh: true }).catch(() => null);
      if (settings) {
        setProviders(settings);
        setProvidersLoadError(false);
      } else {
        setProvidersLoadError(true);
      }
      if (settings && !settings[provider]) {
        setMessage(`تسجيل الدخول باستخدام ${PROVIDER_LABEL[provider]} غير متاح حاليًا. استخدم البريد الإلكتروني وكلمة المرور.`);
        setBusy(false);
        return;
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/student`,
          // Supabase's Azure provider requires the email scope.
          scopes: provider === "azure" ? "email" : "openid email profile",
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) throw error;
      // The browser is now on Google's / Microsoft's sign-in page.
    } catch (error) {
      console.error(`Student ${provider} sign-in failed`, error);
      setMessage(oauthAuthErrorMessage(error, provider));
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
      clearStudentState();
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
      <div className={userId ? "" : "text-center"}>
        <p className="text-sm font-semibold text-gold">بوابة الطالب</p>
        <h1 className="mt-2 text-3xl font-bold text-foreground">حساب الطالب والشكاوى والاقتراحات</h1>
      </div>

      {!userId ? (
        <div className="mx-auto mt-8 w-full max-w-md space-y-5 rounded-2xl border border-border bg-card p-6 shadow-soft sm:p-8">
          <div className="space-y-2 text-center">
            <h2 className="text-xl font-bold text-foreground">تسجيل الدخول إلى حساب الطالب</h2>
            <p className="text-sm leading-6 text-muted-foreground">
              {enabledProviders.length > 0
                ? `استخدم حساب ${enabledProviders.map((provider) => PROVIDER_LABEL[provider]).join(" أو ")} أو البريد الإلكتروني المسجل في ملفك لدى الكلية.`
                : "استخدم البريد الإلكتروني المسجل في ملفك لدى الكلية وكلمة المرور."}
            </p>
          </div>
          {draftWaiting && (
            <p className="rounded-xl border border-gold/50 bg-gold/10 p-3 text-sm text-foreground">
              لديك نص مسجَّل بالصوت جاهز للإرسال. سجّل الدخول وسيظهر في نموذج رسالتك إلى إدارة الكلية.
            </p>
          )}
          {message && <p role="status" className="rounded-xl border border-border bg-muted p-4 text-sm text-foreground">{message}</p>}
          {canResendConfirmation && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void resendSignupConfirmation()}
              className="w-full rounded-lg border border-border px-4 py-2 text-sm font-semibold text-primary hover:bg-muted disabled:opacity-50"
            >
              إعادة إرسال رابط تأكيد البريد الإلكتروني
            </button>
          )}
          {unavailableProviders.length > 0 && (
            <p className="rounded-xl border border-border bg-muted p-3 text-sm text-muted-foreground">
              تسجيل الدخول باستخدام {unavailableProviders.map((provider) => PROVIDER_LABEL[provider]).join(" و")} غير مفعّل حاليًا في Supabase Auth. استخدم البريد الإلكتروني أو اطلب من مسؤول الموقع تفعيل المزوّد.
            </p>
          )}
          {providersLoadError && (
            <p className="rounded-xl border border-border bg-muted p-3 text-sm text-muted-foreground">
              تعذر قراءة حالة تسجيل الدخول عبر Google وMicrosoft الآن. يمكنك تجربة الأزرار؛ وسيظهر لك تنبيه واضح إذا لم يكن المزوّد مفعّلًا.
            </p>
          )}

          {/* OAuth buttons call the real Supabase Auth provider flow. */}
          {enabledProviders.length > 0 && (
            <>
              <div className="grid gap-3">
                {enabledProviders.map((provider) => (
                  <button
                    key={provider}
                    type="button"
                    disabled={busy}
                    onClick={() => void signInWithProvider(provider)}
                    className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-border bg-background px-4 py-3 font-semibold text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {provider === "google" ? <GoogleMark /> : <MicrosoftMark />}
                    <span>تسجيل الدخول باستخدام {PROVIDER_LABEL[provider]}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                أو باستخدام البريد الإلكتروني
                <span className="h-px flex-1 bg-border" />
              </div>
            </>
          )}

          <form onSubmit={authenticate} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
              <button type="button" onClick={() => setRegister(false)} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${!register ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground hover:bg-background/60"}`}>تسجيل الدخول</button>
              <button type="button" onClick={() => setRegister(true)} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${register ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground hover:bg-background/60"}`}>إنشاء حساب جديد</button>
            </div>
            <div className="flex justify-end">
              <IconTutorialButton tutorialId="student.register" label="إنشاء حساب طالب جديد" />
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
              <input type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 8 : undefined} value={password} onChange={(event) => setPassword(event.target.value)} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
            </label>
            <div className="flex items-center gap-2">
              <button disabled={busy} className="w-full flex-1 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">
                {busy ? "جارٍ التنفيذ..." : register ? "إنشاء حساب جديد" : "دخول بالبريد الإلكتروني"}
              </button>
              {!register && <IconTutorialButton tutorialId="student.email-login" label="تسجيل الدخول بالبريد الإلكتروني" className="grid size-11 shrink-0 place-items-center rounded-full border border-border text-muted-foreground hover:bg-muted hover:text-primary" />}
            </div>
          </form>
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

          <form ref={messageFormRef} onSubmit={submitComplaint} className="grid gap-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <h2 className="text-xl font-bold text-foreground">إرسال شكوى أو اقتراح</h2>
            <label className="space-y-2 text-sm text-foreground">نوع الرسالة
              <select value={kind} onChange={(event) => setKind(event.target.value as "complaint" | "suggestion")} className="h-11 w-full rounded-lg border border-input bg-background px-3">
                <option value="complaint">شكوى</option><option value="suggestion">اقتراح</option>
              </select>
            </label>
            <label className="space-y-2 text-sm text-foreground">عنوان الرسالة
              <input ref={subjectInputRef} value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
            </label>
            <label className="space-y-2 text-sm text-foreground">التفاصيل
              <textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={5000} rows={5} required className="w-full rounded-lg border border-input bg-background p-3" />
            </label>
            <label className="space-y-2 text-sm text-foreground">صور مرفقة (حتى 4 صور، 5MB للصورة)
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} className="block w-full text-sm" />
            </label>
            <div className="flex items-center gap-2">
              <button disabled={busy} className="flex-1 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">{busy ? "جارٍ الإرسال..." : "إرسال إلى الإدارة"}</button>
              <IconTutorialButton tutorialId="student.submit-message" label="إرسال شكوى أو مقترح" className="grid size-11 shrink-0 place-items-center rounded-full border border-border text-muted-foreground hover:bg-muted hover:text-primary" />
            </div>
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

      {message && userId && <p role="status" className="mt-5 rounded-xl border border-border bg-muted p-4 text-sm text-foreground">{message}</p>}
    </section>
  );
}
