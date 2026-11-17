import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { authRedirectErrorMessage, parseAuthSettings, readAuthRedirectError } from "@/lib/student-auth";

type Listener = (event: string, session: unknown) => void;

const state = vi.hoisted(() => ({
  listener: null as null | ((event: string, session: unknown) => void),
  profile: null as null | Record<string, unknown>,
}));

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  signInWithOAuth: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  setSession: vi.fn(),
  getUserIdentities: vi.fn(),
  linkIdentity: vi.fn(),
  unlinkIdentity: vi.fn(),
}));

const profileUpdate = vi.hoisted(() => vi.fn());
const verifyStudentSignIn = vi.hoisted(() => vi.fn());

vi.mock("@/lib/student-auth.functions", () => ({ verifyStudentSignIn }));

const broker = vi.hoisted(() => ({ available: false, signInWithOAuth: vi.fn() }));

vi.mock("@lovable.dev/cloud-auth-js", () => ({
  createLovableAuth: () => ({ signInWithOAuth: broker.signInWithOAuth }),
}));

vi.mock("@/lib/student-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/student-auth")>();
  return { ...actual, lovableBrokerAvailable: () => broker.available };
});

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

async function renderPage() {
  render(<StudentPage />);
  // Let the initial auth event and the provider settings request settle.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function session(provider = "email") {
  return {
    expires_at: 2_000_000_000,
    user: {
      id: "student-1",
      email: "student@example.com",
      app_metadata: { provider },
      user_metadata: { full_name: "طالب تجريبي" },
    },
  };
}

function mockSettings(external: Record<string, boolean>, extra: Record<string, unknown> = {}) {
  const fetchMock = vi.fn(
    async (): Promise<{ ok: boolean; json: () => Promise<unknown> }> => ({
      ok: true,
      json: async () => ({ external: { email: true, ...external }, ...extra }),
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://project.supabase.co");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "public-key");
  state.listener = null;
  state.profile = { full_name: "طالب تجريبي", email: "student@example.com", department: null, study_year: null };
  auth.onAuthStateChange.mockImplementation((cb: Listener) => {
    state.listener = cb;
    queueMicrotask(() => cb("INITIAL_SESSION", null));
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  auth.signInWithOAuth.mockResolvedValue({ data: {}, error: null });
  auth.signInWithPassword.mockImplementation(async () => {
    state.listener?.("SIGNED_IN", session());
    return { data: {}, error: null };
  });
  auth.signUp.mockResolvedValue({ data: { user: { id: "new", identities: [{}] }, session: null }, error: null });
  auth.signOut.mockResolvedValue({ error: null });
  auth.getUserIdentities.mockResolvedValue({
    data: { identities: [{ identity_id: "i-email", provider: "email", identity_data: { email: "student@example.com" } }] },
    error: null,
  });
  auth.linkIdentity.mockResolvedValue({ data: {}, error: null });
  auth.unlinkIdentity.mockResolvedValue({ data: {}, error: null });
  verifyStudentSignIn.mockResolvedValue({ ok: true });
  auth.setSession.mockResolvedValue({ data: {}, error: null });
  broker.available = false;
  broker.signInWithOAuth.mockResolvedValue({ error: null, redirected: true });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("student auth helpers", () => {
  it("reads enabled providers from Supabase settings", () => {
    expect(parseAuthSettings({ external: { google: true, azure: false }, disable_signup: false })).toEqual({
      google: true,
      azure: false,
      email: true,
      signupDisabled: false,
    });
    expect(parseAuthSettings(null).google).toBe(false);
  });

  it("reads OAuth errors from the query string or the hash", () => {
    expect(readAuthRedirectError({ search: "?error=access_denied", hash: "" })).toBe("access_denied");
    expect(
      readAuthRedirectError({ search: "", hash: "#error=x&error_description=Unsupported+provider" }),
    ).toBe("Unsupported provider");
    expect(readAuthRedirectError({ search: "", hash: "#access_token=abc" })).toBeNull();
    const disabled = readAuthRedirectError({
      search: "",
      hash: "#error=invalid_request&error_description=provider+is+not+enabled",
    });
    expect(disabled).toBe("provider is not enabled");
    expect(authRedirectErrorMessage(disabled!)).toMatch(/Google غير مفعّل في Supabase Auth/);
    expect(authRedirectErrorMessage("redirect_uri_mismatch")).toMatch(/رابط الرجوع غير مطابق/);
  });
});

describe("student login page", () => {
  it("always shows the three sign-in methods, disabling providers that are not enabled", async () => {
    mockSettings({ google: false, azure: false });
    await renderPage();
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.getByText("دخول بالبريد الإلكتروني")).toBeInTheDocument();
    expect(screen.getByText("تسجيل الدخول باستخدام Google").closest("button")).toBeDisabled();
    expect(screen.getByText("تسجيل الدخول باستخدام Microsoft").closest("button")).toBeDisabled();
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("shows only enabled providers and redirects back to /student", async () => {
    const fetchMock = mockSettings({ google: true, azure: false });
    await renderPage();
    const google = await screen.findByText("تسجيل الدخول باستخدام Google");
    expect(screen.getByText("تسجيل الدخول باستخدام Microsoft").closest("button")).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledWith("https://project.supabase.co/auth/v1/settings", {
      headers: { apikey: "public-key" },
    });

    fireEvent.click(google);
    await waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalled());
    expect(auth.signInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "google",
        options: expect.objectContaining({ redirectTo: `${window.location.origin}/student` }),
      }),
    );
  });

  it("does not start OAuth if the provider was disabled after the page loaded", async () => {
    const fetchMock = mockSettings({ google: false, azure: true });
    await renderPage();
    const microsoft = await screen.findByText("تسجيل الدخول باستخدام Microsoft");
    fetchMock.mockImplementation(async () => ({ ok: true, json: async () => ({ external: { azure: false } }) }));
    fireEvent.click(microsoft);
    await waitFor(() => expect(screen.getByText("تسجيل الدخول باستخدام Microsoft").closest("button")).toBeDisabled());
    expect(screen.getByText(/يتطلب تفعيل Microsoft في Supabase Auth/)).toBeInTheDocument();
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("logs in with email and password and opens the student area", async () => {
    mockSettings({});
    await renderPage();
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: " student@example.com " } });
    // Older accounts may have shorter passwords; login must not block them.
    fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "abc123" } });
    fireEvent.click(screen.getByText("دخول بالبريد الإلكتروني"));
    await screen.findByText("أنت مسجل الدخول. تظهر هنا رسائلك أنت فقط.");
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "student@example.com", password: "abc123" });
    expect(screen.getByText(/student@example.com · البريد الإلكتروني/)).toBeInTheDocument();
  });

  it("keeps the student area open when the token is refreshed", async () => {
    mockSettings({});
    await renderPage();
    await act(async () => state.listener?.("SIGNED_IN", session()));
    await screen.findByText("أنت مسجل الدخول. تظهر هنا رسائلك أنت فقط.");
    state.listener?.("TOKEN_REFRESHED", session());
    expect(screen.getByText("أنت مسجل الدخول. تظهر هنا رسائلك أنت فقط.")).toBeInTheDocument();
  });

  it("links a Google login to the existing student profile data", async () => {
    mockSettings({ google: true });
    state.profile = {
      full_name: "طالب مسجل",
      email: "student@example.com",
      department: "educational-technology",
      study_year: "2",
    };
    await renderPage();
    await act(async () => state.listener?.("SIGNED_IN", session("google")));
    await screen.findByText(/student@example.com · Google/);
    expect(screen.getByDisplayValue("طالب مسجل")).toBeInTheDocument();
    expect(profileUpdate).not.toHaveBeenCalled();
  });

  it("creates a new account with a confirmation link back to /student", async () => {
    mockSettings({});
    await renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "إنشاء حساب جديد" }));
    fireEvent.change(screen.getByLabelText("الاسم بالكامل"), { target: { value: "طالب جديد" } });
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: "new@example.com" } });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "password123" } });
    const submit = screen.getAllByRole("button", { name: "إنشاء حساب جديد" }).at(-1)!;
    fireEvent.click(submit);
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
    mockSettings({});
    auth.signUp.mockResolvedValue({ data: { user: { id: "x", identities: [] }, session: null }, error: null });
    await renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "إنشاء حساب جديد" }));
    fireEvent.change(screen.getByLabelText("الاسم بالكامل"), { target: { value: "طالب" } });
    fireEvent.change(screen.getByLabelText("البريد الإلكتروني"), { target: { value: "old@example.com" } });
    fireEvent.change(screen.getByLabelText("كلمة المرور"), { target: { value: "password123" } });
    fireEvent.click(screen.getAllByRole("button", { name: "إنشاء حساب جديد" }).at(-1)!);
    await screen.findByText(/هذا البريد مسجل بالفعل/);
  });

  it("refuses a Google login that would duplicate an existing student account", async () => {
    mockSettings({ google: true });
    verifyStudentSignIn.mockResolvedValue({ ok: false, reason: "duplicate" });
    await renderPage();
    await act(async () => state.listener?.("SIGNED_IN", session("google")));
    await screen.findByText(/هذا البريد مسجل بالفعل بحساب طالب سابق/);
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(screen.queryByText("أنت مسجل الدخول. تظهر هنا رسائلك أنت فقط.")).not.toBeInTheDocument();
  });

  it("refuses accounts whose email is not verified", async () => {
    mockSettings({ azure: true });
    verifyStudentSignIn.mockResolvedValue({ ok: false, reason: "unverified" });
    await renderPage();
    await act(async () => state.listener?.("SIGNED_IN", session("azure")));
    await screen.findByText(/لم يتم التحقق من بريدك الإلكتروني/);
    expect(auth.signOut).toHaveBeenCalled();
  });

  it("links Google to the signed-in student's existing account", async () => {
    mockSettings({ google: true, azure: true });
    await renderPage();
    await act(async () => state.listener?.("SIGNED_IN", session()));
    await screen.findByText("طرق تسجيل الدخول المرتبطة بحسابك");
    const linkButtons = screen.getAllByRole("button", { name: "ربط بحسابي" });
    expect(linkButtons).toHaveLength(2);
    fireEvent.click(linkButtons[0]!);
    await waitFor(() => expect(auth.linkIdentity).toHaveBeenCalled());
    expect(auth.linkIdentity).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "google",
        options: expect.objectContaining({ redirectTo: `${window.location.origin}/student` }),
      }),
    );
  });

  it("detaches a linked provider whose email does not match the student email", async () => {
    mockSettings({ google: true });
    const foreign = { identity_id: "i-google", provider: "google", identity_data: { email: "someone@else.com" } };
    auth.getUserIdentities.mockResolvedValue({
      data: { identities: [{ identity_id: "i-email", provider: "email", identity_data: { email: "student@example.com" } }, foreign] },
      error: null,
    });
    await renderPage();
    await act(async () => state.listener?.("SIGNED_IN", session()));
    await screen.findByText(/تم إلغاء ربط حساب Google/);
    expect(auth.unlinkIdentity).toHaveBeenCalledWith(foreign);
  });

  it("keeps social sign-in disabled when Supabase confirms Google is not enabled", async () => {
    mockSettings({ google: false, azure: false });
    await renderPage();
    const google = await screen.findByText("تسجيل الدخول باستخدام Google");
    expect(google.closest("button")).toBeDisabled();
    fireEvent.click(google);
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
    expect(screen.getByText(/يتطلب تفعيل Google في Supabase Auth/)).toBeInTheDocument();
  });

  it("starts Microsoft OAuth through Supabase and returns to the student page", async () => {
    mockSettings({ google: true, azure: true });
    await renderPage();
    fireEvent.click(await screen.findByText("تسجيل الدخول باستخدام Microsoft"));
    await waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "azure",
        options: expect.objectContaining({ redirectTo: `${window.location.origin}/student` }),
      }),
    ));
  });

  describe("Microsoft managed fallback", () => {
    beforeEach(() => {
      broker.available = true;
    });

    it("keeps Microsoft available when Azure is not enabled in Supabase", async () => {
      mockSettings({ google: false, azure: false });
      await renderPage();
      const google = screen.getByText("تسجيل الدخول باستخدام Google").closest("button")!;
      const microsoft = screen.getByText("تسجيل الدخول باستخدام Microsoft").closest("button")!;
      expect(google).toBeDisabled();
      expect(microsoft).toBeEnabled();

      fireEvent.click(microsoft);
      await waitFor(() => expect(broker.signInWithOAuth).toHaveBeenCalledWith("microsoft", {
        redirect_uri: `${window.location.origin}/student`,
      }));
      expect(auth.signInWithOAuth).not.toHaveBeenCalled();
    });

    it("does not use the managed fallback for Google", async () => {
      mockSettings({ google: false, azure: false });
      await renderPage();
      expect(broker.signInWithOAuth).not.toHaveBeenCalled();
      expect(screen.getByText("تسجيل الدخول باستخدام Google").closest("button")).toBeDisabled();
    });

    it("preserves the Supabase Azure path when Microsoft is enabled there", async () => {
      mockSettings({ google: false, azure: true });
      await renderPage();
      fireEvent.click(await screen.findByText("تسجيل الدخول باستخدام Microsoft"));
      await waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: "azure",
          options: expect.objectContaining({ redirectTo: `${window.location.origin}/student` }),
        }),
      ));
      expect(broker.signInWithOAuth).not.toHaveBeenCalled();
    });
  });

  it("restores a session returned in the URL hash", async () => {
    mockSettings({});
    window.history.replaceState({}, "", "/student#access_token=a&refresh_token=r&token_type=bearer");
    await renderPage();
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: "a", refresh_token: "r" });
    expect(window.location.hash).toBe("");
  });
});
