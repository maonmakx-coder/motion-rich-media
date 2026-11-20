import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { hasOlderStudentProfile } from "@/lib/student-auth";

// Server-side identity check for the student portal (/student).
//
// Runs with the service role after every sign-in, so the browser cannot skip
// it. It guarantees:
//  1. The account's email is verified (by the email link or by Google/Microsoft).
//  2. Conflicting identities cannot access the student portal. Supabase normally
//     links verified matching-email identities; never delete or merge accounts here.

const ADMIN_EMAIL = "admin@edusp-portal.app";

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

    if (hasOlderStudentProfile(others ?? [], user.created_at)) return { ok: false, reason: "duplicate" };

    if (!user.email_confirmed_at) return { ok: false, reason: "unverified" };

    return { ok: true };
  });
