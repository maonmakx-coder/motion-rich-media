import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { ADMIN_EMAIL } from "@/lib/admin-session";

type AuthContext = { claims: unknown; userId: string; supabase: SupabaseClient<Database> };

/** For server functions: stops unless the caller is the site administrator (admin email and admin role). */
export async function assertSiteAdmin(context: AuthContext) {
  const email = String((context.claims as { email?: string }).email ?? "").toLowerCase();
  const { data: role, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "admin").maybeSingle();
  if (email !== ADMIN_EMAIL || error || !role) throw new Error("Forbidden");
}
