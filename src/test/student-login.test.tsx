import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { parseAuthSettings, readAuthRedirectError } from "@/lib/student-auth";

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
}));

const profileUpdate = vi.hoisted(() => vi.fn());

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
  });
});

describe("student login page", () => {
  it("hides Google and Microsoft when the providers are not enabled", async () => {
    mockSettings({ google: false, azure: false });
    await renderPage();
    await screen.findByText("دخول بالبريد الإلكتروني");
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByText("تسجيل الدخول باستخدام Google")).not.toBeInTheDocument();
    expect(screen.queryByText("تسجيل الدخول باستخدام Microsoft")).not.toBeInTheDocument();
  });

  it("shows only enabled providers and redirects back to /student", async () => {
    const fetchMock = mockSettings({ google: true, azure: false });
    await renderPage();
    const google = await screen.findByText("تسجيل الدخول باستخدام Google");
    expect(screen.queryByText("تسجيل الدخول باستخدام Microsoft")).not.toBeInTheDocument();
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
    await screen.findByText(/Microsoft غير متاح حاليًا/);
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
    expect(screen.getByText(/student@example.com/)).toBeInTheDocument();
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
});
