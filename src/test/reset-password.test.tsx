import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({ children, to, className }: { children: React.ReactNode; to: string; className?: string }) => <a href={to} className={className}>{children}</a>,
}));

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
  listener: null as null | ((event: string) => void),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
const serverAuth = vi.hoisted(() => ({ emailPasswordSignIn: vi.fn(), emailSignUp: vi.fn(), emailPasswordRecovery: vi.fn(), getRecaptchaSiteKey: vi.fn() }));
vi.mock("@/lib/student-email-auth.functions", () => serverAuth);
const recaptcha = vi.hoisted(() => ({ checked: true, token: "captcha-ok" }));
vi.mock("@/components/site/RecaptchaCheckbox", async () => {
  const { useEffect } = await import("react");
  return {
    NO_RECAPTCHA: "no-recaptcha",
    RecaptchaCheckbox: ({ onToken, resetKey }: { onToken: (token: string | null) => void; resetKey: number }) => {
      useEffect(() => {
        if (recaptcha.checked) onToken(recaptcha.token);
      }, [onToken, resetKey]);
      return <div data-testid="recaptcha" />;
    },
  };
});

import { Route } from "@/routes/reset-password";
import { passwordResetErrorMessage } from "@/lib/student-auth";

const Page = Route.options.component as () => React.JSX.Element;
const flush = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});
const submit = async (label: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: label }));
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/reset-password");
  auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  auth.verifyOtp.mockResolvedValue({ data: { session: { access_token: "t" } }, error: null });
  auth.updateUser.mockResolvedValue({ data: {}, error: null });
  auth.signOut.mockResolvedValue({ error: null });
  recaptcha.checked = true;
  recaptcha.token = "captcha-ok";
  // The site's server passes the request on to Supabase Auth (here: the auth mock above).
  serverAuth.emailPasswordRecovery.mockImplementation(async ({ data }: { data: { email: string; redirectTo: string } }) => {
    const { error } = await auth.resetPasswordForEmail(data.email, { redirectTo: data.redirectTo });
    return error ? { ok: false, code: error.code ?? "", message: error.message } : { ok: true };
  });
  auth.onAuthStateChange.mockImplementation((cb: (event: string) => void) => {
    auth.listener = cb;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
});

describe("«نسيت كلمة المرور؟»", () => {
  it("email → code → new password (typed twice) → «تم تغيير كلمة المرور بنجاح»", async () => {
    render(<Page />);
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني المسجل في الحساب"), { target: { value: " student@example.com " } });
    await submit("إرسال رمز التحقق");
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("student@example.com", { redirectTo: `${window.location.origin}/reset-password` });
    expect(screen.getByRole("status")).toHaveTextContent("أرسلنا إليه رمز التحقق");

    fireEvent.change(screen.getByLabelText("رمز التحقق"), { target: { value: "123 456" } });
    await submit("تأكيد الرمز");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: "student@example.com", token: "123456", type: "recovery" });

    const password = screen.getByLabelText("كلمة المرور الجديدة");
    const confirm = screen.getByLabelText("تأكيد كلمة المرور الجديدة");
    fireEvent.change(password, { target: { value: "NewPass2026" } });
    fireEvent.change(confirm, { target: { value: "NewPass2025" } });
    expect(screen.getByText("كلمة المرور غير متطابقة")).toBeInTheDocument();
    await submit("حفظ كلمة المرور الجديدة");
    expect(auth.updateUser).not.toHaveBeenCalled(); // different passwords are not saved

    // 👁 in both fields, each on its own.
    fireEvent.click(screen.getByRole("button", { name: "إظهار كلمة المرور الجديدة" }));
    expect(password).toHaveAttribute("type", "text");
    expect(confirm).toHaveAttribute("type", "password");

    fireEvent.change(confirm, { target: { value: "NewPass2026" } });
    expect(screen.queryByText("كلمة المرور غير متطابقة")).not.toBeInTheDocument();
    await submit("حفظ كلمة المرور الجديدة");
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "NewPass2026" });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" }); // then sign in with the new password
    expect(screen.getByRole("status")).toHaveTextContent("تم تغيير كلمة المرور بنجاح");
    expect(screen.getAllByRole("link", { name: "العودة إلى تسجيل الدخول" }).at(-1)).toHaveAttribute("href", "/student");
  });

  it("says when the code is wrong or expired, and lets the student ask for a new one", async () => {
    auth.verifyOtp.mockResolvedValueOnce({ data: { session: null }, error: Object.assign(new Error("Token has expired or is invalid"), { code: "otp_expired" }) });
    render(<Page />);
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني المسجل في الحساب"), { target: { value: "student@example.com" } });
    await submit("إرسال رمز التحقق");
    fireEvent.change(screen.getByLabelText("رمز التحقق"), { target: { value: "000000" } });
    await submit("تأكيد الرمز");
    expect(screen.getByRole("alert")).toHaveTextContent("رمز التحقق غير صحيح أو انتهت صلاحيته");
    expect(screen.getByLabelText("رمز التحقق")).toBeInTheDocument(); // still on the code step
    expect(screen.getByRole("button", { name: /إعادة إرسال الرمز بعد/ })).toBeDisabled(); // short wait before resending
  });

  it("opening the link from the email goes straight to the new password", async () => {
    window.history.replaceState({}, "", "/reset-password#access_token=x&type=recovery");
    render(<Page />);
    await flush();
    expect(screen.getByLabelText("كلمة المرور الجديدة")).toBeInTheDocument();
  });

  it("sends the code with the «أنا لست روبوتًا» token, and nothing without it", async () => {
    recaptcha.checked = false;
    const first = render(<Page />);
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني المسجل في الحساب"), { target: { value: "student@example.com" } });
    await submit("إرسال رمز التحقق");
    expect(serverAuth.emailPasswordRecovery).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("اضغط «أنا لست روبوتًا» أولًا");
    first.unmount();

    recaptcha.checked = true;
    render(<Page />);
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني المسجل في الحساب"), { target: { value: "student@example.com" } });
    await submit("إرسال رمز التحقق");
    expect(serverAuth.emailPasswordRecovery).toHaveBeenCalledWith({ data: { email: "student@example.com", redirectTo: `${window.location.origin}/reset-password`, captchaToken: "captcha-ok" } });
    expect(screen.getByLabelText("رمز التحقق")).toBeInTheDocument();
  });

  it("without reCAPTCHA keys, asks Supabase Auth directly for the code", async () => {
    recaptcha.token = "no-recaptcha";
    render(<Page />);
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني المسجل في الحساب"), { target: { value: "student@example.com" } });
    await submit("إرسال رمز التحقق");
    expect(serverAuth.emailPasswordRecovery).not.toHaveBeenCalled();
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("student@example.com", { redirectTo: `${window.location.origin}/reset-password` });
    expect(screen.getByLabelText("رمز التحقق")).toBeInTheDocument();
  });

  it("does not reset the administrator's account from here", async () => {
    render(<Page />);
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني المسجل في الحساب"), { target: { value: "admin@edusp-portal.app" } });
    await submit("إرسال رمز التحقق");
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("explains the errors of the accounts system clearly", () => {
    expect(passwordResetErrorMessage(Object.assign(new Error("captcha protection"), { code: "captcha_failed" }))).toContain("أنا لست روبوتًا");
    expect(passwordResetErrorMessage(Object.assign(new Error("rate"), { code: "over_email_send_rate_limit" }))).toContain("انتظر قليلًا");
    expect(passwordResetErrorMessage(Object.assign(new Error("same"), { code: "same_password" }))).toContain("مختلفة عن كلمة المرور القديمة");
    expect(passwordResetErrorMessage(Object.assign(new Error("Email address is invalid"), { code: "email_address_invalid" }))).toBe("صيغة البريد الإلكتروني غير صحيحة.");
  });
});

describe("weak password message", () => {
  it("names exactly what Supabase asks for", async () => {
    const { weakPasswordMessage } = await import("@/lib/student-auth");
    const text = weakPasswordMessage("Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789, !@#$%^&*()_+-=[]{};':\"|<>?,./`~.");
    expect(text).toContain("حرف إنجليزي كبير (A-Z)");
    expect(text).toContain("رمز مثل");
    expect(weakPasswordMessage("Password should be at least 10 characters.")).toContain("10 أحرف على الأقل");
    expect(weakPasswordMessage("Password is known to be weak and easy to guess, please choose a different one.")).toContain("سهلة التخمين");
  });
});
