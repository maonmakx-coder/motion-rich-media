// Helpers for the student login page (/student).

export function studentOAuthOptions(provider: "google" | "azure", origin: string) {
  return {
    provider,
    options: {
      redirectTo: `${new URL(origin).origin}/student`,
      ...(provider === "azure" ? { scopes: "email" } : {}),
      queryParams: { prompt: "select_account" },
    },
  };
}

/**
 * Which OAuth providers are enabled in Supabase Auth, read from the project's
 * public settings endpoint. signInWithOAuth never reports a disabled provider:
 * it just sends the browser to Supabase, which then shows a raw JSON error page.
 * Returns null when the status cannot be read (the sign-in is then attempted).
 */
export async function fetchOAuthProviderStatus(): Promise<{ google: boolean; azure: boolean } | null> {
  const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
  if (!url || !key) return null;
  try {
    const response = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/settings`, { headers: { apikey: key } });
    if (!response.ok) return null;
    const body = (await response.json()) as { external?: Record<string, unknown> };
    return { google: body.external?.["google"] === true, azure: body.external?.["azure"] === true };
  } catch {
    return null;
  }
}

export function hasOlderStudentProfile(profiles: { created_at: string }[], createdAt: string) {
  return profiles.some((profile) => new Date(profile.created_at).getTime() < new Date(createdAt).getTime());
}

/** Reads an error that Supabase appended to the return URL (e.g. an email confirmation link). */
export function readAuthRedirectError(location: { search: string; hash: string }) {
  const query = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const description =
    query.get("error_description") ||
    hash.get("error_description") ||
    query.get("error") ||
    hash.get("error");
  if (!description) return null;
  const text = description.replace(/\+/g, " ");
  // Some auth redirects encode their error text more than once.
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Message for an error returned to /student by an email confirmation link. */
export function authRedirectErrorMessage(description: string) {
  const text = description.toLowerCase();
  if (text.includes("expired") || text.includes("invalid")) {
    return "انتهت صلاحية رابط التأكيد. سجّل الدخول مرة أخرى أو اطلب رابطًا جديدًا.";
  }
  return "لم يكتمل تسجيل الدخول. حاول مرة أخرى.";
}

export function emailAuthErrorMessage(error: unknown, register: boolean) {
  const text = error instanceof Error ? error.message.toLowerCase() : "";
  const code =
    typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
      ? error.code
      : "";
  if (code === "invalid_credentials" || text.includes("invalid login")) {
    return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  }
  if (code === "user_already_exists" || code === "email_exists" || text.includes("already registered")) {
    return "هذا البريد مسجل بالفعل. اختر تسجيل الدخول بدل إنشاء حساب جديد.";
  }
  if (code === "email_not_confirmed" || text.includes("email not confirmed")) {
    return "يجب تأكيد البريد الإلكتروني من الرسالة التي وصلتك قبل تسجيل الدخول.";
  }
  if (code === "weak_password" || text.includes("password should")) {
    return "كلمة المرور ضعيفة. استخدم 8 أحرف على الأقل تجمع بين حروف وأرقام.";
  }
  if (code === "signup_disabled" || text.includes("signups not allowed") || text.includes("signup is disabled")) {
    return "إنشاء الحسابات الجديدة متوقف حاليًا. تواصل مع شؤون الطلاب.";
  }
  if (code === "email_address_invalid" || (text.includes("email address") && text.includes("invalid"))) {
    return "صيغة البريد الإلكتروني غير صحيحة.";
  }
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || text.includes("rate limit")) {
    return "محاولات كثيرة خلال وقت قصير. انتظر قليلًا ثم حاول مرة أخرى.";
  }
  if (text.includes("failed to fetch") || text.includes("network")) {
    return "تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت ثم حاول مرة أخرى.";
  }
  return register
    ? "تعذر إنشاء الحساب. راجع البيانات وحاول مرة أخرى."
    : "تعذر تسجيل الدخول. راجع البيانات وحاول مرة أخرى.";
}

/** Session tokens an email confirmation link left in the URL hash, if any. */
export function readHashSessionTokens(hash: string) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  return access_token && refresh_token ? { access_token, refresh_token } : null;
}
