import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Session, UserIdentity } from "@supabase/supabase-js";
import { createLovableAuth } from "@lovable.dev/cloud-auth-js";
import { supabase } from "@/integrations/supabase/client";
import { IconTutorialButton } from "@/components/site/IconTutorialButton";
import { departments, years } from "@/lib/site-data";
import {
  authRedirectErrorMessage,
  emailAuthErrorMessage,
  getAuthProviderSettings,
  NO_AUTH_PROVIDERS,
  LOVABLE_PROVIDER,
  lovableBrokerAvailable,
  oauthAuthErrorMessage,
  readAuthRedirectError,
  readHashSessionTokens,
  type AuthProviderSettings,
  type OAuthProvider,
} from "@/lib/student-auth";
import { verifyStudentSignIn, type StudentSignInCheck } from "@/lib/student-auth.functions";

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

type AuthUser = { id: string; email?: string | undefined; user_metadata?: Record<string, unknown> };

const PROVIDER_LABEL: Record<OAuthProvider, string> = { google: "Google", azure: "Microsoft" };

function rejectionMessage(reason: Exclude<StudentSignInCheck, { ok: true }>["reason"]) {
  switch (reason) {
    case "duplicate":
      return "هذا البريد مسجل بالفعل بحساب طالب سابق، فلم يُنشأ حساب جديد. سجّل الدخول بالطريقة التي استخدمتها أول مرة، ثم اربط Google أو Microsoft من صفحة حسابك.";
    case "unverified":
      return "لم يتم التحقق من بريدك الإلكتروني بعد. أكّد البريد من الرسالة التي وصلتك، أو سجّل الدخول بالبريد ثم اربط Google أو Microsoft من صفحة حسابك.";
    case "admin":
      return "هذا الحساب مخصص لإدارة الموقع ولا يمكن استخدامه في بوابة الطالب.";
    case "no_email":
      return "حساب مزود الخدمة لا يحتوي على بريد إلكتروني، لذلك لا يمكن ربطه بملف طالب.";
  }
}

function identityEmail(identity: UserIdentity) {
  const value = identity.identity_data?.["email"];
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function metadataString(user: AuthUser, key: string) {
  const value = user.user_metadata?.[key];
  return typeof value === "string" ? value.trim() : "";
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
  // Google must be enabled in Supabase. Keep Microsoft's existing managed fallback
  // available in the published Lovable app when Azure is not configured in Supabase.
  const [providers, setProviders] = useState<AuthProviderSettings | null>(null);
  const [providerSettingsError, setProviderSettingsError] = useState(false);
  const [identities, setIdentities] = useState<UserIdentity[]>([]);
  const verifiedUserRef = useRef<string | null>(null);
  const pendingUserRef = useRef<string | null>(null);
  const [brokerAvailable] = useState(() => lovableBrokerAvailable());
  const providerMode = (provider: OAuthProvider, settings = providers) =>
    settings === null ? "none" : settings[provider] ? "supabase" : provider === "azure" && brokerAvailable ? "lovable" : "none";
  const providerAvailable = (provider: OAuthProvider) => providerMode(provider) !== "none";
  const signupAllowed = !providers?.signupDisabled;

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
   * account — email or OAuth. Google/Microsoft logins that use an email already
   * registered are linked by Supabase to the same auth user, so they land on
   * the same profile with the same department/year data.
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

  /**
   * Lists the sign-in methods attached to this student account. A Google or
   * Microsoft identity whose email differs from the account email is detached,
   * so every method stays tied to the student's own registered email.
   */
  async function loadIdentities(accountEmail: string) {
    const { data, error } = await supabase.auth.getUserIdentities();
    if (error) throw error;
    let list = data.identities;
    const expected = accountEmail.trim().toLowerCase();
    const mismatched = list.filter(
      (identity) => identity.provider !== "email" && identityEmail(identity) && identityEmail(identity) !== expected,
    );
    for (const identity of mismatched) {
      if (list.length < 2) break;
      const { error: unlinkError } = await supabase.auth.unlinkIdentity(identity);
      if (unlinkError) throw unlinkError;
      list = list.filter((item) => item.identity_id !== identity.identity_id);
      setMessage(
        `تم إلغاء ربط حساب ${identity.provider === "azure" ? "Microsoft" : "Google"} لأن بريده لا يطابق بريد حسابك في الكلية. اربط الحساب الذي يحمل البريد نفسه.`,
      );
    }
    setIdentities(list);
  }

  function clearStudentState() {
    verifiedUserRef.current = null;
    setIdentities([]);
    setUserId(null);
    setUserEmail("");
    setProviderName("");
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
      try {
        await loadIdentities(user.email ?? "");
      } catch (identitiesError) {
        console.error("Loading linked sign-in methods failed", identitiesError);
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
    let live = true;

    // Restore a session returned by a redirect-based identity provider, if present.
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
          setProviderSettingsError(false);
        }
      })
      .catch((error) => {
        console.error("Could not read enabled sign-in providers", error);
        if (live) {
          setProviders(NO_AUTH_PROVIDERS);
          setProviderSettingsError(true);
        }
      });

    // onAuthStateChange emits INITIAL_SESSION right away (including a session
    // returned from Google/Microsoft or an email confirmation link), so it is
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
    try {
      const normalizedEmail = email.trim();
      if (register) {
        if (normalizedEmail.toLowerCase() === "admin@edusp-portal.app") {
          setMessage("هذا البريد مخصص لإدارة الموقع ولا يمكن استخدامه لحساب طالب.");
          return;
        }
        if (!signupAllowed) {
          setMessage("إنشاء الحسابات الجديدة متوقف حاليًا. تواصل مع شؤون الطلاب.");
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
      setMessage(emailAuthErrorMessage(error, register));
    } finally {
      setBusy(false);
    }
  }

  async function signInWithProvider(provider: OAuthProvider) {
    setBusy(true);
    setMessage("");
    try {
      // Preserve the existing Microsoft managed sign-in path when Azure is not
      // configured in Supabase. Google never uses this fallback.
      if (provider === "azure" && providerMode(provider) === "lovable") {
        await signInWithLovableBroker(provider);
        return;
      }

      const settings = await getAuthProviderSettings({ refresh: true });
      setProviders(settings);
      setProviderSettingsError(false);
      if (!settings[provider]) {
        if (provider === "azure" && brokerAvailable) {
          await signInWithLovableBroker(provider);
          return;
        }
        setMessage(
          provider === "google"
            ? "تسجيل الدخول باستخدام Google غير مفعّل في Supabase Auth بعد. يجب تفعيل Google وإضافة بيانات OAuth الخاصة به من لوحة الإدارة."
            : "تسجيل الدخول باستخدام Microsoft غير مفعّل في Supabase Auth بعد. استخدم البريد الإلكتروني وكلمة المرور أو تواصل مع الإدارة.",
        );
        setBusy(false);
        return;
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          // This is the app return URL; it must be allowed in Supabase URL Configuration.
          redirectTo: `${window.location.origin}/student`,
          scopes: provider === "azure" ? "email openid profile" : "openid email profile",
          ...(provider === "google" ? { queryParams: { prompt: "select_account" } } : {}),
        },
      });
      if (error) throw error;
      // Supabase now redirects the browser to the selected identity provider.
    } catch (error) {
      console.error(`Student ${provider} OAuth failed`, error);
      setMessage(oauthAuthErrorMessage(error, provider));
      setBusy(false);
    }
  }

  /** The existing managed fallback is intentionally limited to Microsoft. */
  async function signInWithLovableBroker(provider: "azure") {
    const result = await createLovableAuth().signInWithOAuth(LOVABLE_PROVIDER[provider], {
      redirect_uri: `${window.location.origin}/student`,
    });
    if (result.redirected) return;
    if (result.error) throw result.error;
    const { error } = await supabase.auth.setSession(result.tokens);
    if (error) throw error;
    setBusy(false);
  }

  /** Attach Google/Microsoft to the signed-in student's existing account. */
  async function linkProvider(provider: OAuthProvider) {
    setBusy(true);
    setMessage("");
    const label = PROVIDER_LABEL[provider];
    try {
      const settings = await getAuthProviderSettings({ refresh: true });
      setProviders(settings);
      if (!settings[provider]) {
        setMessage(`ربط ${label} غير متاح حتى يتم تفعيل هذا المزود في Supabase Auth.`);
        setBusy(false);
        return;
      }
      const { error } = await supabase.auth.linkIdentity({
        provider,
        options: {
          redirectTo: `${window.location.origin}/student`,
          scopes: provider === "azure" ? "email openid profile" : "openid email profile",
        },
      });
      if (error) throw error;
    } catch (error) {
      console.error(`Linking ${provider} failed`, error);
      const text = error instanceof Error ? error.message.toLowerCase() : "";
      setMessage(
        text.includes("manual linking")
          ? `ربط ${label} يدويًا غير مفعّل في إعدادات المصادقة بعد. تواصل مع إدارة الموقع.`
          : text.includes("already") || text.includes("exists")
            ? `حساب ${label} هذا مرتبط بحساب طالب آخر.`
            : `تعذر ربط ${label}. حاول مرة أخرى.`,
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
      <p className="text-sm font-semibold text-gold">بوابة الطالب</p>
      <h1 className="mt-2 text-3xl font-bold text-foreground">حساب الطالب والشكاوى والاقتراحات</h1>

      {!userId ? (
        <div className="mt-8 max-w-xl space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
          <h2 className="text-lg font-bold text-foreground">تسجيل الدخول الآمن إلى حساب الطالب</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            اختر طريقة الدخول. استخدم البريد الإلكتروني نفسه المسجل في ملفك لدى الكلية، وعند الدخول باستخدام Google أو Microsoft بنفس البريد يُربط الحساب بملفك الموجود وبياناتك المسجلة دون إنشاء حساب جديد.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["google", "azure"] as const).map((provider) => {
              const available = providerAvailable(provider);
              return (
                <div key={provider} className="flex min-w-0 items-stretch gap-2">
                  <button
                    type="button"
                    disabled={busy || !available}
                    onClick={() => signInWithProvider(provider)}
                    className="flex min-h-12 min-w-0 flex-1 flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border border-border bg-background px-3 py-3 font-semibold text-foreground transition hover:bg-muted disabled:opacity-50"
                  >
                    {provider === "google" ? <GoogleMark /> : <MicrosoftMark />}
                    <span>تسجيل الدخول باستخدام {PROVIDER_LABEL[provider]}</span>
                    {providers === null && <span className="w-full text-center text-xs font-normal text-muted-foreground">جارٍ التحقق من إعدادات تسجيل الدخول...</span>}
                    {providers !== null && !available && (
                      <span className="w-full text-center text-xs font-normal text-muted-foreground">
                        {providerSettingsError ? "تعذر التحقق من إعدادات Supabase" : `يتطلب تفعيل ${PROVIDER_LABEL[provider]} في Supabase Auth`}
                      </span>
                    )}
                  </button>
                  <IconTutorialButton tutorialId={provider === "google" ? "student.google-login" : "student.microsoft-login"} label={`تسجيل الدخول باستخدام ${PROVIDER_LABEL[provider]}`} className="grid size-10 shrink-0 place-items-center self-center rounded-full border border-border text-muted-foreground hover:bg-muted hover:text-primary" />
                </div>
              );
            })}
          </div>
          {message && <p role="status" className="rounded-xl border border-border bg-muted p-4 text-sm text-foreground">{message}</p>}

          <div className="flex items-center gap-3 py-1 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            أو باستخدام البريد الإلكتروني
            <span className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={authenticate} className="space-y-4">
            <div className="flex gap-2">
              <button type="button" onClick={() => setRegister(false)} className={`rounded-lg px-4 py-2 text-sm ${!register ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>تسجيل الدخول</button>
              {signupAllowed && <button type="button" onClick={() => setRegister(true)} className={`rounded-lg px-4 py-2 text-sm ${register ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>إنشاء حساب جديد</button>}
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
              <button disabled={busy} className="w-full rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">
                {busy ? "جارٍ التنفيذ..." : register ? "إنشاء حساب جديد" : "دخول بالبريد الإلكتروني"}
              </button>
              {!register && <IconTutorialButton tutorialId="student.email-login" label="تسجيل الدخول بالبريد الإلكتروني" className="grid size-11 shrink-0 place-items-center rounded-full border border-border text-muted-foreground hover:bg-muted hover:text-primary" />}
            </div>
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

          <div className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-soft">
            <div>
              <h2 className="text-xl font-bold text-foreground">طرق تسجيل الدخول المرتبطة بحسابك</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                كل الطرق تفتح الحساب نفسه وبياناتك نفسها. للربط ستُطلب منك الموافقة لدى Google أو Microsoft، ويجب أن يحمل الحساب البريد {userEmail}.
              </p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-3">
              <li className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background p-3 text-sm">
                <span className="font-semibold text-foreground">البريد وكلمة المرور</span>
                <span className="text-xs text-muted-foreground">{identities.some((item) => item.provider === "email") ? "مرتبط" : "غير مستخدم"}</span>
              </li>
              {(["google", "azure"] as const).map((provider) => {
                const linked = identities.some((item) => item.provider === provider);
                return (
                  <li key={provider} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background p-3 text-sm">
                    <span className="flex items-center gap-2 font-semibold text-foreground">
                      {provider === "google" ? <GoogleMark /> : <MicrosoftMark />}
                      {PROVIDER_LABEL[provider]}
                    </span>
                    {linked ? (
                      <span className="text-xs text-success">مرتبط</span>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || providerMode(provider) !== "supabase"}
                        onClick={() => linkProvider(provider)}
                        className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground hover:bg-muted disabled:opacity-50"
                        title={providerMode(provider) === "lovable" ? "يُربط تلقائيًا عند الدخول بنفس البريد" : undefined}
                      >
                        {providerMode(provider) === "supabase" ? "ربط بحسابي" : providerMode(provider) === "lovable" ? "يُربط عند الدخول بنفس البريد" : providerSettingsError ? "تعذر التحقق" : "غير مفعّل"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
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
