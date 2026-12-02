import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { ADMIN_EMAIL } from "@/lib/admin-session";
import { departments, years } from "@/lib/site-data";

type AuthContext = { claims: unknown; userId: string; supabase: SupabaseClient<Database> };

// The student's own record can only be changed by the student (row-level security), so the site
// administrator's changes are made here on the server, after checking the caller is that administrator.
async function assertSiteAdmin(context: AuthContext) {
  const email = String((context.claims as { email?: string }).email ?? "").toLowerCase();
  const { data: role, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "admin").maybeSingle();
  if (email !== ADMIN_EMAIL || error || !role) throw new Error("Forbidden");
}

const departmentSlugs = departments.map((item) => item.slug) as [string, ...string[]];
const yearValues = years.map((_, index) => String(index)) as [string, ...string[]];

// Admin only: correct a student's saved details (name, department, year).
export const updateStudentProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z.object({
      id: z.string().uuid(),
      full_name: z.string().trim().min(1).max(200),
      department: z.enum(departmentSlugs).nullable(),
      study_year: z.enum(yearValues).nullable(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertSiteAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: updated, error } = await supabaseAdmin
      .from("profiles")
      .update({ full_name: data.full_name, department: data.department, study_year: data.study_year })
      .eq("id", data.id)
      .select("id")
      .maybeSingle();
    if (error || !updated) throw new Error("تعذر حفظ بيانات الطالب");
    return { ok: true };
  });

// Admin only: delete the details a student saved for the timetable (department and year).
// The student's account and sign-in stay as they are; the student can save new details later.
export const clearStudentProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertSiteAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: updated, error } = await supabaseAdmin
      .from("profiles")
      .update({ department: null, study_year: null })
      .eq("id", data.id)
      .select("id")
      .maybeSingle();
    if (error || !updated) throw new Error("تعذر حذف بيانات الطالب");
    return { ok: true };
  });

// Admin only: the student code / university number. A student saves it once; after that only the
// site administrator changes it (the database keeps the saved code when the student tries).
export const updateStudentCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) =>
    z.object({
      id: z.string().uuid(),
      student_code: z.string().trim().max(40).nullable(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertSiteAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // student_code is not in the generated types yet (Lovable regenerates them).
    const profiles = (supabaseAdmin as unknown as SupabaseClient).from("profiles");
    const { data: updated, error } = await profiles
      .update({ student_code: data.student_code || null })
      .eq("id", data.id)
      .select("id,student_code")
      .maybeSingle();
    if (error || !updated) throw new Error("تعذر حفظ الكود الجامعي");
    return { ok: true, student_code: (updated as { student_code: string | null }).student_code };
  });
