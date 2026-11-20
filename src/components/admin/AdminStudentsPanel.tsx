import { useCallback, useEffect, useMemo, useState } from "react";
import { GraduationCap, RefreshCw, Search, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { departments, years } from "@/lib/site-data";

type StudentRow = {
  id: string;
  full_name: string;
  email: string | null;
  department: string | null;
  study_year: string | null;
  created_at: string;
  updated_at: string;
};

const ADMIN_EMAIL = "admin@edusp-portal.app";

const departmentName = (slug: string | null) => (slug ? departments.find((d) => d.slug === slug)?.name ?? slug : "—");
const yearName = (value: string | null) => (value === null || value === "" ? "—" : years[Number(value)] ?? value);
const normalize = (text: string) => text.replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim().toLowerCase();

function formatDate(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("ar-EG", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/**
 * Admin only: students who saved their department and year to personalise the timetable
 * (the «بيانات الطالب لتخصيص الجدول الدراسي» form). Reading other students' profiles is allowed
 * to the site administrator only by the database's row-level security.
 */
export function AdminStudentsPanel() {
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [year, setYear] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: loadError } = await supabase
      .from("profiles")
      .select("id,full_name,email,department,study_year,created_at,updated_at")
      .or("department.not.is.null,study_year.not.is.null")
      .order("updated_at", { ascending: false });
    if (loadError) {
      console.error("Student list could not be loaded", loadError);
      setError("تعذر تحميل بيانات الطلاب. تحقق من الاتصال وصلاحية المسؤول ثم اضغط «تحديث».");
    } else {
      setRows(((data ?? []) as StudentRow[]).filter((row) => row.email?.toLowerCase() !== ADMIN_EMAIL));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const q = normalize(query);
    return rows.filter(
      (row) =>
        (!department || row.department === department) &&
        (!year || row.study_year === year) &&
        (!q || normalize(`${row.full_name} ${row.email ?? ""}`).includes(q)),
    );
  }, [rows, query, department, year]);

  return (
    <section aria-labelledby="admin-students-title" className="space-y-5 rounded-2xl border-2 border-primary/25 bg-card p-5 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-gold"><GraduationCap className="size-4" /> متابعة الطلاب</p>
          <h2 id="admin-students-title" className="mt-1 text-2xl font-bold text-foreground">الطلاب الذين حفظوا بياناتهم لتخصيص الجدول الدراسي</h2>
          <p className="mt-1 text-sm text-muted-foreground">البيانات المحفوظة من نموذج «بيانات الطالب لتخصيص الجدول الدراسي» في حساب الطالب.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50">
          <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} /> تحديث
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-xl bg-muted p-4">
          <Users className="size-8 text-primary" aria-hidden="true" />
          <div>
            <p className="text-sm text-muted-foreground">عدد الطلاب المسجلين</p>
            <p className="text-2xl font-bold text-foreground" data-testid="students-total">{rows.length}</p>
          </div>
        </div>
        <div className="rounded-xl bg-muted p-4">
          <p className="text-sm text-muted-foreground">النتائج المطابقة للبحث والفلاتر</p>
          <p className="text-2xl font-bold text-foreground" data-testid="students-shown">{shown.length}</p>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_200px_170px]">
        <label className="relative">
          <span className="sr-only">البحث عن طالب</span>
          <Search className="absolute right-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث باسم الطالب أو بريده..." className="h-10 w-full rounded-lg border border-input bg-background pr-9 pl-3 text-sm text-foreground" />
        </label>
        <select value={department} onChange={(event) => setDepartment(event.target.value)} aria-label="فلترة حسب القسم" className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground">
          <option value="">كل الأقسام</option>
          {departments.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
        </select>
        <select value={year} onChange={(event) => setYear(event.target.value)} aria-label="فلترة حسب الفرقة الدراسية" className="h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground">
          <option value="">كل الفرق</option>
          {years.map((name, index) => <option key={name} value={String(index)}>{name}</option>)}
        </select>
      </div>

      {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm font-semibold text-destructive">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[620px] text-right text-sm">
          <caption className="sr-only">الطلاب الذين حفظوا بيانات تخصيص الجدول الدراسي</caption>
          <thead className="bg-muted text-foreground">
            <tr><th className="p-3">اسم الطالب</th><th className="p-3">القسم</th><th className="p-3">الفرقة الدراسية</th><th className="p-3">تاريخ حفظ البيانات</th></tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">{loading ? "جارٍ تحميل بيانات الطلاب..." : rows.length === 0 ? "لم يحفظ أي طالب بياناته بعد." : "لا يوجد طلاب مطابقون للبحث أو الفلاتر."}</td></tr>
            ) : (
              shown.map((row) => (
                <tr key={row.id} className="border-t border-border text-foreground">
                  <td className="p-3">
                    <span className="block font-semibold">{row.full_name || "بدون اسم"}</span>
                    {row.email && <span className="block text-xs text-muted-foreground" dir="ltr">{row.email}</span>}
                  </td>
                  <td className="p-3">{departmentName(row.department)}</td>
                  <td className="p-3">{yearName(row.study_year)}</td>
                  <td className="whitespace-nowrap p-3">{formatDate(row.updated_at)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">تاريخ حفظ البيانات هو آخر مرة حفظ فيها الطالب بياناته.</p>
    </section>
  );
}
