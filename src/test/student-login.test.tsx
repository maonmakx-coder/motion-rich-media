import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { authRedirectErrorMessage, getAuthProviderSettings, readAuthRedirectError, readHashSessionTokens } from "@/lib/student-auth";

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
  resend: vi.fn(),
}));

const profileUpdate = vi.hoisted(() => vi.fn());
const verifyStudentSignIn = vi.hoisted(() => vi.fn());

vi.mock("@/lib/student-auth.functions", () => ({ verifyStudentSignIn }));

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

function fillAndSubmitRegistration(emailValue: string) {
  fireEvent.click(screen.getAllByRole("button", { name: "إنشاء حساب جديد" })[0]!);
  fireEvent.change(screen.getByLabelText("الاسم بالكامل"), { target: { value: "طالب جديد" } });
  fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: emailValue } });
  fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "password123" } });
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
  auth.resend.mockResolvedValue({ data: {}, error: null });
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
  it("loads provider status using the public Supabase build settings injected by Lovable", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ external: { email: true, google: true, azure: false }, disable_signup: false }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getAuthProviderSettings({ refresh: true })).resolves.toEqual({
      google: true,
      azure: false,
      email: true,
      signupDisabled: false,
    });
    expect(fetchMock).toHaveBeenCalledWith("https://project.supabase.co/auth/v1/settings", {
      headers: { apikey: "public-key" },
    });
  });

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
    expect(screen.getByRole("button", { name: "شرح الأيقونة: تسجيل الدخول بالبريد الإلكتروني" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "شرح الأيقونة: إنشاء حساب طالب جديد" })).toBeInTheDocument();
  });

  it("logs in with email and password and opens the student area", async () => {
    await renderPage();
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: " Student@Example.COM " } });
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

  it("lets an unconfirmed student request a fresh signup confirmation link", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: Object.assign(new Error("Email not confirmed"), { code: "email_not_confirmed" }),
    });
    await renderPage();
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: " Student@Example.COM " } });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "password123" } });
    fireEvent.click(screen.getByText("دخول بالبريد الإلكتروني"));
    await screen.findByRole("button", { name: "إعادة إرسال رابط تأكيد البريد الإلكتروني" });
    fireEvent.click(screen.getByRole("button", { name: "إعادة إرسال رابط تأكيد البريد الإلكتروني" }));
    await screen.findByText(/إذا كان البريد مسجلًا ويحتاج إلى التأكيد/);
    expect(auth.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "student@example.com",
      options: { emailRedirectTo: `${window.location.origin}/student` },
    });
  });

  it("creates a new account with a normalized email and a confirmation link back to /student", async () => {
    await renderPage();
    fillAndSubmitRegistration(" New@Example.COM ");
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

  it("starts real Microsoft sign-in through Supabase with the required email scope", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "تسجيل الدخول باستخدام Microsoft" }));
    await vi.waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalled());
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "azure",
      options: {
        redirectTo: `${window.location.origin}/student`,
        scopes: "email",
        queryParams: { prompt: "select_account" },
      },
    });
  });

  it("hides Google and Microsoft until they are enabled, so no broken button is shown", async () => {
    mockProviders({ google: false, azure: false });
    await renderPage();
    expect(screen.queryByRole("button", { name: /Google/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Microsoft/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Google وMicrosoft غير مفعّل حاليًا في Supabase Auth/)).toBeInTheDocument();
    expect(screen.queryByText("أو باستخدام البريد الإلكتروني")).not.toBeInTheDocument();
    expect(screen.getByText("استخدم البريد الإلكتروني المسجل في ملفك لدى الكلية وكلمة المرور.")).toBeInTheDocument();
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
    // Email login keeps working.
    expect(screen.getByText("دخول بالبريد الإلكتروني").closest("button")).toBeEnabled();
  });

  it("keeps real OAuth buttons available when the provider-settings endpoint is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Network unavailable")));
    await renderPage();
    expect(screen.getByRole("button", { name: "تسجيل الدخول باستخدام Google" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "تسجيل الدخول باستخدام Microsoft" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "تسجيل الدخول باستخدام Microsoft" }));
    await vi.waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({ provider: "azure" }),
    ));
    expect(screen.getByText(/تعذر قراءة حالة تسجيل الدخول عبر Google وMicrosoft/)).toBeInTheDocument();
  });

  it("shows only the provider that is enabled", async () => {
    mockProviders({ google: true, azure: false });
    await renderPage();
    expect(screen.getByRole("button", { name: "تسجيل الدخول باستخدام Google" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /Microsoft/ })).not.toBeInTheDocument();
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

  it("puts text dictated with speech-to-text into the message form after login", async () => {
    window.sessionStorage.setItem("edusp:message-draft", JSON.stringify({ text: "عايز أسأل عن مواعيد الامتحانات", savedAt: Date.now() }));
    await renderPage();
    expect(screen.getByText(/لديك نص مسجَّل بالصوت جاهز للإرسال/)).toBeInTheDocument();

    await act(async () => state.listener?.("SIGNED_IN", session()));
    await screen.findByText(SIGNED_IN_TEXT);
    expect(screen.getByLabelText("التفاصيل")).toHaveValue("عايز أسأل عن مواعيد الامتحانات");
    expect(window.sessionStorage.getItem("edusp:message-draft")).toBeNull();
    expect(await screen.findByText(/تم نقل النص الذي سجلته بالصوت/)).toBeInTheDocument();
  });
});
