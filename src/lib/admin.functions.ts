import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { matchesAdminPasscode } from "@/lib/admin-passcode";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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

export function matchesAdminPasscode(passcode: string, configuredPasscodes: string | undefined): boolean {
  const codes = (configuredPasscodes ?? "").split(",").map((code) => code.trim()).filter(Boolean);
  return codes.some((code) => safeEqual(code, passcode.trim()));
}

export type AdminLoginResult =
  | { ok: true; token_hash: string }
  | { ok: false; error: "invalid" | "locked" | "server"; remaining?: number };

// The browser sends only the passcode. The server validates it against the private
// ADMIN_PASSCODES setting, then creates a one-time Supabase magic-link token for the
// already-existing, verified site-admin account. No second password is required.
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

    if (ipFails.error || allFails.error) {
      console.error("admin rate-limit lookup failed", ipFails.error?.message, allFails.error?.message);
      return { ok: false, error: "server" };
    }

    const fails = ipFails.count ?? 0;
    if (fails >= MAX_IP_FAILS || (allFails.count ?? 0) >= MAX_GLOBAL_FAILS) return { ok: false, error: "locked" };

    const configuredPasscodes = process.env["ADMIN_PASSCODES"];
    if (!configuredPasscodes?.split(",").some((code) => code.trim().length > 0)) {
      console.error("admin login configuration is missing ADMIN_PASSCODES");
      return { ok: false, error: "server" };
    }

    const match = matchesAdminPasscode(data.passcode, configuredPasscodes);
    const { error: attemptError } = await supabaseAdmin.from("admin_login_attempts").insert({ ip, success: match });
    if (attemptError) {
      console.error("admin login attempt could not be recorded", attemptError.message);
      return { ok: false, error: "server" };
    }
    if (!match) return { ok: false, error: "invalid", remaining: Math.max(0, MAX_IP_FAILS - fails - 1) };

    const { data: users, error: usersError } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) {
      console.error("admin account lookup failed", usersError.message);
      return { ok: false, error: "server" };
    }
    const adminUser = users.users.find((user) => user.email?.toLowerCase() === ADMIN_EMAIL);
    if (!adminUser || !adminUser.email_confirmed_at) {
      console.error("the configured site administrator account is missing or unverified");
      return { ok: false, error: "server" };
    }

    const { data: link, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email: ADMIN_EMAIL,
    });
    const tokenHash = link?.properties?.hashed_token;
    if (linkError || !tokenHash || link.user?.id !== adminUser.id || link.user?.email?.toLowerCase() !== ADMIN_EMAIL) {
      console.error("admin one-time session token generation failed", linkError?.message);
      return { ok: false, error: "server" };
    }

    const { error: roleGrantError } = await supabaseAdmin.from("user_roles").upsert(
      { user_id: adminUser.id, role: "admin" },
      { onConflict: "user_id,role", ignoreDuplicates: true },
    );
    if (roleGrantError) {
      console.error("admin role verification failed", roleGrantError.message);
      return { ok: false, error: "server" };
    }

    return { ok: true, token_hash: tokenHash };
  });

// Admin only: permanently delete a user account.
export const deleteUserAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const email = String((context.claims as { email?: string }).email ?? "").toLowerCase();
    const { data: role, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (email !== ADMIN_EMAIL || roleError || !role) throw new Error("Forbidden");
    if (data.userId === context.userId) throw new Error("لا يمكنك حذف حسابك الحالي");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error("تعذر حذف الحساب");
    return { ok: true };
  });


// Admin-only metadata management for the persistent sign-language video bucket.
export const saveSignVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    key: z.string().trim().min(1).max(300),
    label: z.string().trim().min(1).max(200),
    description: z.string().trim().max(500).optional().default(""),
    lesson: z.string().trim().min(1).max(200).optional().default("عام"),
    page: z.string().trim().min(1).max(200),
    video_path: z.string().trim().min(1).max(500),
    file_name: z.string().trim().min(1).max(255),
    thumbnail_path: z.string().trim().max(500).nullable().optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const email = String((context.claims as { email?: string }).email ?? "").toLowerCase();
    const { data: role, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (email !== ADMIN_EMAIL || roleError || !role) throw new Error("Forbidden");
    if (!data.file_name.toLowerCase().endsWith(".mp4")) throw new Error("يجب رفع فيديو بصيغة MP4");
    const { data: previous } = await context.supabase.from("sign_videos")
      .select("video_path,thumbnail_path").eq("key", data.key).maybeSingle();
    const { error } = await context.supabase.from("sign_videos").upsert({
      ...data,
      thumbnail_path: data.thumbnail_path !== undefined
        ? data.thumbnail_path
        : previous?.thumbnail_path ?? null,
    }, { onConflict: "key" });
    if (error) throw new Error("تعذر حفظ بيانات الفيديو");
    if (previous?.video_path && previous.video_path !== data.video_path) {
      await context.supabase.storage.from("sign-videos").remove([previous.video_path]);
    }
    if (data.thumbnail_path !== undefined && previous?.thumbnail_path && previous.thumbnail_path !== data.thumbnail_path) {
      await context.supabase.storage.from("site-media").remove([previous.thumbnail_path]);
    }
    return { ok: true };
  });

export const deleteSignVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ key: z.string().trim().min(1).max(300) }).parse(d))
  .handler(async ({ data, context }) => {
    const email = String((context.claims as { email?: string }).email ?? "").toLowerCase();
    const { data: role, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (email !== ADMIN_EMAIL || roleError || !role) throw new Error("Forbidden");
    const { data: row, error: readError } = await context.supabase
      .from("sign_videos").select("video_path,thumbnail_path").eq("key", data.key).maybeSingle();
    if (readError) throw new Error("تعذر قراءة بيانات الفيديو");
    if (row?.video_path) {
      const { error: storageError } = await context.supabase.storage.from("sign-videos").remove([row.video_path]);
      if (storageError) throw new Error("تعذر حذف ملف الفيديو من التخزين");
    }
    if (row?.thumbnail_path) {
      const { error: thumbnailError } = await context.supabase.storage.from("site-media").remove([row.thumbnail_path]);
      if (thumbnailError) throw new Error("تعذر حذف صورة الفيديو المصغرة");
    }
    const { error } = await context.supabase.from("sign_videos").delete().eq("key", data.key);
    if (error) throw new Error("تعذر حذف بيانات الفيديو");
    return { ok: true };
  });


// Admin-only directory of Auth accounts. Password hashes and credentials are never returned.
export const listAdminAuthUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = String((context.claims as { email?: string }).email ?? "").toLowerCase();
    const { data: role, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (email !== ADMIN_EMAIL || roleError || !role) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) throw new Error("تعذر تحميل حسابات المستخدمين");
    return (data.users ?? []).map((user) => ({
      id: user.id,
      email: user.email ?? "",
      full_name: String(user.user_metadata?.["full_name"] ?? user.user_metadata?.["name"] ?? ""),
      created_at: user.created_at,
      last_sign_in_at: user.last_sign_in_at ?? null,
    }));
  });
