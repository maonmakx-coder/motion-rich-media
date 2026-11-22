import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { authRedirectErrorMessage, readAuthRedirectError, readHashSessionTokens } from "@/lib/student-auth";

type Listener = (event: string, session: unknown) => void;

const state = vi.hoisted(() => ({
  listener: null as null | ((event: string, session: unknown) => void),
  profile: null as null | Record<string, unknown>,
}));

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  signInWithPassword: vi.fn(),
  signInWithOAuth: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  setSession: vi.fn(),
}));

const profileUpdate = vi.hoisted(() => vi.fn());
const verifyStudentSignIn = vi.hoisted(() => vi.fn());

vi.mock("@/lib/student-auth.functions", () => ({ verifyStudentSignIn }));
const serverAuth = vi.hoisted(() => ({ emailPasswordSignIn: vi.fn(), emailSignUp: vi.fn(), emailPasswordRecovery: vi.fn(), getRecaptchaSiteKey: vi.fn() }));
vi.mock("@/lib/student-email-auth.functions", () => serverAuth);
// «أنا لست روبوتًا»: checked automatically unless a test says otherwise.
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
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({ children, to, className }: { children: React.ReactNode; to: string; className?: string }) => <a href={to} className={className}>{children}</a>,
}));

vi.mock("@/integrations/supabase/client", () => {
  const from = (table: string) => {
    if (table === "complaints") {
      return { select: () => ({ order: async () => ({ data: [], error: null }) }) };
    }
    return {
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: state.profile, error: null }) }),
      }),
      update: (patch: unknown) => {
        profileUpdate(patch);
        return { eq: async () => ({ error: null }) };
      },
      insert: async () => ({ error: null }),
    };
  };
  return { supabase: { auth, from } };
});

import { Route } from "@/routes/student";

const StudentPage = Route.options.component as () => React.JSX.Element;
const SIGNED_IN_TEXT = "أنت مسجل الدخول. تظهر هنا رسائلك أنت فقط.";

async function renderPage() {
  render(<StudentPage />);
  // Let the initial auth event settle.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function session() {
  return {
    expires_at: 2_000_000_000,
    user: {
      id: "student-1",
      email: "student@example.com",
      app_metadata: { provider: "email" },
      user_metadata: { full_name: "طالب تجريبي" },
    },
  };
}

function fillRegistration(emailValue: string, confirm = "password123") {
  fireEvent.click(screen.getAllByRole("button", { name: "إنشاء حساب جديد" })[0]!);
  fireEvent.change(screen.getByLabelText("الاسم بالكامل"), { target: { value: "طالب جديد" } });
  fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: emailValue } });
  fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "password123" } });
  fireEvent.change(screen.getByLabelText("تأكيد كلمة المرور"), { target: { value: confirm } });
}

function fillAndSubmitRegistration(emailValue: string, confirm = "password123") {
  fillRegistration(emailValue, confirm);
  fireEvent.click(screen.getAllByRole("button", { name: "إنشاء حساب جديد" }).at(-1)!);
}

beforeEach(() => {
  state.listener = null;
  state.profile = { full_name: "طالب تجريبي", email: "student@example.com", department: null, study_year: null };
  auth.onAuthStateChange.mockImplementation((cb: Listener) => {
    state.listener = cb;
    queueMicrotask(() => cb("INITIAL_SESSION", null));
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  auth.signInWithPassword.mockImplementation(async () => {
    state.listener?.("SIGNED_IN", session());
    return { data: {}, error: null };
  });
  auth.signUp.mockResolvedValue({ data: { user: { id: "new", identities: [{}] }, session: null }, error: null });
  auth.signOut.mockResolvedValue({ error: null });
  auth.setSession.mockResolvedValue({ data: {}, error: null });
  recaptcha.checked = true;
  recaptcha.token = "captcha-ok";
  // The site's server passes the request on to Supabase Auth (here: the auth mocks above).
  serverAuth.emailPasswordSignIn.mockImplementation(async ({ data }: { data: { email: string; password: string } }) => {
    const { error } = await auth.signInWithPassword({ email: data.email, password: data.password });
    return error ? { ok: false, code: error.code ?? "", message: error.message } : { ok: true, session: { access_token: "a", refresh_token: "r" } };
  });
  serverAuth.emailSignUp.mockImplementation(async ({ data }: { data: { email: string; password: string; fullName: string; redirectTo: string } }) => {
    const { data: created, error } = await auth.signUp({ email: data.email, password: data.password, options: { emailRedirectTo: data.redirectTo, data: { full_name: data.fullName } } });
    if (error) return { ok: false, code: error.code ?? "", message: error.message };
    const identities = created.user?.identities;
    return { ok: true, session: created.session ? { access_token: "a", refresh_token: "r" } : null, existing: Array.isArray(identities) && identities.length === 0 };
  });
  verifyStudentSignIn.mockResolvedValue({ ok: true });
});

function mockProviders(external: Record<string, boolean>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => ({ external: { email: true, ...external }, disable_signup: false }) })),
  );
}

beforeEach(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://project.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "public-key");
  auth.signInWithOAuth.mockResolvedValue({ data: {}, error: null });
  mockProviders({ google: true, azure: true });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/");
});

describe("student auth helpers", () => {
  it("reads errors from the query string or the hash", () => {
    expect(readAuthRedirectError({ search: "?error=access_denied", hash: "" })).toBe("access_denied");
    expect(readAuthRedirectError({ search: "", hash: "#error_description=Email+link+is+invalid+or+has+expired" })).toBe(
      "Email link is invalid or has expired",
    );
    expect(readAuthRedirectError({ search: "", hash: "#access_token=abc" })).toBeNull();
  });

  it("explains an expired confirmation link without technical details", () => {
    expect(authRedirectErrorMessage("Email link is invalid or has expired")).toMatch(/انتهت صلاحية رابط التأكيد/);
  });

  it("reads session tokens from a confirmation link", () => {
    expect(readHashSessionTokens("#access_token=a&refresh_token=r")).toEqual({ access_token: "a", refresh_token: "r" });
    expect(readHashSessionTokens("#access_token=a")).toBeNull();
  });
});

describe("student login page", () => {
  it("offers Google, Microsoft and email login plus account creation", async () => {
    await renderPage();
    expect(screen.getByRole("button", { name: "تسجيل الدخول باستخدام Google" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "تسجيل الدخول باستخدام Microsoft" })).toBeEnabled();
    expect(screen.getByText("دخول بالبريد الإلكتروني")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "إنشاء حساب جديد" })).toHaveLength(1);
    expect(screen.getByLabelText("البريد الإلكتروني")).toBeInTheDocument();
    expect(screen.getByLabelText("كلمة المرور")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "لغة الإشارة: شرح تسجيل الدخول بالبريد الإلكتروني" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "لغة الإشارة: شرح إنشاء حساب طالب جديد" })).toBeInTheDocument();
  });

  it("logs in with email and password and opens the student area", async () => {
    await renderPage();
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: " student@example.com " } });
    // Older accounts may have shorter passwords; login must not block them.
    fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "abc123" } });
    fireEvent.click(screen.getByText("دخول بالبريد الإلكتروني"));
    await screen.findByText(SIGNED_IN_TEXT);
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "student@example.com", password: "abc123" });
    expect(screen.getByText("student@example.com · البريد الإلكتروني")).toBeInTheDocument();
  });

  it("shows a clear message for a wrong password", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: Object.assign(new Error("Invalid login credentials"), { code: "invalid_credentials" }) });
    await renderPage();
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: "student@example.com" } });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "wrong" } });
    fireEvent.click(screen.getByText("دخول بالبريد الإلكتروني"));
    await screen.findByText("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
  });

  it("keeps the student area open when the token is refreshed", async () => {
    await renderPage();
    await act(async () => state.listener?.("SIGNED_IN", session()));
    await screen.findByText(SIGNED_IN_TEXT);
    state.listener?.("TOKEN_REFRESHED", session());
    expect(screen.getByText(SIGNED_IN_TEXT)).toBeInTheDocument();
  });

  it("opens the student's existing profile data", async () => {
    state.profile = {
      full_name: "طالب مسجل",
      email: "student@example.com",
      department: "educational-technology",
      study_year: "2",
    };
    await renderPage();
    await act(async () => state.listener?.("SIGNED_IN", session()));
    await screen.findByText(SIGNED_IN_TEXT);
    expect(screen.getByDisplayValue("طالب مسجل")).toBeInTheDocument();
    expect(profileUpdate).not.toHaveBeenCalled();
  });

  it("signs out securely", async () => {
    await renderPage();
    await act(async () => state.listener?.("SIGNED_IN", session()));
    await screen.findByText(SIGNED_IN_TEXT);
    fireEvent.click(screen.getByText("تسجيل الخروج من جميع الأجهزة"));
    await screen.findByText("تم تسجيل الخروج من جميع الأجهزة.");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "global" });
    expect(screen.getByText("دخول بالبريد الإلكتروني")).toBeInTheDocument();
  });

  it("refuses accounts whose email is not verified", async () => {
    verifyStudentSignIn.mockResolvedValue({ ok: false, reason: "unverified" });
    await renderPage();
    await act(async () => state.listener?.("SIGNED_IN", session()));
    await screen.findByText(/لم يتم التحقق من بريدك الإلكتروني/);
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(screen.queryByText(SIGNED_IN_TEXT)).not.toBeInTheDocument();
  });

  it("keeps the administrator signed in when «حساب الطالب» is opened (no passcode again)", async () => {
    await renderPage();
    const admin = { ...session(), user: { ...session().user, id: "admin-1", email: "admin@edusp-portal.app" } };
    await act(async () => state.listener?.("SIGNED_IN", admin));
    await screen.findByText(/أنت مسجّل الدخول حاليًا كمسؤول الموقع/);
    expect(auth.signOut).not.toHaveBeenCalled();
    expect(verifyStudentSignIn).not.toHaveBeenCalled();
    expect(screen.queryByText(SIGNED_IN_TEXT)).not.toBeInTheDocument();
  });

  it("does not sign out when the server says the account is the administrator's", async () => {
    verifyStudentSignIn.mockResolvedValue({ ok: false, reason: "admin" });
    await renderPage();
    await act(async () => state.listener?.("SIGNED_IN", session()));
    await screen.findByText(/أنت مسجّل الدخول حاليًا كمسؤول الموقع/);
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it("creates a new account with a confirmation link back to /student", async () => {
    await renderPage();
    fillAndSubmitRegistration("new@example.com");
    await screen.findByText(/تم إنشاء الحساب. راجع بريدك الإلكتروني/);
    expect(auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "new@example.com",
        options: expect.objectContaining({
          emailRedirectTo: `${window.location.origin}/student`,
          data: { full_name: "طالب جديد" },
        }),
      }),
    );
  });

  it("asks to confirm the password: right under «كلمة المرور», before the create button", async () => {
    await renderPage();
    expect(screen.queryByLabelText("تأكيد كلمة المرور")).not.toBeInTheDocument(); // sign-in form: no confirmation
    fireEvent.click(screen.getAllByRole("button", { name: "إنشاء حساب جديد" })[0]!);
    const password = screen.getByLabelText("كلمة المرور");
    const confirm = screen.getByLabelText("تأكيد كلمة المرور");
    expect(confirm).toHaveAttribute("type", "password");
    expect(confirm).toBeRequired();
    // Same look as the password field (plus the red edge when they differ).
    expect(confirm.className.split(" ").filter((name) => !name.startsWith("aria-"))).toEqual(password.className.split(" "));
    const order = [password, confirm, screen.getAllByRole("button", { name: "إنشاء حساب جديد" }).at(-1)!];
    expect(order[0]!.compareDocumentPosition(order[1]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(order[1]!.compareDocumentPosition(order[2]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("does not create the account when the two passwords differ, and says so", async () => {
    await renderPage();
    fillAndSubmitRegistration("new@example.com", "password124");
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(screen.getAllByText("كلمة المرور غير متطابقة").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("تأكيد كلمة المرور")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("تأكيد كلمة المرور")).toHaveFocus();
  });

  it("does not create the account when «تأكيد كلمة المرور» is empty", async () => {
    await renderPage();
    fillRegistration("new@example.com", "");
    fireEvent.submit(screen.getByLabelText("تأكيد كلمة المرور").closest("form")!); // even if the browser check is skipped
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(screen.getAllByText(/أعد كتابة كلمة المرور/).length).toBeGreaterThan(0);
  });

  it("shows the mismatch while typing, and clears it once they match", async () => {
    await renderPage();
    fillRegistration("new@example.com", "pass");
    expect(screen.getByText("كلمة المرور غير متطابقة")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("تأكيد كلمة المرور"), { target: { value: "password123" } });
    expect(screen.queryByText("كلمة المرور غير متطابقة")).not.toBeInTheDocument();
    expect(screen.getByLabelText("تأكيد كلمة المرور")).toHaveAttribute("aria-invalid", "false");
  });

  it("sign-in uses only the email and password: no confirmation, no «كلمة المرور غير متطابقة»", async () => {
    await renderPage();
    // A mismatch typed while creating an account…
    fillAndSubmitRegistration("new@example.com", "different");
    expect(screen.getAllByText("كلمة المرور غير متطابقة").length).toBeGreaterThan(0);
    // …is gone once the student switches to «تسجيل الدخول».
    fireEvent.click(screen.getByRole("button", { name: "تسجيل الدخول" }));
    expect(screen.queryByText("كلمة المرور غير متطابقة")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("تأكيد كلمة المرور")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: "student@example.com" } });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "right-password" } });
    await act(async () => {
      fireEvent.submit(screen.getByLabelText("كلمة المرور").closest("form")!);
    });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "student@example.com", password: "right-password" });
    expect(screen.queryByText("كلمة المرور غير متطابقة")).not.toBeInTheDocument();
    await screen.findByText(SIGNED_IN_TEXT);
  });

  it("👁 shows and hides each password on its own, without changing the check", async () => {
    await renderPage();
    fireEvent.click(screen.getAllByRole("button", { name: "إنشاء حساب جديد" })[0]!);
    const password = screen.getByLabelText("كلمة المرور");
    const confirm = screen.getByLabelText("تأكيد كلمة المرور");
    expect(password).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "إظهار كلمة المرور" }));
    expect(password).toHaveAttribute("type", "text");
    expect(confirm).toHaveAttribute("type", "password"); // independent
    fireEvent.click(screen.getByRole("button", { name: "إظهار تأكيد كلمة المرور" }));
    expect(confirm).toHaveAttribute("type", "text");
    fireEvent.click(screen.getByRole("button", { name: "إخفاء كلمة المرور" }));
    expect(password).toHaveAttribute("type", "password");
    expect(confirm).toHaveAttribute("type", "text");
    // The eye buttons do not submit the form, and the match check still works.
    expect(auth.signUp).not.toHaveBeenCalled();
    fillAndSubmitRegistration("new@example.com", "mismatch");
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("offers «نسيت كلمة المرور؟» under the password field when signing in", async () => {
    await renderPage();
    const link = screen.getByRole("link", { name: "نسيت كلمة المرور؟" });
    expect(link).toHaveAttribute("href", "/reset-password");
    expect(screen.getByLabelText("كلمة المرور").compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "إنشاء حساب جديد" })[0]!);
    expect(screen.queryByRole("link", { name: "نسيت كلمة المرور؟" })).not.toBeInTheDocument();
  });

  it("sends the «أنا لست روبوتًا» token with the sign-in, through the site's server", async () => {
    await renderPage();
    expect(screen.getByTestId("recaptcha")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: "student@example.com" } });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "right-password" } });
    await act(async () => {
      fireEvent.submit(screen.getByLabelText("كلمة المرور").closest("form")!);
    });
    expect(serverAuth.emailPasswordSignIn).toHaveBeenCalledWith({ data: { email: "student@example.com", password: "right-password", captchaToken: "captcha-ok" } });
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: "a", refresh_token: "r" });
    await screen.findByText(SIGNED_IN_TEXT);
  });

  it("without reCAPTCHA keys, signs in with Supabase Auth directly", async () => {
    recaptcha.token = "no-recaptcha";
    await renderPage();
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: "student@example.com" } });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "right-password" } });
    await act(async () => {
      fireEvent.submit(screen.getByLabelText("كلمة المرور").closest("form")!);
    });
    expect(serverAuth.emailPasswordSignIn).not.toHaveBeenCalled();
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "student@example.com", password: "right-password" });
    await screen.findByText(SIGNED_IN_TEXT);
  });

  it("sends nothing until «أنا لست روبوتًا» is checked", async () => {
    recaptcha.checked = false;
    await renderPage();
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: "student@example.com" } });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "right-password" } });
    await act(async () => {
      fireEvent.submit(screen.getByLabelText("كلمة المرور").closest("form")!);
    });
    expect(serverAuth.emailPasswordSignIn).not.toHaveBeenCalled();
    expect(screen.getByText("اضغط «أنا لست روبوتًا» أولًا، ثم حاول مرة أخرى.")).toBeInTheDocument();
  });

  it("says so when Google refuses the «أنا لست روبوتًا» check", async () => {
    serverAuth.emailPasswordSignIn.mockResolvedValueOnce({ ok: false, code: "captcha_failed", message: "reCAPTCHA check failed" });
    await renderPage();
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: "student@example.com" } });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "x" } });
    await act(async () => {
      fireEvent.submit(screen.getByLabelText("كلمة المرور").closest("form")!);
    });
    expect(await screen.findByText(/لم ينجح التحقق «أنا لست روبوتًا»/)).toBeInTheDocument();
    expect(auth.setSession).not.toHaveBeenCalled();
  });

  it("creates the account through the site's server with the «أنا لست روبوتًا» token", async () => {
    await renderPage();
    fillAndSubmitRegistration("new@example.com");
    await screen.findByText(/تم إنشاء الحساب. راجع بريدك الإلكتروني/);
    expect(serverAuth.emailSignUp).toHaveBeenCalledWith({ data: { email: "new@example.com", password: "password123", fullName: "طالب جديد", redirectTo: `${window.location.origin}/student`, captchaToken: "captcha-ok" } });
  });

  it("tells the student when the email is already registered", async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: "x", identities: [] }, session: null }, error: null });
    await renderPage();
    fillAndSubmitRegistration("old@example.com");
    await screen.findByText(/هذا البريد مسجل بالفعل/);
  });

  it("restores a session returned by an email confirmation link", async () => {
    window.history.replaceState({}, "", "/student#access_token=a&refresh_token=r&token_type=bearer");
    await renderPage();
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: "a", refresh_token: "r" });
    expect(window.location.hash).toBe("");
  });

  it("starts real Google sign-in through Supabase with the account chooser", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "تسجيل الدخول باستخدام Google" }));
    await vi.waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalled());
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/student`,
        scopes: "openid email profile",
        queryParams: { prompt: "select_account" },
      },
    });
  });

  it("runs the login once on a double press", async () => {
    await renderPage();
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: "student@example.com" } });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "abc123" } });
    const form = screen.getByText("دخول بالبريد الإلكتروني").closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    await screen.findByText(SIGNED_IN_TEXT);
    expect(auth.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it("is ready again after the student leaves for Google and comes back with the back button", async () => {
    await renderPage();
    const google = screen.getByRole("button", { name: "تسجيل الدخول باستخدام Google" });
    fireEvent.click(google);
    fireEvent.click(google); // second press while leaving: ignored
    await vi.waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalledTimes(1));
    expect(google).toBeDisabled(); // waiting while the browser goes to Google
    // The browser restores this page from its back/forward cache.
    act(() => {
      window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    });
    expect(google).toBeEnabled();
    fireEvent.click(google);
    await vi.waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalledTimes(2));
  });

  it("starts real Microsoft sign-in through Supabase (azure provider)", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "تسجيل الدخول باستخدام Microsoft" }));
    await vi.waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalled());
    expect(auth.signInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({ provider: "azure", options: expect.objectContaining({ redirectTo: `${window.location.origin}/student` }) }),
    );
  });

  it("does not send students to a broken page when a provider is not enabled", async () => {
    mockProviders({ google: false, azure: false });
    await renderPage();
    const google = screen.getByRole("button", { name: /تسجيل الدخول باستخدام Google/ });
    expect(google).toBeDisabled();
    expect(screen.getAllByText("غير متاح حاليًا")).toHaveLength(2);
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
    // Email login keeps working.
    expect(screen.getByText("دخول بالبريد الإلكتروني").closest("button")).toBeEnabled();
  });

  it("opens the existing student account after Google returns and shows the method", async () => {
    await renderPage();
    const googleSession = session();
    googleSession.user.app_metadata.provider = "google";
    await act(async () => state.listener?.("SIGNED_IN", googleSession));
    await screen.findByText(SIGNED_IN_TEXT);
    expect(screen.getByText("student@example.com · Google")).toBeInTheDocument();
    expect(verifyStudentSignIn).toHaveBeenCalled();
  });

  it("refuses a Google login that would duplicate an existing student account", async () => {
    verifyStudentSignIn.mockResolvedValue({ ok: false, reason: "duplicate" });
    await renderPage();
    await act(async () => state.listener?.("SIGNED_IN", session()));
    await screen.findByText(/هذا البريد مسجل بالفعل بحساب طالب/);
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(screen.queryByText(SIGNED_IN_TEXT)).not.toBeInTheDocument();
  });

  it("explains a disabled provider returned in the URL without technical details", () => {
    expect(authRedirectErrorMessage("Unsupported provider: provider is not enabled")).toBe(
      "تسجيل الدخول باستخدام Google غير متاح حاليًا. استخدم البريد الإلكتروني وكلمة المرور.",
    );
    expect(authRedirectErrorMessage("provider 'microsoft' is not supported")).toMatch(/Microsoft غير متاح حاليًا/);
  });
});
