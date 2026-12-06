import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { ADMIN_EMAIL, matchesAdminPasscode, openAdminSession } from "@/lib/admin-session";
import { supabasePublishableKey, supabaseUrl } from "@/lib/server-env";

const MAX_IP_FAILS = 5;
const MAX_GLOBAL_FAILS = 40;
const WINDOW_MS = 15 * 60 * 1000;

export type AdminLoginResult =
  | { ok: true; access_token: string; refresh_token: string }
  | { ok: false; error: "invalid" | "locked" | "server"; remaining?: number };

// Public endpoint: verifies the admin passcode on the server (stored as a secret, never in the
// browser), rate-limits wrong attempts, then returns a real session for the single admin account.
export const adminLogin = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ passcode: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }): Promise<AdminLoginResult> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Only the edge-set client address is trusted; caller-supplied forwarding headers are ignored.
    const ip = (getRequestHeader("cf-connecting-ip") || "unknown").trim().slice(0, 64);
    const since = new Date(Date.now() - WINDOW_MS).toISOString();
    const [ipFails, allFails] = await Promise.all([
      supabaseAdmin.from("admin_login_attempts").select("id", { count: "exact", head: true }).eq("ip", ip).eq("success", false).gte("created_at", since),
      supabaseAdmin.from("admin_login_attempts").select("id", { count: "exact", head: true }).eq("success", false).gte("created_at", since),
    ]);
    const fails = ipFails.count ?? 0;
    if (fails >= MAX_IP_FAILS || (allFails.count ?? 0) >= MAX_GLOBAL_FAILS) return { ok: false, error: "invalid" }; // same answer as a wrong passcode: lockout state stays private

    const match = matchesAdminPasscode(data.passcode, process.env["ADMIN_PASSCODES"]);
    await supabaseAdmin.from("admin_login_attempts").insert({ ip, success: match });
    if (!match) return { ok: false, error: "invalid" };

    // Open the admin session with a single-use token (see openAdminSession): a server-side password
    // sign-in is rejected while CAPTCHA protection is enabled in Supabase Auth.
    const url = supabaseUrl();
    const key = supabasePublishableKey();
    if (!url || !key) {
      console.error("admin login: SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY is not configured on the server");
      return { ok: false, error: "server" };
    }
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

    const opened = await openAdminSession(supabaseAdmin.auth.admin, anon.auth);
    if (!opened.session) {
      console.error("admin login:", opened.reason);
      return { ok: false, error: "server" };
    }
    const session = opened.session;
    const { error: roleGrantError } = await supabaseAdmin.from("user_roles").upsert(
      { user_id: session.user.id, role: "admin" },
      { onConflict: "user_id,role", ignoreDuplicates: true },
    );
    if (roleGrantError) {
      console.error("admin role provisioning failed", roleGrantError.message);
      return { ok: false, error: "server" };
    }
    return { ok: true, access_token: session.access_token, refresh_token: session.refresh_token };
  });

// One stored video file can be linked to several places (a library video linked to many page
// elements), so a file is removed from storage only when no other sign_videos row still uses it.
async function isFileShared(db: SupabaseClient<Database>, column: "video_path" | "thumbnail_path", path: string, exceptKey: string) {
  const { count, error } = await db.from("sign_videos").select("key", { count: "exact", head: true }).eq(column, path).neq("key", exceptKey);
  return Boolean(error) || (count ?? 0) > 0; // when unsure, keep the file
}

// Admin only: permanently delete a user account.
export const deleteUserAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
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
  .validator((d: unknown) => z.object({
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
    const fileName = data.file_name.toLowerCase();
    if (!fileName.endsWith(".mp4") && !fileName.endsWith(".webm")) throw new Error("يجب رفع فيديو بصيغة MP4 أو WEBM");
    const { data: previous } = await context.supabase.from("sign_videos")
      .select("video_path,thumbnail_path").eq("key", data.key).maybeSingle();
    const { error } = await context.supabase.from("sign_videos").upsert({
      ...data,
      thumbnail_path: data.thumbnail_path !== undefined
        ? data.thumbnail_path
        : previous?.thumbnail_path ?? null,
    }, { onConflict: "key" });
    if (error) throw new Error("تعذر حفظ بيانات الفيديو");
    if (previous?.video_path && previous.video_path !== data.video_path && !(await isFileShared(context.supabase, "video_path", previous.video_path, data.key))) {
      await context.supabase.storage.from("sign-videos").remove([previous.video_path]);
    }
    if (data.thumbnail_path !== undefined && previous?.thumbnail_path && previous.thumbnail_path !== data.thumbnail_path && !(await isFileShared(context.supabase, "thumbnail_path", previous.thumbnail_path, data.key))) {
      await context.supabase.storage.from("site-media").remove([previous.thumbnail_path]);
    }
    return { ok: true };
  });

export const deleteSignVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ key: z.string().trim().min(1).max(300) }).parse(d))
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
    if (row?.video_path && !(await isFileShared(context.supabase, "video_path", row.video_path, data.key))) {
      const { error: storageError } = await context.supabase.storage.from("sign-videos").remove([row.video_path]);
      if (storageError) throw new Error("تعذر حذف ملف الفيديو من التخزين");
    }
    if (row?.thumbnail_path && !(await isFileShared(context.supabase, "thumbnail_path", row.thumbnail_path, data.key))) {
      const { error: thumbnailError } = await context.supabase.storage.from("site-media").remove([row.thumbnail_path]);
      if (thumbnailError) throw new Error("تعذر حذف صورة الفيديو المصغرة");
    }
    const { error } = await context.supabase.from("sign_videos").delete().eq("key", data.key);
    if (error) throw new Error("تعذر حذف بيانات الفيديو");
    return { ok: true };
  });

// Admin only: the real thumbnail (a frame of the video) for every record that uses this video file.
// Replaces a missing or black thumbnail; the video, its records and its links are unchanged.
export const setVideoThumbnail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({
    video_path: z.string().trim().min(1).max(500),
    thumbnail_path: z.string().trim().regex(/^video-thumbnails\/[0-9a-f-]{36}\.jpg$/),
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
    const { error } = await context.supabase.from("sign_videos").update({ thumbnail_path: data.thumbnail_path }).eq("video_path", data.video_path);
    if (error) throw new Error("تعذر حفظ الصورة المصغرة");
    return { ok: true };
  });

// Admin only: remove a sign-language link from a page element without losing the video. When the
// link is the last place its video is used, the record is moved to the video library instead.
export const unlinkSignVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ key: z.string().trim().min(1).max(300) }).parse(d))
  .handler(async ({ data, context }) => {
    const email = String((context.claims as { email?: string }).email ?? "").toLowerCase();
    const { data: role, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (email !== ADMIN_EMAIL || roleError || !role) throw new Error("Forbidden");
    if (!data.key.startsWith("sign:") && !data.key.startsWith("lecture-video:") && !data.key.startsWith("library-video:") && !data.key.startsWith("library-lecture-video:") && !data.key.startsWith("exam-video:")) throw new Error("يمكن إلغاء ربط فيديوهات الصفحات والعناصر فقط");
    const { data: row, error: readError } = await context.supabase.from("sign_videos").select("video_path").eq("key", data.key).maybeSingle();
    if (readError) throw new Error("تعذر قراءة بيانات الفيديو");
    if (!row) return { ok: true, keptInLibrary: false };
    if (!row.video_path || (await isFileShared(context.supabase, "video_path", row.video_path, data.key))) {
      const { error } = await context.supabase.from("sign_videos").delete().eq("key", data.key);
      if (error) throw new Error("تعذر إلغاء الربط");
      return { ok: true, keptInLibrary: false };
    }
    const { error } = await context.supabase
      .from("sign_videos")
      .update({ key: `sign-library:${crypto.randomUUID()}`, page: "sign-library", lesson: "مكتبة الفيديوهات" })
      .eq("key", data.key);
    if (error) throw new Error("تعذر إلغاء الربط");
    return { ok: true, keptInLibrary: true };
  });


// Admin only («مكتبة فيديوهات الموقع»): show a video in another place of the site. The record keeps
// its file, name and cover; only where it is shown changes. Nothing is overwritten.
export const moveSignVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({
    from: z.string().trim().min(1).max(300),
    to: z.string().trim().min(1).max(300),
    lesson: z.string().trim().min(1).max(200),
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
    if (!/^(sign:|sign-library:)/.test(data.from) || !data.to.startsWith("sign:")) throw new Error("يمكن نقل فيديوهات الصفحات والنصوص فقط");
    if (data.from === data.to) return { ok: true };
    const { data: taken, error: takenError } = await context.supabase.from("sign_videos").select("key").eq("key", data.to).maybeSingle();
    if (takenError) throw new Error("تعذر قراءة بيانات الفيديو");
    if (taken) throw new Error("يوجد فيديو محفوظ بالفعل في هذا المكان. احذفه أو استبدله أولًا.");
    const { data: moved, error } = await context.supabase
      .from("sign_videos")
      .update({ key: data.to, page: "sign-pages", lesson: data.lesson })
      .eq("key", data.from)
      .select("key");
    if (error || !moved?.length) throw new Error("تعذر نقل الفيديو");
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
