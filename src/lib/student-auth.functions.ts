import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Server-side identity check for the student portal (/student).
//
// Runs with the service role after every sign-in, so the browser cannot skip
// it. It guarantees:
//  1. The account's email is verified (by the email link or by Google/Microsoft).
//  2. A Google/Microsoft sign-in never leaves a second student account behind for
//     an email that already belongs to an existing student. Supabase normally links
//     such logins to the original account automatically; if it ever created a new
//     one instead (e.g. a provider that did not verify the email), that brand-new,
//     empty account is removed and the student is asked to sign in with the
//     original method and link the provider from their account page.

const ADMIN_EMAIL = "admin@edusp-portal.app";
// Only accounts created this recently and holding no data are ever removed.
const DUPLICATE_MAX_AGE_MS = 15 * 60 * 1000;

export type StudentSignInCheck =
  | { ok: true }
  | { ok: false; reason: "unverified" | "duplicate" | "admin" | "no_email" };

function normalizeEmail(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

export const verifyStudentSignIn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StudentSignInCheck> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: userData, error: userError } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (userError || !userData.user) throw new Error("STUDENT_LOOKUP_FAILED");
    const user = userData.user;
    const email = normalizeEmail(user.email);

    if (!email) return { ok: false, reason: "no_email" };
    if (email === ADMIN_EMAIL) return { ok: false, reason: "admin" };

    // Look for another student profile that already owns this email.
    const { data: others, error: othersError } = await supabaseAdmin
      .from("profiles")
      .select("id,created_at")
      .ilike("email", email.replace(/[\\%_]/g, (char) => `\\${char}`))
      .neq("id", user.id);
    if (othersError) throw othersError;

    const userCreatedAt = new Date(user.created_at).getTime();
    const olderAccount = (others ?? []).find((other) => new Date(other.created_at).getTime() < userCreatedAt);

    if (olderAccount) {
      const providers = (user.identities ?? []).map((identity) => identity.provider);
      const oauthOnly = providers.length > 0 && providers.every((provider) => provider !== "email");
      const isFresh = Date.now() - userCreatedAt < DUPLICATE_MAX_AGE_MS;
      const [complaints, roles] = await Promise.all([
        supabaseAdmin.from("complaints").select("id", { count: "exact", head: true }).eq("user_id", user.id),
        supabaseAdmin.from("user_roles").select("id", { count: "exact", head: true }).eq("user_id", user.id),
      ]);
      if (complaints.error) throw complaints.error;
      if (roles.error) throw roles.error;
      const empty = complaints.count === 0 && roles.count === 0;
      if (oauthOnly && isFresh && empty) {
        const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user.id);
        if (deleteError) throw deleteError;
        return { ok: false, reason: "duplicate" };
      }
      // Accounts that already existed side by side before this check keep
      // working; they are only logged for the site administrator to review.
      console.warn("Existing student accounts share an email", { userId: user.id, otherId: olderAccount.id });
    }

    if (!user.email_confirmed_at) return { ok: false, reason: "unverified" };

    return { ok: true };
  });
