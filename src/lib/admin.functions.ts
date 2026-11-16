import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

const ADMIN_EMAIL = "admin@edusp-portal.app";
const MAX_IP_FAILS = 5;
const MAX_GLOBAL_FAILS = 40;
const WINDOW_MS = 15 * 60 * 1000;

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export type AdminLoginResult =
  | { ok: true; access_token: string; refresh_token: string }
  | { ok: false; error: "invalid" | "locked" | "server"; remaining?: number };

// Public endpoint: verifies the admin passcode on the server (stored as a secret, never in the
// browser), rate-limits wrong attempts, then returns a real session for the single admin account.
export const adminLogin = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ passcode: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }): Promise<AdminLoginResult> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ip = (getRequestHeader("cf-connecting-ip") || getRequestHeader("x-forwarded-for")?.split(",")[0] || "unknown").trim().slice(0, 64);
    const since = new Date(Date.now() - WINDOW_MS).toISOString();
    const [ipFails, allFails] = await Promise.all([
      supabaseAdmin.from("admin_login_attempts").select("id", { count: "exact", head: true }).eq("ip", ip).eq("success", false).gte("created_at", since),
      supabaseAdmin.from("admin_login_attempts").select("id", { count: "exact", head: true }).eq("success", false).gte("created_at", since),
    ]);
    const fails = ipFails.count ?? 0;
    if (fails >= MAX_IP_FAILS || (allFails.count ?? 0) >= MAX_GLOBAL_FAILS) return { ok: false, error: "locked" };

    const codes = (process.env["ADMIN_PASSCODES"] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const match = codes.some((c) => safeEqual(c, data.passcode));
    await supabaseAdmin.from("admin_login_attempts").insert({ ip, success: match });
    if (!match) return { ok: false, error: "invalid", remaining: Math.max(0, MAX_IP_FAILS - fails - 1) };

    const password = process.env["ADMIN_ACCOUNT_PASSWORD"];
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"] ?? "";
    if (!password || !url || !key) return { ok: false, error: "server" };
    const anon = createClient<Database>(url, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const h = new Headers(init?.headers);
          if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
          h.set("apikey", key);
          return fetch(input, { ...init, headers: h });
        },
      },
    });

    let signed = await anon.auth.signInWithPassword({ email: ADMIN_EMAIL, password });
    if (signed.error || !signed.data.session) {
      const created = await supabaseAdmin.auth.admin.createUser({
        email: ADMIN_EMAIL,
        password,
        email_confirm: true,
        user_metadata: { full_name: "مدير الموقع" },
      });
      if (created.error) {
        const list = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const existing = list.data?.users.find((u) => u.email?.toLowerCase() === ADMIN_EMAIL);
        if (!existing) {
          console.error("admin account setup failed", created.error.message);
          return { ok: false, error: "server" };
        }
        await supabaseAdmin.auth.admin.updateUserById(existing.id, { password, email_confirm: true });
      }
      signed = await anon.auth.signInWithPassword({ email: ADMIN_EMAIL, password });
    }
    const session = signed.data.session;
    if (!session) {
      console.error("admin sign-in failed", signed.error?.message);
      return { ok: false, error: "server" };
    }
    await supabaseAdmin.from("user_roles").upsert({ user_id: session.user.id, role: "admin" }, { onConflict: "user_id,role", ignoreDuplicates: true });
    return { ok: true, access_token: session.access_token, refresh_token: session.refresh_token };
  });

// Admin only: permanently delete a user account.
export const deleteUserAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");
    if (data.userId === context.userId) throw new Error("لا يمكنك حذف حسابك الحالي");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error("تعذر حذف الحساب");
    return { ok: true };
  });
