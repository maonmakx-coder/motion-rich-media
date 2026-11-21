import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertSiteAdmin } from "@/lib/require-site-admin";
import type { AuthAccount } from "@/lib/auth-accounts";

const PAGE_SIZE = 1000;
const MAX_PAGES = 50;

// «حسابات المستخدمين المسجلة في Auth»: every account, read directly from the sign-in system (Supabase
// Auth) on the server with the service role, for the site administrator only. Read-only: accounts and
// sign-in are never changed here, and no password, hash, token or key is sent to the browser.
export const listAuthAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AuthAccount[]> => {
    await assertSiteAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const accounts: AuthAccount[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: PAGE_SIZE });
      if (error) throw new Error("تعذر تحميل حسابات المستخدمين");
      const users = data.users ?? [];
      for (const user of users) {
        accounts.push({
          id: user.id,
          email: user.email ?? "",
          full_name: String(user.user_metadata?.["full_name"] ?? user.user_metadata?.["name"] ?? ""),
          created_at: user.created_at,
          last_sign_in_at: user.last_sign_in_at ?? null,
        });
      }
      if (users.length < PAGE_SIZE) break;
    }
    return accounts;
  });
