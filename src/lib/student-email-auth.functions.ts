import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { supabaseUrl } from "@/lib/server-env";

// Student email sign-in, account creation and password recovery, protected by Google reCAPTCHA.
//
// Supabase Auth's own CAPTCHA protection only supports hCaptcha and Cloudflare Turnstile. This
// project keeps it switched on, so the browser cannot call these Supabase endpoints directly. Instead,
// the browser sends the request here with a Google reCAPTCHA token; the server checks that token with
// Google first (secret key RECAPTCHA_SECRET_KEY, kept as a server secret), and only then sends the
// request to Supabase Auth with the project's server key (which Supabase's CAPTCHA does not apply to).
// Same accounts, same confirmation and recovery emails; passwords are passed through, never stored.

export type ServerAuthError = { ok: false; code: string; message: string };
export type SessionTokens = { access_token: string; refresh_token: string };

const ADMIN_EMAIL = "admin@edusp-portal.app";
const email = z.string().trim().toLowerCase().email().max(254);
const captchaToken = z.string().trim().max(4000);

function clientIp() {
  return (getRequestHeader("cf-connecting-ip") || "").trim().slice(0, 64);
}

/** The public reCAPTCHA site key for the forms (null until RECAPTCHA_SITE_KEY is set). */
export const getRecaptchaSiteKey = createServerFn({ method: "GET" }).handler(async () => {
  const siteKey = process.env["RECAPTCHA_SITE_KEY"]?.trim();
  return { siteKey: siteKey && process.env["RECAPTCHA_SECRET_KEY"] ? siteKey : null };
});

/** Checks a reCAPTCHA token with Google (v2 checkbox; a v3 key must also score at least 0.5). */
async function verifyRecaptcha(token: string): Promise<{ ok: true } | ServerAuthError> {
  const secret = process.env["RECAPTCHA_SECRET_KEY"]?.trim();
  if (!secret || !process.env["RECAPTCHA_SITE_KEY"]) return { ok: false, code: "captcha_not_configured", message: "reCAPTCHA keys are not set" };
  if (!token) return { ok: false, code: "captcha_required", message: "no reCAPTCHA token" };
  const body = new URLSearchParams({ secret, response: token });
  const ip = clientIp();
  if (ip) body.set("remoteip", ip);
  try {
    const response = await fetch("https://www.google.com/recaptcha/api/siteverify", { method: "POST", body });
    const result = (await response.json()) as { success?: boolean; score?: number; "error-codes"?: string[] };
    if (!result.success || (typeof result.score === "number" && result.score < 0.5)) {
      console.warn("reCAPTCHA refused", result["error-codes"] ?? result.score);
      return { ok: false, code: "captcha_failed", message: "reCAPTCHA check failed" };
    }
    return { ok: true };
  } catch (error) {
    console.error("reCAPTCHA check could not be made", error);
    return { ok: false, code: "captcha_unavailable", message: "reCAPTCHA unavailable" };
  }
}

// A small extra limit per server instance (Supabase Auth applies its own limits per address too).
const attempts = new Map<string, { count: number; until: number }>();
function tooMany(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.until < now) {
    attempts.set(key, { count: 1, until: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > max;
}
const limited: ServerAuthError = { ok: false, code: "over_request_rate_limit", message: "rate limit" };

/** Only addresses of this site may receive the student back from an email link. */
function safeRedirect(target: string | undefined) {
  if (!target) return undefined;
  try {
    const url = new URL(target);
    // Compare the full origin (scheme, host and port), never the hostname alone.
    const allowed = new Set([
      "https://university-fse.lovable.app",
      "https://university-fse.vercel.app",
      "https://motion-rich-media.lovable.app",
      "https://id-preview--88da9081-5812-4419-b860-723af004db83.lovable.app",
    ]);
    if (allowed.has(url.origin) && !url.username && !url.password) return url.toString();
  } catch {
    // ignore malformed addresses
  }
  return undefined;
}

async function authRequest(path: string, body: Record<string, unknown>, query: Record<string, string | undefined> = {}) {
  const base = supabaseUrl();
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!base || !key) {
    console.error("student email auth: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured on the server");
    return { ok: false as const, code: "server_config", message: "server not configured" };
  }
  const url = new URL(`${base}/auth/v1${path}`);
  for (const [name, value] of Object.entries(query)) if (value) url.searchParams.set(name, value);
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_")) headers["Authorization"] = `Bearer ${key}`;
  const ip = clientIp();
  if (ip) headers["X-Forwarded-For"] = ip; // Supabase's limits stay per student, not per server
  const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
  const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    return {
      ok: false as const,
      code: String(json["error_code"] ?? json["code"] ?? response.status),
      message: String(json["msg"] ?? json["error_description"] ?? json["message"] ?? "request failed"),
    };
  }
  return { ok: true as const, json };
}

function tokensOf(json: Record<string, unknown>): SessionTokens | null {
  return typeof json["access_token"] === "string" && typeof json["refresh_token"] === "string"
    ? { access_token: json["access_token"], refresh_token: json["refresh_token"] }
    : null;
}

export const emailPasswordSignIn = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ email, password: z.string().min(1).max(200), captchaToken }).parse(d))
  .handler(async ({ data }): Promise<{ ok: true; session: SessionTokens } | ServerAuthError> => {
    const human = await verifyRecaptcha(data.captchaToken);
    if (!human.ok) return human;
    if (data.email === ADMIN_EMAIL) return { ok: false, code: "invalid_credentials", message: "admin account" };
    if (tooMany(`signin:${clientIp()}:${data.email}`, 10, 15 * 60 * 1000)) return limited;
    const result = await authRequest("/token", { email: data.email, password: data.password }, { grant_type: "password" });
    if (!result.ok) return result;
    const session = tokensOf(result.json);
    return session ? { ok: true, session } : { ok: false, code: "no_session", message: "no session" };
  });

export const emailSignUp = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z.object({
      email,
      password: z.string().min(8).max(200),
      fullName: z.string().trim().min(1).max(160),
      department: z.string().trim().max(80).optional(),
      studyYear: z.string().trim().max(4).optional(),
      redirectTo: z.string().max(500).optional(),
      captchaToken,
    }).parse(d),
  )
  .handler(async ({ data }): Promise<{ ok: true; session: SessionTokens | null; existing: boolean } | ServerAuthError> => {
    const human = await verifyRecaptcha(data.captchaToken);
    if (!human.ok) return human;
    if (data.email === ADMIN_EMAIL) return { ok: false, code: "email_exists", message: "reserved" };
    if (tooMany(`signup:${clientIp()}`, 5, 60 * 60 * 1000)) return limited;
    const result = await authRequest(
      "/signup",
      {
        email: data.email,
        password: data.password,
        data: { full_name: data.fullName, ...(data.department ? { department: data.department } : {}), ...(data.studyYear ? { study_year: data.studyYear } : {}) },
      },
      { redirect_to: safeRedirect(data.redirectTo) },
    );
    if (!result.ok) return result;
    const user = (result.json["user"] ?? result.json) as { identities?: unknown[] };
    // An address that already has an account comes back without identities (and without an email).
    return { ok: true, session: tokensOf(result.json), existing: Array.isArray(user.identities) && user.identities.length === 0 };
  });

export const emailPasswordRecovery = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ email, redirectTo: z.string().max(500).optional(), captchaToken }).parse(d))
  .handler(async ({ data }): Promise<{ ok: true } | ServerAuthError> => {
    const human = await verifyRecaptcha(data.captchaToken);
    if (!human.ok) return human;
    if (data.email === ADMIN_EMAIL) return { ok: true }; // never for the administrator's account
    if (tooMany(`recover:${clientIp()}`, 5, 60 * 60 * 1000) || tooMany(`recover:${data.email}`, 3, 60 * 60 * 1000)) return limited;
    const result = await authRequest("/recover", { email: data.email }, { redirect_to: safeRedirect(data.redirectTo) });
    return result.ok ? { ok: true } : result;
  });
