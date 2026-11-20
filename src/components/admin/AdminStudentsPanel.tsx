import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GraduationCap, Pencil, RefreshCw, Save, Search, Trash2, Users, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { clearStudentProfile, updateStudentProfile } from "@/lib/admin-students.functions";
import { departments, years } from "@/lib/site-data";

type Draft = { full_name: string; department: string; study_year: string };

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

/** How often the list refreshes itself while the panel is open, so new saves appear on their own. */
const AUTO_REFRESH_MS = 30000;

/**
 * Admin only: «بيانات الطلاب» — the details students saved with «حفظ بيانات الطالب» to personalise
 * the timetable. Reading other students' records is allowed to the site administrator only by the
 * database's row-level security; editing and deleting go through admin-only server functions.
 */
export function AdminStudentsPanel() {
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [year, setYear] = useState("");
  const [editing, setEditing] = useState<{ id: string; draft: Draft } | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    if (!silent) setError("");
    const { data, error: loadError } = await supabase
      .from("profiles")
      .select("id,full_name,email,department,study_year,created_at,updated_at")
      .or("department.not.is.null,study_year.not.is.null")
      .order("updated_at", { ascending: false });
    if (loadError) {
      console.error("Student list could not be loaded", loadError);
      if (!silent) setError("تعذر تحميل بيانات الطلاب. تحقق من الاتصال وصلاحية المسؤول ثم اضغط «تحديث».");
    } else {
      setError("");
      setRows(((data ?? []) as StudentRow[]).filter((row) => row.email?.toLowerCase() !== ADMIN_EMAIL));
    }
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    // New saves show up on their own: every 30 seconds while the page is in view, and on coming back to it.
    const refresh = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    const timer = window.setInterval(refresh, AUTO_REFRESH_MS);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  function startEdit(row: StudentRow) {
    setNotice(null);
    setEditing({
      id: row.id,
      draft: {
        full_name: row.full_name,
        department: departments.some((d) => d.slug === row.department) ? row.department ?? "" : "",
        study_year: row.study_year !== null && years[Number(row.study_year)] !== undefined ? row.study_year : "",
      },
    });
  }

  async function saveEdit() {
    if (!editing || savingRef.current) return;
    const name = editing.draft.full_name.trim();
    if (!name) return setNotice({ tone: "error", text: "اكتب اسم الطالب بالكامل." });
    savingRef.current = true;
    setSaving(true);
    setNotice(null);
    try {
      await updateStudentProfile({ data: { id: editing.id, full_name: name, department: editing.draft.department || null, study_year: editing.draft.study_year || null } });
      setEditing(null);
      await load(true);
      setNotice({ tone: "success", text: `تم حفظ تعديل بيانات «${name}».` });
    } catch (saveError) {
      console.error("Student update failed", saveError);
      setNotice({ tone: "error", text: "تعذر حفظ التعديل. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function remove(row: StudentRow) {
    if (savingRef.current) return;
    const name = row.full_name || "هذا الطالب";
    if (!window.confirm(`حذف بيانات «${name}» المحفوظة (القسم والفرقة الدراسية)؟\nيبقى حساب الطالب كما هو، ويمكنه حفظ بياناته من جديد.`)) return;
    savingRef.current = true;
    setSaving(true);
    setNotice(null);
    try {
      await clearStudentProfile({ data: { id: row.id } });
      if (editing?.id === row.id) setEditing(null);
      await load(true);
      setNotice({ tone: "success", text: `تم حذف بيانات «${name}» المحفوظة.` });
    } catch (removeError) {
      console.error("Student data delete failed", removeError);
      setNotice({ tone: "error", text: "تعذر حذف البيانات. تحقق من الاتصال وصلاحية المسؤول ثم حاول مرة أخرى." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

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
          <p className="flex items-center gap-2 text-sm font-semibold text-gold"><GraduationCap className="size-4" /> للمسؤول فقط</p>
          <h2 id="admin-students-title" className="mt-1 text-2xl font-bold text-foreground">بيانات الطلاب</h2>
          <p className="mt-1 text-sm text-muted-foreground">الطلاب الذين حفظوا بياناتهم من نموذج «بيانات الطالب لتخصيص الجدول الدراسي» في حساب الطالب. تظهر البيانات الجديدة هنا تلقائيًا، ولا يراها أي طالب آخر.</p>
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
      {notice && <p role={notice.tone === "error" ? "alert" : "status"} className={notice.tone === "error" ? "rounded-lg bg-destructive/10 p-3 text-sm font-semibold text-destructive" : "rounded-lg bg-success/10 p-3 text-sm font-semibold text-success"}>{notice.text}</p>}

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[760px] text-right text-sm">
          <caption className="sr-only">الطلاب الذين حفظوا بيانات تخصيص الجدول الدراسي</caption>
          <thead className="bg-muted text-foreground">
            <tr><th className="p-3">اسم الطالب</th><th className="p-3">القسم</th><th className="p-3">الفرقة الدراسية</th><th className="p-3">تاريخ حفظ البيانات</th><th className="p-3">إجراءات</th></tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">{loading ? "جارٍ تحميل بيانات الطلاب..." : rows.length === 0 ? "لم يحفظ أي طالب بياناته بعد." : "لا يوجد طلاب مطابقون للبحث أو الفلاتر."}</td></tr>
            ) : (
              shown.map((row) => {
                const edit = editing?.id === row.id ? editing : null;
                if (edit) {
                  const setDraft = (patch: Partial<Draft>) => setEditing({ ...edit, draft: { ...edit.draft, ...patch } });
                  return (
                    <tr key={row.id} className="border-t border-border bg-primary/5 text-foreground">
                      <td className="p-3">
                        <input value={edit.draft.full_name} onChange={(event) => setDraft({ full_name: event.target.value })} maxLength={200} aria-label="اسم الطالب بالكامل" className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm" />
                        {row.email && <span className="mt-1 block text-xs text-muted-foreground" dir="ltr">{row.email}</span>}
                      </td>
                      <td className="p-3">
                        <select value={edit.draft.department} onChange={(event) => setDraft({ department: event.target.value })} aria-label="القسم" className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm">
                          <option value="">بدون قسم</option>
                          {departments.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
                        </select>
                      </td>
                      <td className="p-3">
                        <select value={edit.draft.study_year} onChange={(event) => setDraft({ study_year: event.target.value })} aria-label="الفرقة الدراسية" className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm">
                          <option value="">بدون فرقة</option>
                          {years.map((name, index) => <option key={name} value={String(index)}>{name}</option>)}
                        </select>
                      </td>
                      <td className="whitespace-nowrap p-3">{formatDate(row.updated_at)}</td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => void saveEdit()} disabled={saving} className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-bold text-primary-foreground disabled:opacity-50"><Save className="size-3.5" /> {saving ? "جارٍ الحفظ..." : "حفظ"}</button>
                          <button type="button" onClick={() => setEditing(null)} disabled={saving} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"><X className="size-3.5" /> إلغاء</button>
                        </div>
                      </td>
                    </tr>
                  );
                }
                return (
                  <tr key={row.id} className="border-t border-border text-foreground">
                    <td className="p-3">
                      <span className="block font-semibold">{row.full_name || "بدون اسم"}</span>
                      {row.email && <span className="block text-xs text-muted-foreground" dir="ltr">{row.email}</span>}
                    </td>
                    <td className="p-3">{departmentName(row.department)}</td>
                    <td className="p-3">{yearName(row.study_year)}</td>
                    <td className="whitespace-nowrap p-3">{formatDate(row.updated_at)}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => startEdit(row)} disabled={saving} aria-label={`تعديل بيانات ${row.full_name || "الطالب"}`} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"><Pencil className="size-3.5" /> تعديل</button>
                        <button type="button" onClick={() => void remove(row)} disabled={saving} aria-label={`حذف بيانات ${row.full_name || "الطالب"}`} className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 px-2.5 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/5 disabled:opacity-50"><Trash2 className="size-3.5" /> حذف</button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">تاريخ حفظ البيانات هو آخر مرة حُفظت فيها البيانات. «حذف» يحذف القسم والفرقة المحفوظين فقط، ويبقى حساب الطالب كما هو.</p>
    </section>
  );
}
