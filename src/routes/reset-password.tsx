import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, KeyRound, Mail, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PasswordInput } from "@/components/site/PasswordInput";
import { useSingleAction, withTimeout } from "@/hooks/use-single-action";
import { passwordResetErrorMessage } from "@/lib/student-auth";
import { sendPasswordRecovery } from "@/lib/email-auth-client";
import { RecaptchaCheckbox } from "@/components/site/RecaptchaCheckbox";

export const Route = createFileRoute("/reset-password")({
  // Account pages are not listed in the sitemap.
  staticData: { sitemap: "exclude-subtree" },
  head: () => ({ meta: [{ title: "استعادة كلمة المرور | كلية التربية النوعية" }, { name: "robots", content: "noindex" }] }),
  component: ResetPasswordPage,
});

type Step = "email" | "code" | "new" | "done";

const ADMIN_EMAIL = "admin@edusp-portal.app";
const RESEND_SECONDS = 60;
const fieldClass = "h-11 w-full rounded-lg border border-input bg-background px-3";

/**
 * «نسيت كلمة المرور؟»: the real password recovery of the student accounts (Supabase Auth).
 * 1) the registered email → a verification code is emailed; 2) the code is checked; 3) a new
 * password (typed twice) is saved. Opening the link in the same email also leads to step 3.
 */
function ResetPasswordPage() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const { busy, begin, setBusy } = useSingleAction();
  const confirmRef = useRef<HTMLInputElement>(null);
  // Google reCAPTCHA «أنا لست روبوتًا» before the code is sent (each token is used once).
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const mismatch = confirm.length > 0 && confirm !== password;

  // Opening the recovery link from the email signs the student in for recovery: go to the new password.
  useEffect(() => {
    const fromLink = () => {
      if (window.location.hash.includes("type=recovery")) setStep((current) => (current === "done" ? current : "new"));
    };
    fromLink();
    window.addEventListener("hashchange", fromLink);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setStep((current) => (current === "done" ? current : "new"));
    });
    return () => {
      window.removeEventListener("hashchange", fromLink);
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    if (!address) return setMessage({ tone: "error", text: "اكتب البريد الإلكتروني المسجل في حسابك." });
    if (address.toLowerCase() === ADMIN_EMAIL) return setMessage({ tone: "error", text: "هذا البريد مخصص لإدارة الموقع ولا تُستعاد كلمة مروره من هنا." });
    if (!captchaToken) return setMessage({ tone: "error", text: "اضغط «أنا لست روبوتًا» أولًا، ثم «إرسال رمز التحقق»." });
    if (!begin()) return;
    setMessage(null);
    const token = captchaToken;
    try {
      await withTimeout(sendPasswordRecovery(address, `${window.location.origin}/reset-password`, token), 30000);
      setStep("code");
      setCooldown(RESEND_SECONDS);
      setMessage({ tone: "info", text: "إذا كان هذا البريد مسجلًا لدينا، فقد أرسلنا إليه رمز التحقق. افتح بريدك (وراجع الرسائل غير المرغوب فيها) واكتب الرمز هنا." });
    } catch (error) {
      console.error("Password reset email failed", error);
      setMessage({ tone: "error", text: passwordResetErrorMessage(error) });
    } finally {
      setBusy(false);
      setCaptchaToken(null);
      setCaptchaReset((value) => value + 1);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = code.replace(/\s/g, "");
    if (!/^\d{6,10}$/.test(token)) return setMessage({ tone: "error", text: "اكتب رمز التحقق المكوّن من الأرقام كما وصلك في البريد." });
    if (!begin()) return;
    setMessage(null);
    try {
      const { data, error } = await withTimeout(supabase.auth.verifyOtp({ email: email.trim(), token, type: "recovery" }), 30000);
      if (error) throw error;
      if (!data.session) throw new Error("no session");
      setStep("new");
    } catch (error) {
      console.error("Password reset code check failed", error);
      setMessage({ tone: "error", text: passwordResetErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setConfirmTouched(true);
    if (password.length < 8) return setMessage({ tone: "error", text: "كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل." });
    if (!confirm || confirm !== password) {
      confirmRef.current?.focus();
      return setMessage(null);
    }
    if (!begin()) return;
    setMessage(null);
    try {
      const { error } = await withTimeout(supabase.auth.updateUser({ password }), 30000);
      if (error) throw error;
      // Sign out of the recovery session: the student now signs in with the new password.
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      setPassword("");
      setConfirm("");
      setStep("done");
    } catch (error) {
      console.error("Password update failed", error);
      setMessage({ tone: "error", text: passwordResetErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  const steps: Array<{ id: Step; label: string }> = [
    { id: "email", label: "البريد الإلكتروني" },
    { id: "code", label: "رمز التحقق" },
    { id: "new", label: "كلمة المرور الجديدة" },
  ];
  const stepIndex = step === "done" ? 3 : steps.findIndex((item) => item.id === step);

  return (
    <section dir="rtl" className="mx-auto min-h-[70vh] max-w-xl px-4 py-12">
      <Link to="/student" className="mb-6 inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted">
        <ArrowRight className="size-4" aria-hidden="true" /> العودة إلى تسجيل الدخول
      </Link>
      <div className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-soft">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary"><KeyRound className="size-6" aria-hidden="true" /></span>
          <div>
            <h1 className="text-2xl font-bold text-foreground">استعادة كلمة المرور</h1>
            <p className="text-sm text-muted-foreground">لحساب الطالب المسجل بالبريد الإلكتروني</p>
          </div>
        </div>

        {step !== "done" && (
          <ol className="grid grid-cols-3 gap-2 text-center text-xs font-semibold" aria-label="خطوات الاستعادة">
            {steps.map((item, index) => (
              <li key={item.id} aria-current={index === stepIndex ? "step" : undefined} className={index === stepIndex ? "rounded-lg bg-primary px-2 py-2 text-primary-foreground" : index < stepIndex ? "rounded-lg bg-success/15 px-2 py-2 text-success" : "rounded-lg bg-muted px-2 py-2 text-muted-foreground"}>
                {index + 1}. {item.label}
              </li>
            ))}
          </ol>
        )}

        {step === "email" && (
          <form onSubmit={(event) => void sendCode(event)} className="space-y-4" aria-label="إرسال رمز التحقق">
            <label className="block space-y-2 text-sm text-foreground">
              البريد الإلكتروني المسجل في الحساب
              <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required className={fieldClass} />
            </label>
            <RecaptchaCheckbox onToken={setCaptchaToken} resetKey={captchaReset} />
            <button disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">
              <Mail className="size-4" aria-hidden="true" /> {busy ? "جارٍ الإرسال..." : "إرسال رمز التحقق"}
            </button>
          </form>
        )}

        {step === "code" && (
          <form onSubmit={(event) => void verifyCode(event)} className="space-y-4" aria-label="التحقق من الرمز">
            <p className="text-sm text-muted-foreground">أُرسل الرمز إلى: <span dir="ltr" className="font-semibold text-foreground">{email.trim()}</span></p>
            <label className="block space-y-2 text-sm text-foreground">
              رمز التحقق
              <input inputMode="numeric" autoComplete="one-time-code" dir="ltr" value={code} onChange={(event) => setCode(event.target.value.replace(/[^\d\s]/g, ""))} maxLength={12} required className={`${fieldClass} text-center text-lg tracking-[0.4em]`} />
            </label>
            <button disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">
              <ShieldCheck className="size-4" aria-hidden="true" /> {busy ? "جارٍ التحقق..." : "تأكيد الرمز"}
            </button>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <button type="button" disabled={busy || cooldown > 0} onClick={() => { setStep("email"); setCode(""); setMessage({ tone: "info", text: "اضغط «أنا لست روبوتًا» ثم «إرسال رمز التحقق» لإرسال رمز جديد." }); }} className="font-semibold text-primary hover:underline disabled:text-muted-foreground disabled:no-underline">
                {cooldown > 0 ? `إعادة إرسال الرمز بعد ${cooldown} ثانية` : "إعادة إرسال الرمز"}
              </button>
              <button type="button" onClick={() => { setStep("email"); setCode(""); setMessage(null); }} className="font-semibold text-muted-foreground hover:underline">تغيير البريد الإلكتروني</button>
            </div>
          </form>
        )}

        {step === "new" && (
          <form onSubmit={(event) => void savePassword(event)} className="space-y-4" aria-label="تعيين كلمة مرور جديدة">
            <PasswordInput label="كلمة المرور الجديدة" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required className={fieldClass} />
            <div className="space-y-1">
              <PasswordInput
                label="تأكيد كلمة المرور الجديدة"
                inputRef={confirmRef}
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                onBlur={() => confirm && setConfirmTouched(true)}
                required
                aria-invalid={mismatch || (confirmTouched && !confirm)}
                aria-describedby="new-password-error"
                className={`${fieldClass} aria-[invalid=true]:border-destructive`}
              />
              <p id="new-password-error" role="alert" className="min-h-5 text-sm font-semibold text-destructive">
                {mismatch ? "كلمة المرور غير متطابقة" : confirmTouched && !confirm ? "أعد كتابة كلمة المرور الجديدة للتأكيد." : ""}
              </p>
            </div>
            <button disabled={busy} className="w-full rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50">
              {busy ? "جارٍ الحفظ..." : "حفظ كلمة المرور الجديدة"}
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden="true" />
            <p role="status" className="text-lg font-bold text-success">تم تغيير كلمة المرور بنجاح</p>
            <p className="text-sm text-muted-foreground">سجّل الدخول الآن ببريدك الإلكتروني وكلمة المرور الجديدة.</p>
            <Link to="/student" className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground">العودة إلى تسجيل الدخول</Link>
          </div>
        )}

        {message && (
          <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "rounded-lg bg-destructive/10 p-3 text-sm font-semibold text-destructive" : "rounded-lg bg-muted p-3 text-sm text-foreground"}>
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}
