import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { BookOpen, ClipboardList, Plus, RefreshCw, Save, Search, Trash2 } from "lucide-react";
import { departments, years } from "@/lib/site-data";
import {
  COURSE_COLUMNS,
  SETTINGS_COLUMNS,
  buildStudentRegistrationRows,
  filterRegistrationRows,
  formatDateTime,
  formatHours,
  normalizeCourse,
  registrationDb,
  registrationStats,
  registrationWindowState,
  windowStateLabel,
  type Course,
  type RawCourse,
  type CourseRegistration,
  type RegistrationFilter,
  type RegistrationSettings,
} from "@/lib/course-registration";

const ADMIN_EMAIL = "admin@edusp-portal.app";
const AUTO_REFRESH_MS = 30000;

const departmentName = (slug: string | null) => (slug ? departments.find((d) => d.slug === slug)?.name ?? slug : "كل الأقسام");
const yearName = (value: string | number | null) => (value === null || value === "" ? "كل الفرق" : years[Number(value)] ?? String(value));
const normalize = (text: string) => text.replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim().toLowerCase();

/** ISO time → value for <input type="datetime-local"> in the viewer's local time, and back. */
function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);

const FILTERS: Array<{ id: RegistrationFilter; label: string }> = [
  { id: "all", label: "كل الطلاب" },
  { id: "registered", label: "تم التسجيل" },
  { id: "not-registered", label: "لم يسجل بعد" },
];

type ProfileRow = { id: string; full_name: string; email: string | null; student_code: string | null; department: string | null; study_year: string | null };
type CourseDraft = { name: string; code: string; credit_hours: string; dept_slug: string; year_index: string };
const emptyCourseDraft: CourseDraft = { name: "", code: "", credit_hours: "3", dept_slug: "", year_index: "" };

/**
 * Admin only: «متابعة تسجيل المواد». Lists every student with their registration status, the number of
 * registered courses and the last save time; filters registered / not registered; manages the course
 * list and the registration window. Reading other students' rows is allowed to the site administrator
 * only, by the database's row-level security.
 */
export function CourseRegistrationTrackingPanel() {
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [registrations, setRegistrations] = useState<CourseRegistration[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [settings, setSettings] = useState<RegistrationSettings | null>(null);
  const [windowDraft, setWindowDraft] = useState({ is_open: true, opens_at: "", closes_at: "", note: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<RegistrationFilter>("all");
  const [query, setQuery] = useState("");
  const [courseDraft, setCourseDraft] = useState<CourseDraft>(emptyCourseDraft);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const [profilesResult, registrationsResult, coursesResult, settingsResult] = await Promise.all([
      registrationDb.from("profiles").select("id,full_name,email,student_code,department,study_year").order("full_name"),
      registrationDb.from("course_registrations").select("user_id,course_ids,created_at,updated_at"),
      registrationDb.from("course_catalog").select(COURSE_COLUMNS).order("sort_order").order("name"),
      registrationDb.from("course_registration_settings").select(SETTINGS_COLUMNS).maybeSingle(),
    ]);
    const failed = profilesResult.error ?? registrationsResult.error ?? coursesResult.error ?? settingsResult.error;
    if (failed) {
      console.error("Course registration tracking could not be loaded", failed);
      if (!silent) setError("تعذر تحميل بيانات تسجيل المواد. تحقق من الاتصال وصلاحية المسؤول ثم اضغط «تحديث».");
    } else {
      setError("");
      setProfiles((profilesResult.data ?? []) as ProfileRow[]);
      setRegistrations((registrationsResult.data ?? []) as CourseRegistration[]);
      setCourses(((coursesResult.data ?? []) as RawCourse[]).map(normalizeCourse));
      const loadedSettings = (settingsResult.data as RegistrationSettings | null) ?? null;
      setSettings(loadedSettings);
      if (!silent && loadedSettings) {
        setWindowDraft({ is_open: loadedSettings.is_open, opens_at: toLocalInput(loadedSettings.opens_at), closes_at: toLocalInput(loadedSettings.closes_at), note: loadedSettings.note });
      }
    }
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    const timer = window.setInterval(refresh, AUTO_REFRESH_MS);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);

  const rows = useMemo(() => buildStudentRegistrationRows(profiles, registrations, courses, ADMIN_EMAIL), [profiles, registrations, courses]);
  const stats = registrationStats(rows);
  const visibleRows = useMemo(() => {
    const term = normalize(query);
    return filterRegistrationRows(rows, filter)
      .filter((row) => !term || normalize(`${row.full_name} ${row.email ?? ""} ${row.student_code ?? ""}`).includes(term))
      .sort((a, b) => Number(b.registered) - Number(a.registered) || (b.savedAt ?? "").localeCompare(a.savedAt ?? "") || a.full_name.localeCompare(b.full_name, "ar"));
  }, [rows, filter, query]);
  const courseNames = useMemo(() => new Map(courses.map((course) => [course.id, course.name])), [courses]);
  const registrationsByUser = useMemo(() => new Map(registrations.map((item) => [item.user_id, item])), [registrations]);
  const windowState = registrationWindowState(settings);

  async function run(action: () => Promise<void>, success: string, failure: string) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await action();
      setNotice({ tone: "success", text: success });
      await load(true);
    } catch (actionError) {
      console.error(failure, actionError);
      setNotice({ tone: "error", text: failure });
    } finally {
      setBusy(false);
    }
  }

  function addCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const hours = Number(courseDraft.credit_hours);
    if (!courseDraft.name.trim() || !Number.isFinite(hours) || hours < 0 || hours > 30) {
      setNotice({ tone: "error", text: "اكتب اسم المادة وعدد ساعات صحيحًا (من 0 إلى 30)." });
      return;
    }
    void run(
      async () => {
        const { error: insertError } = await registrationDb.from("course_catalog").insert({
          name: courseDraft.name.trim(),
          code: courseDraft.code.trim(),
          credit_hours: hours,
          dept_slug: courseDraft.dept_slug || null,
          year_index: courseDraft.year_index === "" ? null : Number(courseDraft.year_index),
          sort_order: courses.length,
        });
        if (insertError) throw insertError;
        setCourseDraft(emptyCourseDraft);
      },
      "تمت إضافة المادة.",
      "تعذر إضافة المادة.",
    );
  }

  function deleteCourse(course: Course) {
    if (!window.confirm(`حذف مادة «${course.name}» من قائمة المواد؟ لن تُحتسب بعد ذلك في تسجيلات الطلاب.`)) return;
    void run(
      async () => {
        const { error: deleteError } = await registrationDb.from("course_catalog").delete().eq("id", course.id);
        if (deleteError) throw deleteError;
      },
      "تم حذف المادة.",
      "تعذر حذف المادة.",
    );
  }

  function saveWindow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (windowDraft.opens_at && windowDraft.closes_at && new Date(windowDraft.opens_at) > new Date(windowDraft.closes_at)) {
      setNotice({ tone: "error", text: "موعد البداية يجب أن يكون قبل موعد النهاية." });
      return;
    }
    void run(
      async () => {
        const { error: updateError } = await registrationDb
          .from("course_registration_settings")
          .update({ is_open: windowDraft.is_open, opens_at: fromLocalInput(windowDraft.opens_at), closes_at: fromLocalInput(windowDraft.closes_at), note: windowDraft.note.trim() })
          .eq("id", true);
        if (updateError) throw updateError;
      },
      "تم حفظ موعد التسجيل.",
      "تعذر حفظ موعد التسجيل.",
    );
  }

  const statusBadge = (registered: boolean) => (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${registered ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
      <span aria-hidden="true">{registered ? "🟢" : "🔴"}</span> {registered ? "تم التسجيل" : "لم يسجل بعد"}
    </span>
  );
  const registeredList = (userId: string) => {
    const ids = registrationsByUser.get(userId)?.course_ids ?? [];
    const names = ids.map((id) => courseNames.get(id)).filter(Boolean);
    return names.length ? names.join("، ") : "";
  };

  return (
    <section id="course-registration-tracking" className="scroll-mt-28 space-y-5 rounded-2xl border border-border bg-card p-5 shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><ClipboardList className="size-7" aria-hidden="true" /></span>
          <div>
            <h2 className="text-xl font-bold text-foreground">متابعة تسجيل المواد</h2>
            <p className="text-sm text-muted-foreground">تسجيلات الطلاب المحفوظة في قاعدة البيانات · {windowStateLabel(windowState)}</p>
          </div>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50">
          <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} aria-hidden="true" /> تحديث
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl bg-muted p-4"><p className="text-sm text-muted-foreground">إجمالي الطلاب</p><p className="mt-1 text-2xl font-bold text-foreground" data-stat="total">{stats.total.toLocaleString("ar-EG")}</p></div>
        <div className="rounded-xl bg-success/10 p-4"><p className="text-sm text-muted-foreground">سجّلوا</p><p className="mt-1 text-2xl font-bold text-success" data-stat="registered">{stats.registered.toLocaleString("ar-EG")}</p></div>
        <div className="rounded-xl bg-destructive/10 p-4"><p className="text-sm text-muted-foreground">لم يسجلوا</p><p className="mt-1 text-2xl font-bold text-destructive" data-stat="not-registered">{stats.notRegistered.toLocaleString("ar-EG")}</p></div>
        <div className="rounded-xl bg-primary/10 p-4"><p className="text-sm text-muted-foreground">نسبة التسجيل</p><p className="mt-1 text-2xl font-bold text-primary" data-stat="rate">{stats.rate.toLocaleString("ar-EG")}٪</p></div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-2" role="group" aria-label="فلتر حالة التسجيل">
          {FILTERS.map((item) => (
            <button key={item.id} type="button" onClick={() => setFilter(item.id)} aria-pressed={filter === item.id} className={filter === item.id ? "min-h-10 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground" : "min-h-10 rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-muted"}>
              {item.label}
            </button>
          ))}
        </div>
        <label className="relative flex-1">
          <span className="sr-only">البحث عن طالب</span>
          <Search className="absolute right-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث بالاسم أو البريد أو الرقم الجامعي..." className="h-10 w-full rounded-lg border border-input bg-background pr-9 pl-3 text-sm text-foreground" />
        </label>
      </div>

      {error && <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">{error}</p>}
      {loading ? (
        <p role="status" className="text-muted-foreground">جارٍ تحميل التسجيلات...</p>
      ) : visibleRows.length === 0 ? (
        <p className="rounded-xl bg-muted p-5 text-muted-foreground">لا يوجد طلاب مطابقون لهذا الفلتر.</p>
      ) : (
        <>
          {/* Phones: one card per student. */}
          <ul className="space-y-3 md:hidden">
            {visibleRows.map((row) => (
              <li key={row.id} className="space-y-2 rounded-xl border border-border p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-foreground">{row.full_name || "—"}</p>
                    <p className="break-all text-xs text-muted-foreground">{row.email ?? ""}</p>
                  </div>
                  {statusBadge(row.registered)}
                </div>
                <p className="text-sm text-muted-foreground">الكود: {row.student_code || "—"} · المواد المسجلة: {row.registeredCourses.toLocaleString("ar-EG")}</p>
                <p className="text-sm text-muted-foreground">آخر حفظ: {formatDateTime(row.savedAt)}</p>
                {row.registered && <p className="text-xs text-muted-foreground">المواد: {registeredList(row.id)}</p>}
              </li>
            ))}
          </ul>
          {/* Larger screens: table. */}
          <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
            <table className="w-full text-right text-sm">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="p-3 font-semibold">اسم الطالب</th>
                  <th className="p-3 font-semibold">الكود / الرقم الجامعي</th>
                  <th className="p-3 font-semibold">حالة التسجيل</th>
                  <th className="p-3 font-semibold">عدد المواد المسجلة</th>
                  <th className="p-3 font-semibold">آخر حفظ للتسجيل</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.id} className="border-t border-border align-top">
                    <td className="p-3">
                      <p className="font-bold text-foreground">{row.full_name || "—"}</p>
                      <p className="text-xs text-muted-foreground">{row.email ?? ""}</p>
                      {row.registered && <p className="mt-1 max-w-xs text-xs text-muted-foreground">المواد: {registeredList(row.id)}</p>}
                    </td>
                    <td className="p-3 text-foreground">{row.student_code || "—"}</td>
                    <td className="p-3">{statusBadge(row.registered)}</td>
                    <td className="p-3 text-foreground">{row.registeredCourses.toLocaleString("ar-EG")}</td>
                    <td className="p-3 text-foreground">{formatDateTime(row.savedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {notice && <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-xl border p-3 text-sm font-semibold ${notice.tone === "success" ? "border-success/40 bg-success/10 text-success" : "border-destructive/40 bg-destructive/5 text-destructive"}`}>{notice.text}</p>}

      <details className="rounded-xl border border-border p-4">
        <summary className="cursor-pointer font-bold text-foreground">موعد التسجيل (فتح / إغلاق باب التسجيل)</summary>
        <form onSubmit={saveWindow} className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="flex items-center gap-3 text-sm font-semibold text-foreground md:col-span-2">
            <input type="checkbox" checked={windowDraft.is_open} onChange={(event) => setWindowDraft((d) => ({ ...d, is_open: event.target.checked }))} className="size-5" />
            باب التسجيل مفتوح (يستطيع الطلاب الحفظ والتعديل)
          </label>
          <label className="space-y-1 text-sm text-foreground">بداية التسجيل (اختياري)
            <input type="datetime-local" value={windowDraft.opens_at} onChange={(event) => setWindowDraft((d) => ({ ...d, opens_at: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
          </label>
          <label className="space-y-1 text-sm text-foreground">نهاية التسجيل (اختياري)
            <input type="datetime-local" value={windowDraft.closes_at} min={windowDraft.opens_at || undefined} onChange={(event) => setWindowDraft((d) => ({ ...d, closes_at: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3" />
          </label>
          <label className="space-y-1 text-sm text-foreground md:col-span-2">ملاحظة تظهر للطلاب (اختياري)
            <textarea value={windowDraft.note} onChange={(event) => setWindowDraft((d) => ({ ...d, note: event.target.value }))} maxLength={1000} rows={2} className="w-full rounded-lg border border-input bg-background p-3" />
          </label>
          <button disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50 md:col-span-2"><Save className="size-4" aria-hidden="true" /> حفظ موعد التسجيل</button>
        </form>
      </details>

      <details className="rounded-xl border border-border p-4">
        <summary className="cursor-pointer font-bold text-foreground">قائمة المواد ({courses.length.toLocaleString("ar-EG")})</summary>
        <form onSubmit={addCourse} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <label className="space-y-1 text-sm text-foreground lg:col-span-2">اسم المادة
            <input value={courseDraft.name} onChange={(event) => setCourseDraft((d) => ({ ...d, name: event.target.value }))} maxLength={200} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
          </label>
          <label className="space-y-1 text-sm text-foreground">كود المادة
            <input value={courseDraft.code} onChange={(event) => setCourseDraft((d) => ({ ...d, code: event.target.value }))} maxLength={40} dir="ltr" className="h-11 w-full rounded-lg border border-input bg-background px-3" />
          </label>
          <label className="space-y-1 text-sm text-foreground">عدد الساعات
            <input type="number" min={0} max={30} step={0.5} value={courseDraft.credit_hours} onChange={(event) => setCourseDraft((d) => ({ ...d, credit_hours: event.target.value }))} required className="h-11 w-full rounded-lg border border-input bg-background px-3" />
          </label>
          <label className="space-y-1 text-sm text-foreground">القسم
            <select value={courseDraft.dept_slug} onChange={(event) => setCourseDraft((d) => ({ ...d, dept_slug: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
              <option value="">كل الأقسام</option>
              {departments.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm text-foreground">الفرقة
            <select value={courseDraft.year_index} onChange={(event) => setCourseDraft((d) => ({ ...d, year_index: event.target.value }))} className="h-11 w-full rounded-lg border border-input bg-background px-3">
              <option value="">كل الفرق</option>
              {years.map((item, index) => <option key={item} value={String(index)}>{item}</option>)}
            </select>
          </label>
          <button disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground disabled:opacity-50 sm:col-span-2 lg:col-span-6"><Plus className="size-4" aria-hidden="true" /> إضافة مادة</button>
        </form>
        {courses.length === 0 ? (
          <p className="mt-4 rounded-xl bg-muted p-4 text-sm text-muted-foreground">لا توجد مواد بعد. أضف المواد ليختار منها الطلاب.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
            {courses.map((course) => (
              <li key={course.id} className="flex flex-wrap items-center gap-3 p-3">
                <BookOpen className="size-5 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-foreground">{course.name}{course.code && <span className="ms-2 text-xs text-muted-foreground" dir="ltr">{course.code}</span>}</p>
                  <p className="text-xs text-muted-foreground">{formatHours(course.credit_hours)} ساعات · {departmentName(course.dept_slug)} · {yearName(course.year_index)}</p>
                </div>
                <button type="button" onClick={() => deleteCourse(course)} disabled={busy} aria-label={`حذف ${course.name}`} className="grid size-10 place-items-center rounded-lg border border-destructive/40 text-destructive hover:bg-destructive/5 disabled:opacity-50"><Trash2 className="size-4" aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}
