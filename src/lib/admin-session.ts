// Server-side helpers for the admin passcode login (used by adminLogin in admin.functions.ts).
import type { GoTrueAdminApi, GoTrueClient, Session } from "@supabase/supabase-js";

export const ADMIN_EMAIL = "admin@edusp-portal.app";

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** True when the passcode is one of the comma-separated codes in the server secret (ADMIN_PASSCODES). */
export function matchesAdminPasscode(passcode: string, configured: string | undefined) {
  const entered = passcode.trim();
  if (!entered) return false;
  return (configured ?? "")
    .split(",")
    .map((code) => code.trim())
    .filter(Boolean)
    .some((code) => safeEqual(code, entered));
}

export type AdminSessionResult = { session: Session } | { session: null; reason: string };

/**
 * Opens a session for the reserved admin account after the passcode was verified.
 *
 * Uses a single-use sign-in token generated with the service role (generate_link) and exchanges
 * it at /verify. Unlike a password sign-in, neither step is blocked by Supabase Auth's CAPTCHA
 * protection, no email is sent, and no account password has to be stored as a secret.
 */
export async function openAdminSession(
  admin: Pick<GoTrueAdminApi, "generateLink" | "createUser">,
  auth: Pick<GoTrueClient, "verifyOtp">,
): Promise<AdminSessionResult> {
  let link = await admin.generateLink({ type: "magiclink", email: ADMIN_EMAIL });
  if (link.error && /not.?found|not exist/i.test(link.error.message)) {
    // First use only: create the reserved admin account (confirmed, without a password).
    const created = await admin.createUser({ email: ADMIN_EMAIL, email_confirm: true, user_metadata: { full_name: "مدير الموقع" } });
    if (created.error) return { session: null, reason: `admin account setup failed: ${created.error.message}` };
    link = await admin.generateLink({ type: "magiclink", email: ADMIN_EMAIL });
  }
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) return { session: null, reason: `sign-in token not generated: ${link.error?.message ?? "no token"}` };

  const verified = await auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  const session = verified.data.session;
  if (verified.error || !session) return { session: null, reason: `sign-in token not verified: ${verified.error?.message ?? "no session"}` };
  if (session.user.email?.toLowerCase() !== ADMIN_EMAIL) return { session: null, reason: "token opened a session for another account" };
  return { session };
}
