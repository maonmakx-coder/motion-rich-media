// Helpers for the student login page (/student).
//
// Supabase Auth rejects OAuth for providers that are not enabled in the
// project ("Unsupported provider: provider is not enabled"). Because
// signInWithOAuth navigates the browser straight to the /authorize endpoint,
// that error is shown as a raw JSON page instead of inside the site. To avoid
// it we ask the project's public auth settings endpoint which providers are
// actually enabled and only offer those.

export type OAuthProvider = "google" | "azure";

export type AuthProviderSettings = {
  google: boolean;
  azure: boolean;
  email: boolean;
  signupDisabled: boolean;
};

export const NO_AUTH_PROVIDERS: AuthProviderSettings = {
  google: false,
  azure: false,
  email: true,
  signupDisabled: false,
};

let cachedSettings: Promise<AuthProviderSettings> | null = null;

function readEnv(name: "VITE_SUPABASE_URL" | "VITE_SUPABASE_PUBLISHABLE_KEY") {
  const value = (import.meta.env as Record<string, string | undefined>)[name];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function parseAuthSettings(payload: unknown): AuthProviderSettings {
  if (typeof payload !== "object" || payload === null) return NO_AUTH_PROVIDERS;
  const record = payload as Record<string, unknown>;
  const external =
    typeof record["external"] === "object" && record["external"] !== null
      ? (record["external"] as Record<string, unknown>)
      : {};
  return {
    google: external["google"] === true,
    azure: external["azure"] === true,
    // Email login is the baseline; only hide it if the project explicitly says so.
    email: external["email"] !== false,
    signupDisabled: record["disable_signup"] === true,
  };
}

async function fetchAuthSettings(): Promise<AuthProviderSettings> {
  const url = readEnv("VITE_SUPABASE_URL");
  const key = readEnv("VITE_SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) return NO_AUTH_PROVIDERS;
  const response = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/settings`, {
    headers: { apikey: key },
  });
  if (!response.ok) throw new Error(`AUTH_SETTINGS_HTTP_${response.status}`);
  return parseAuthSettings(await response.json());
}

/** Enabled sign-in providers for this Supabase project (cached per page load). */
export function getAuthProviderSettings(options: { refresh?: boolean } = {}) {
  if (!cachedSettings || options.refresh) {
    cachedSettings = fetchAuthSettings().catch((error) => {
      cachedSettings = null;
      throw error;
    });
  }
  return cachedSettings;
}

/** Reads an OAuth / email-link error that Supabase appended to the return URL. */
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
  // Lovable's OAuth broker double-encodes its error text (e.g. %27 for ').
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function authRedirectErrorMessage(description: string) {
  const text = description.toLowerCase();
  if ((text.includes("is not supported") && text.includes("provider")) ||
      text.includes("provider is not enabled") ||
      text.includes("unsupported provider")) {
    const name = text.includes("microsoft") || text.includes("azure") ? "Microsoft" : "Google";
    return `تسجيل الدخول باستخدام ${name} غير مفعّل في Supabase Auth. يجب تفعيل المزود وإضافة Client ID وClient Secret الصحيحين في إعدادات المصادقة.`;
  }
  if (text.includes("redirect_uri_mismatch") || text.includes("redirect uri") || text.includes("redirect_url")) {
    return "رابط الرجوع غير مطابق لإعدادات OAuth. راجع عنوان Callback في Google Cloud وقائمة Redirect URLs في Supabase.";
  }
  if (text.includes("invalid_client") || text.includes("invalid client")) {
    return "بيانات تطبيق Google OAuth غير صحيحة أو غير مكتملة. راجع Client ID وClient Secret في Supabase Auth.";
  }
  if (text.includes("expired") || text.includes("invalid")) {
    return "انتهت صلاحية رابط تسجيل الدخول أو التأكيد. سجّل الدخول مرة أخرى.";
  }
  if (text.includes("access_denied") || text.includes("denied") || text.includes("cancel")) {
    return "تم إلغاء تسجيل الدخول لدى مزود الحساب.";
  }
  return "لم يكتمل تسجيل الدخول عبر مزود الحساب. راجع إعدادات OAuth وحاول مرة أخرى.";
}

/** Map Supabase OAuth errors to actionable messages without exposing provider responses. */
export function oauthAuthErrorMessage(error: unknown, provider: OAuthProvider) {
  const text = error instanceof Error ? error.message.toLowerCase() : "";
  const code =
    typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
      ? error.code.toLowerCase()
      : "";
  const name = provider === "google" ? "Google" : "Microsoft";

  if (code === "provider_disabled" || text.includes("provider is not enabled") || text.includes("unsupported provider")) {
    return `تسجيل الدخول باستخدام ${name} غير مفعّل في Supabase Auth. اطلب من الإدارة تفعيل المزود وإعداد بيانات OAuth.`;
  }
  if (text.includes("redirect_uri_mismatch") || text.includes("redirect uri") || text.includes("redirect_url")) {
    return "رابط الرجوع غير مطابق لإعدادات OAuth. راجع Google Authorized redirect URI وقائمة Redirect URLs في Supabase.";
  }
  if (text.includes("invalid_client") || text.includes("invalid client") || text.includes("client secret")) {
    return `بيانات تطبيق ${name} OAuth غير صحيحة أو غير مكتملة. راجع Client ID وClient Secret في Supabase Auth.`;
  }
  if (text.includes("access_denied") || text.includes("cancel")) {
    return `تم إلغاء تسجيل الدخول باستخدام ${name}.`;
  }
  if (text.includes("failed to fetch") || text.includes("network") || text.includes("timeout")) {
    return "تعذر الاتصال بخدمة تسجيل الدخول. تحقق من الإنترنت ثم حاول مرة أخرى.";
  }
  return `لم يكتمل تسجيل الدخول باستخدام ${name}. راجع إعدادات OAuth في Supabase ثم حاول مرة أخرى.`;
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

/**
 * Lovable Cloud serves a managed OAuth broker at /~oauth/initiate on the
 * published site (Lovable's own Google/Microsoft credentials). It is used when
 * the provider is not enabled directly in Supabase. It is not available on a
 * local dev server.
 */
export function lovableBrokerAvailable(hostname = typeof window === "undefined" ? "" : window.location.hostname) {
  if (!hostname) return false;
  return !["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname) && !hostname.endsWith(".local");
}

export const LOVABLE_PROVIDER: Record<OAuthProvider, "google" | "microsoft"> = {
  google: "google",
  azure: "microsoft",
};

/** Session tokens a redirect-based OAuth flow left in the URL hash, if any. */
export function readHashSessionTokens(hash: string) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  return access_token && refresh_token ? { access_token, refresh_token } : null;
}
