// Helpers for the student login page (/student): email/password plus
// Google and Microsoft through Supabase Auth.
//
// signInWithOAuth sends the browser straight to Supabase's /authorize page,
// which shows a raw JSON error if the provider is not enabled. The page first
// reads the project's public auth settings so a provider that is not enabled
// is shown as unavailable instead.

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

/** Message for an error returned to /student by a sign-in redirect or email link. */
export function authRedirectErrorMessage(description: string) {
  const text = description.toLowerCase();
  if (text.includes("provider") && (text.includes("not enabled") || text.includes("not supported") || text.includes("unsupported"))) {
    const name = text.includes("azure") || text.includes("microsoft") ? "Microsoft" : "Google";
    return `تسجيل الدخول باستخدام ${name} غير متاح حاليًا. استخدم البريد الإلكتروني وكلمة المرور.`;
  }
  if (text.includes("access_denied") || text.includes("cancel")) {
    return "تم إلغاء تسجيل الدخول.";
  }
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
  if (code === "weak_password" || text.includes("password should")) return weakPasswordMessage(error instanceof Error ? error.message : "");
  if (code === "signup_disabled" || text.includes("signups not allowed") || text.includes("signup is disabled")) {
    return "إنشاء الحسابات الجديدة متوقف حاليًا. تواصل مع شؤون الطلاب.";
  }
  if (code === "email_address_invalid" || (text.includes("email address") && text.includes("invalid"))) {
    return "صيغة البريد الإلكتروني غير صحيحة.";
  }
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || text.includes("rate limit")) {
    return "محاولات كثيرة خلال وقت قصير. انتظر قليلًا ثم حاول مرة أخرى.";
  }
  const human = recaptchaMessage(code);
  if (human) return human;
  if (code === "captcha_failed" || text.includes("captcha")) {
    return CAPTCHA_MESSAGE;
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

/** Student-facing message for a Google/Microsoft sign-in that could not start. */
export function oauthAuthErrorMessage(error: unknown, provider: OAuthProvider) {
  const text = error instanceof Error ? error.message.toLowerCase() : "";
  const name = provider === "google" ? "Google" : "Microsoft";
  if (text.includes("provider is not enabled") || text.includes("unsupported provider")) {
    return `تسجيل الدخول باستخدام ${name} غير متاح حاليًا. استخدم البريد الإلكتروني وكلمة المرور.`;
  }
  if (text.includes("failed to fetch") || text.includes("network") || text.includes("timeout")) {
    return "تعذر الاتصال بخدمة تسجيل الدخول. تحقق من الإنترنت ثم حاول مرة أخرى.";
  }
  return `تعذر بدء تسجيل الدخول باستخدام ${name}. حاول مرة أخرى أو استخدم البريد الإلكتروني.`;
}

/** Shown when the accounts system refuses the request because its CAPTCHA protection is on. */
export const CAPTCHA_MESSAGE = "تعذر إكمال الطلب الآن بسبب إعداد الحماية (CAPTCHA) في نظام الحسابات. استخدم Google لتسجيل الدخول، أو تواصل مع إدارة الموقع.";

/** Messages for the Google reCAPTCHA «أنا لست روبوتًا» check made by the site's server. */
function recaptchaMessage(code: string) {
  switch (code) {
    case "captcha_required":
      return "اضغط «أنا لست روبوتًا» أولًا، ثم حاول مرة أخرى.";
    case "captcha_failed":
      return "لم ينجح التحقق «أنا لست روبوتًا». اضغط عليه مرة أخرى ثم أعد المحاولة.";
    case "captcha_not_configured":
      return "التحقق «أنا لست روبوتًا» (reCAPTCHA) لم يُفعَّل بعد من إدارة الموقع، لذلك لا يعمل الدخول بالبريد الآن. استخدم Google.";
    case "captcha_unavailable":
      return "تعذر الوصول إلى خدمة التحقق «أنا لست روبوتًا». حاول مرة أخرى بعد قليل.";
    default:
      return null;
  }
}

/** Messages for «نسيت كلمة المرور؟» (sending the code, checking it, saving the new password). */
export function passwordResetErrorMessage(error: unknown) {
  const text = error instanceof Error ? error.message.toLowerCase() : "";
  const code =
    typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
      ? error.code
      : "";
  const human = recaptchaMessage(code);
  if (human) return human;
  if (code === "captcha_failed" || text.includes("captcha")) return CAPTCHA_MESSAGE;
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || text.includes("rate limit")) {
    return "أُرسلت طلبات كثيرة خلال وقت قصير. انتظر قليلًا ثم حاول مرة أخرى.";
  }
  if (code === "email_address_invalid" || (text.includes("email address") && text.includes("invalid"))) return "صيغة البريد الإلكتروني غير صحيحة.";
  if (code === "otp_expired" || code === "otp_disabled" || text.includes("expired") || text.includes("invalid") || text.includes("token")) {
    return "رمز التحقق غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا ثم حاول مرة أخرى.";
  }
  if (code === "same_password" || text.includes("different from the old")) return "اختر كلمة مرور جديدة مختلفة عن كلمة المرور القديمة.";
  if (code === "weak_password" || text.includes("password should")) return weakPasswordMessage(error instanceof Error ? error.message : "");
  if (code === "session_not_found" || text.includes("session") || text.includes("no session")) {
    return "انتهت جلسة الاستعادة. اطلب رمز تحقق جديدًا ثم حاول مرة أخرى.";
  }
  if (text.includes("failed to fetch") || text.includes("network") || text.includes("انتهت مهلة")) {
    return "تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت ثم حاول مرة أخرى.";
  }
  return "تعذر إكمال الطلب. حاول مرة أخرى بعد قليل.";
}

/**
 * Says exactly what Supabase Auth's password rules ask for (they are set in the Supabase dashboard:
 * minimum length, required kinds of characters, and refusing passwords known from leaks).
 */
export function weakPasswordMessage(message: string) {
  const needs: string[] = [];
  const length = /at least (\d+) characters/i.exec(message)?.[1];
  if (length) needs.push(`${length} أحرف على الأقل`);
  const kinds = /one character of each:\s*(.*)$/is.exec(message)?.[1] ?? "";
  if (kinds.includes("abcdefghijklmnopqrstuvwxyz")) needs.push("حرف إنجليزي صغير (a-z)");
  if (kinds.includes("ABCDEFGHIJKLMNOPQRSTUVWXYZ")) needs.push("حرف إنجليزي كبير (A-Z)");
  if (kinds.includes("0123456789")) needs.push("رقم (0-9)");
  if (/[!@#$%^&*]/.test(kinds)) needs.push("رمز مثل ! @ # $");
  if (/known|pwned|leaked|easy to guess/i.test(message)) {
    return "كلمة المرور هذه معروفة وسهلة التخمين (ظهرت في تسريبات سابقة). اختر كلمة مرور أخرى غير مستخدمة في مواقع أخرى.";
  }
  if (needs.length === 0) return "كلمة المرور ضعيفة. استخدم 8 أحرف على الأقل تجمع بين حروف إنجليزية كبيرة وصغيرة وأرقام ورموز.";
  return `كلمة المرور ضعيفة. يجب أن تحتوي على: ${needs.join("، ")}. مثال: Abcd1234!`;
}
