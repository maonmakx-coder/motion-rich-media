import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isSiteAdmin } from "@/hooks/use-site-admin";
import { departments, years } from "@/lib/site-data";

/**
 * Whose timetable and library the page shows.
 * - signed-out: visitors (and guest sessions) see a sign-in message, no content.
 * - admin: the site administrator sees every department and year.
 * - needs-profile: a student without a saved department or year chooses them once.
 * - ready: a student sees only their own department and year.
 * The database enforces the same rule (RLS), so changing the page's address shows nothing more.
 */
export type StudentScope =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "admin"; userId: string }
  | { state: "needs-profile"; userId: string; department: string; studyYear: string }
  | { state: "ready"; userId: string; department: string; studyYear: string };

export const isDepartmentSlug = (value: string | null | undefined): value is string =>
  Boolean(value && departments.some((item) => item.slug === value));
export const isStudyYear = (value: string | null | undefined): value is string =>
  Boolean(value && /^[0-3]$/.test(value));

export const departmentName = (slug: string) => departments.find((item) => item.slug === slug)?.name ?? "";
export const studyYearLabel = (year: string) => years[Number(year)] ?? "";

export async function loadStudentScope(): Promise<StudentScope> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user || (user as { is_anonymous?: boolean }).is_anonymous) return { state: "signed-out" };
  if (await isSiteAdmin()) return { state: "admin", userId: user.id };
  const { data: profile } = await supabase.from("profiles").select("department,study_year").eq("id", user.id).maybeSingle();
  const department = isDepartmentSlug(profile?.department) ? profile.department : "";
  const studyYear = isStudyYear(profile?.study_year) ? profile.study_year : "";
  if (!department || !studyYear) return { state: "needs-profile", userId: user.id, department, studyYear };
  return { state: "ready", userId: user.id, department, studyYear };
}

export function useStudentScope() {
  const [scope, setScope] = useState<StudentScope>({ state: "loading" });
  const reload = useCallback(async () => {
    try {
      setScope(await loadStudentScope());
    } catch (error) {
      console.error("Student scope could not be loaded", error);
      setScope({ state: "signed-out" });
    }
  }, []);
  useEffect(() => {
    void reload();
    const listener = typeof supabase.auth?.onAuthStateChange === "function"
      ? supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") void reload();
      })
      : null;
    return () => listener?.data.subscription.unsubscribe();
  }, [reload]);
  return { scope, reload };
}

/**
 * Saves the department and year the first time. The database keeps the first saved values;
 * after that only the college administration can change them.
 */
export async function saveStudyScope(userId: string, department: string, studyYear: string) {
  if (!isDepartmentSlug(department) || !isStudyYear(studyYear)) throw new Error("invalid scope");
  const { data, error } = await supabase
    .from("profiles")
    .update({ department, study_year: studyYear })
    .eq("id", userId)
    .select("department,study_year")
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    const { error: insertError } = await supabase.from("profiles").insert({ id: userId, department, study_year: studyYear });
    if (insertError) throw insertError;
  }
}
