import { supabase } from "@/integrations/supabase/client";

const ADMIN_EMAIL = "admin@edusp-portal.app";

/** Exchange a single-use server-generated token hash for the browser's Supabase session. */
export async function verifyAdminMagicLink(tokenHash: string): Promise<boolean> {
  if (!tokenHash) return false;

  try {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: "magiclink",
    });

    if (error || !data.session || data.user?.email?.toLowerCase() !== ADMIN_EMAIL) {
      await supabase.auth.signOut({ scope: "local" });
      return false;
    }

    return true;
  } catch (error) {
    console.error("admin session verification failed", error);
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    return false;
  }
}
