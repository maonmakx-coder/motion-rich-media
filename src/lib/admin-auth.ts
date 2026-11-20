import type { Session, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Verifies the one-time magic-link token generated server-side after the
 * administrator passcode has been checked. The resulting Supabase session is
 * stored by the existing browser client and can be checked by verifySession().
 */
export async function verifyAdminMagicLink(
  client: Pick<SupabaseClient<Database>, "auth">,
  tokenHash: string,
): Promise<Session> {
  const token = tokenHash.trim();
  if (!token) throw new Error("ADMIN_AUTH_TOKEN_MISSING");

  const { data, error } = await client.auth.verifyOtp({
    token_hash: token,
    type: "magiclink",
  });

  if (error) throw error;
  if (!data.session) throw new Error("ADMIN_AUTH_SESSION_MISSING");
  return data.session;
}
