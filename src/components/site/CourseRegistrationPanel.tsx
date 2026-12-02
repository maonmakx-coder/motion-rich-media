import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import type { Session } from "@supabase/supabase-js";
import { BadgeCheck, CalendarCheck, CheckCircle2, CircleDashed, ClipboardCheck, ListChecks, LockKeyhole, LogIn, Save, UnlockKeyhole, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { departments, years } from "@/lib/site-data";
import {
  COURSE_COLUMNS,
  REGISTRATION_COLUMNS,
  SAVE_SUCCESS_MESSAGE,
  SETTINGS_COLUMNS,
  STUDENT_CODE_MIN,
  canChangeRegistration,
  validStudentCode,
  coursesForStudent,
  formatDateTime,
  coursesCountLabel,
  formatHours,
  formatSaveDate,
  formatSaveTime,
  normalizeCourse,
  savedCourses,
  registrationDb,
  registrationWindowState,
  windowStateLabel,
  type Course,
  type RawCourse,
  type CourseRegistration,
  type RegistrationSettings,
} from "@/lib/course-registration";

const ADMIN_EMAIL = "admin@edusp-portal.app";

type Profile = { full_name: string; email: string | null; department: string | null; study_year: string | null; student_code: string | null };
type Notice = { tone: "success" | "error" | "info"; text: string };

const departmentName = (slug: string | null) => (slug ? departments.find((d) => d.slug === slug)?.name ?? slug : "");
const yearName = (value: string | null) => (value === null || value === "" ? "" : years[Number(value)] ?? value);

/**
 * «موعد التسجيل» and «قائمة المواد / تسجيل المواد» on the course registration page.
 * The registration is tied to the signed-in student's account: the student's id is the row key,
 * and the database only lets the student read or change their own row (row-level security).
 */
export function CourseRegistrationPanel() {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [settings, setSettings] = useState<RegistrationSettings | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [settingsFailed, setSettingsFailed] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [registration, setRegistration] = useState<CourseRegistration | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [studentCode, setStudentCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [codeState, setCodeState] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const codeSavingRef = useRef(false);
  // True right after a successful save, until the student changes something again.
  const [justSaved, setJustSaved] = useState(false);

  const userId = session?.user.id ?? null;
  const isAdmin = session?.user.email?.trim().toLowerCase() === ADMIN_EMAIL;

  // Registration window: readable by everyone, signed in or not.
  useEffect(() => {
    let live = true;
    void registrationDb
      .from("course_registration_settings")
      .select(SETTINGS_COLUMNS)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!live) return;
        if (error) console.error("Registration window could not be loaded", error);
        setSettingsFailed(Boolean(error));
        setSettings((data as RegistrationSettings | null) ?? null);
        setSettingsLoaded(true);
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!live) return;
      setSession(data.session);
      setSessionChecked(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      window.setTimeout(() => {
        if (!live) return;
        // Token refreshes keep the same student: do not reload (that would discard unsaved choices).
        setSession((previous) => (previous?.user.id === next?.user.id && previous ? previous : next));
        setSessionChecked(true);
      }, 0);
    });
    return () => {
      live = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const loadStudentData = useCallback(async (id: string, keepNotice = false) => {
    setLoading(true);
    if (!keepNotice) setNotice(null);
    try {
      const [profileResult, coursesResult, registrationResult] = await Promise.all([
        registrationDb.from("profiles").select("full_name,email,department,study_year,student_code").eq("id", id).maybeSingle(),
        registrationDb.from("course_catalog").select(COURSE_COLUMNS).order("sort_order").order("name"),
        registrationDb.from("course_registrations").select(REGISTRATION_COLUMNS).eq("user_id", id).maybeSingle(),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (coursesResult.error) throw coursesResult.error;
      if (registrationResult.error) throw registrationResult.error;
      const loadedProfile = (profileResult.data as Profile | null) ?? { full_name: "", email: null, department: null, study_year: null, student_code: null };
      const saved = (registrationResult.data as CourseRegistration | null) ?? null;
      setProfile(loadedProfile);
      setStudentCode(loadedProfile.student_code ?? "");
      setCourses(((coursesResult.data ?? []) as RawCourse[]).map(normalizeCourse));
      setRegistration(saved);
      // Coming back to the page shows what was saved before.
      setSelected(new Set(saved?.course_ids ?? []));
    } catch (error) {
      console.error("Course registration data could not be loaded", error);
      setNotice({ tone: "error", text: "تعذر تحميل بيانات التسجيل. تحقق من الاتصال ثم أعد فتح الصفحة." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (userId && !isAdmin) void loadStudentData(userId);
    else {
      setProfile(null);
      setCourses([]);
      setRegistration(null);
      setSelected(new Set());
    }
  }, [userId, isAdmin, loadStudentData]);

  const windowState = registrationWindowState(settings);
  const studentCourses = useMemo(() => coursesForStudent(courses, profile?.department, profile?.study_year), [courses, profile?.department, profile?.study_year]);
  const savedIds = useMemo(() => new Set(registration?.course_ids ?? []), [registration]);
  const savedCount = studentCourses.filter((course) => savedIds.has(course.id)).length;
  const selectedCount = studentCourses.filter((course) => selected.has(course.id)).length;
  const selectedHours = studentCourses.filter((course) => selected.has(course.id)).reduce((sum, course) => sum + course.credit_hours, 0);
  const missingDetails = Boolean(profile) && (!profile?.department || !profile?.study_year);
  const dirty = studentCourses.some((course) => selected.has(course.id) !== savedIds.has(course.id));
  const savedList = useMemo(() => savedCourses(registration?.course_ids ?? [], studentCourses), [registration, studentCourses]);
  // A saved registration is final, unless the administrator opened changes («أنت مسجل بالفعل»).
  const canChange = canChangeRegistration(registration, settings);
  const locked = Boolean(registration) && !canChange;
  const canChoose = windowState.open && !locked;
  // First save: «حفظ التسجيل». When the administrator opened changes: «حفظ التعديلات».
  const saveLabel = registration ? "حفظ التعديلات" : "حفظ التسجيل";
  const savedCode = profile?.student_code?.trim() ?? "";

  /** Saves the student code to the student's account the first time it is written. */
  async function saveStudentCode() {
    if (!userId || savedCode || codeSavingRef.current) return;
    const code = studentCode.trim();
    if (!code) return;
    if (!validStudentCode(code)) {
      setCodeState({ tone: "error", text: `اكتب الكود الجامعي كاملًا (${STUDENT_CODE_MIN} أحرف أو أرقام على الأقل).` });
      return;
    }
    codeSavingRef.current = true;
    setCodeState({ tone: "info", text: "جارٍ حفظ الكود في حسابك..." });
    try {
      const { data, error } = await registrationDb.from("profiles").update({ student_code: code }).eq("id", userId).select("student_code").single();
      if (error) throw error;
      const stored = String((data as { student_code: string | null }).student_code ?? code);
      setProfile((previous) => (previous ? { ...previous, student_code: stored } : previous));
      setStudentCode(stored);
      setCodeState({ tone: "success", text: "تم حفظ الكود الجامعي في حسابك." });
    } catch (error) {
      console.error("Student code could not be saved", error);
      setCodeState({ tone: "error", text: "تعذر حفظ الكود الجامعي. تحقق من الاتصال ثم حاول مرة أخرى." });
    } finally {
      codeSavingRef.current = false;
    }
  }

  function toggle(id: string) {
    if (!canChoose) return;
    setNotice(null);
    setJustSaved(false);
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function save() {
    if (!userId || savingRef.current) return;
    if (!windowState.open) {
      setNotice({ tone: "error", text: "باب التسجيل مغلق حاليًا، لذلك لا يمكن تعديل التسجيل." });
      return;
    }
    if (locked) {
      setNotice({ tone: "error", text: "أنت مسجل بالفعل. لا يمكن تعديل التسجيل إلا إذا فتح المسؤول إمكانية التعديل." });
      return;
    }
    const courseIds = studentCourses.filter((course) => selected.has(course.id)).map((course) => course.id);
    if (courseIds.length === 0) {
      setNotice({ tone: "error", text: "اختر مادة واحدة على الأقل قبل الحفظ." });
      return;
    }
    if (!window.confirm(registration ? "حفظ التعديلات على تسجيلك؟ بعد الحفظ يُغلق التعديل مرة أخرى." : "حفظ تسجيل المواد؟ بعد الحفظ لا يمكنك تعديل التسجيل إلا إذا فتح المسؤول إمكانية التعديل.")) return;
    savingRef.current = true;
    setSaving(true);
    setNotice(null);
    setJustSaved(false);
    try {
      // A code written but not saved yet is saved with the registration (never cleared).
      if (!savedCode && validStudentCode(studentCode)) await saveStudentCode();
      // One registration per student: the account id is the key, so saving again updates it.
      // The save date and time are stamped by the database (now()) at this moment, never typed in.
      const { data, error } = await registrationDb
        .from("course_registrations")
        .upsert({ user_id: userId, course_ids: courseIds }, { onConflict: "user_id" })
        .select(REGISTRATION_COLUMNS)
        .single();
      if (error) throw error;
      const saved = data as CourseRegistration;
      setRegistration(saved);
      setSelected(new Set(saved.course_ids));
      setJustSaved(true);
    } catch (error) {
      console.error("Course registration could not be saved", error);
      const refused = typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "42501";
      setNotice({ tone: "error", text: refused ? (registrationWindowState(settings).open ? "أنت مسجل بالفعل، ولا يمكن تعديل التسجيل إلا إذا فتح المسؤول إمكانية التعديل." : "تعذر الحفظ لأن باب التسجيل مغلق حاليًا.") : "تعذر حفظ تسجيل المواد. حاول مرة أخرى." });
      // Show what the database holds now (for example, a registration saved from another device).
      if (refused) void loadStudentData(userId, true);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <section id="registration-window" className="mx-auto max-w-4xl scroll-mt-28 px-4 pb-4">
        <div className="rounded-3xl border border-border bg-card p-7 shadow-soft">
          <div className="flex items-center gap-3">
            <CalendarCheck className="size-8 shrink-0 text-terracotta" />
            <h2 className="text-xl font-bold text-primary">موعد التسجيل</h2>
          </div>
          {!settingsLoaded ? (
            <p role="status" className="mt-4 text-muted-foreground">جارٍ تحميل موعد التسجيل...</p>
          ) : settingsFailed ? (
            <p role="alert" className="mt-4 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">تعذر تحميل موعد التسجيل حاليًا. تحقق من الاتصال ثم أعد فتح الصفحة.</p>
          ) : (
            <div className="mt-4 space-y-2">
              <p className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold ${windowState.open ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                <span aria-hidden="true">{windowState.open ? "🟢" : "🔴"}</span> {windowStateLabel(windowState)}
              </p>
              <dl className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                <div><dt className="inline font-semibold text-foreground">بداية التسجيل: </dt><dd className="inline">{settings?.opens_at ? formatDateTime(settings.opens_at) : "حسب إعلان شؤون الطلاب"}</dd></div>
                <div><dt className="inline font-semibold text-foreground">نهاية التسجيل: </dt><dd className="inline">{settings?.closes_at ? formatDateTime(settings.closes_at) : "حسب إعلان شؤون الطلاب"}</dd></div>
              </dl>
              {settings?.note && <p className="whitespace-pre-wrap text-muted-foreground">{settings.note}</p>}
            </div>
          )}
        </div>
      </section>

      <section id="course-list" className="mx-auto max-w-4xl scroll-mt-28 px-4 py-12">
        <div className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7">
          <div className="flex items-center gap-3">
            <ListChecks className="size-8 shrink-0 text-terracotta" />
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-primary">تسجيل المواد – قائمة المواد</h2>
              <p className="text-sm text-muted-foreground">اختر موادك ثم اضغط «حفظ التسجيل». يُحفظ التسجيل مرة واحدة في حسابك ويظهر عند عودتك.</p>
            </div>
          </div>

          {!sessionChecked ? (
            <p role="status" className="mt-6 text-muted-foreground">جارٍ التحقق من تسجيل الدخول...</p>
          ) : !session ? (
            <div className="mt-6 rounded-2xl bg-muted p-5">
              <p className="font-semibold text-foreground">سجّل الدخول إلى حساب الطالب لعرض موادك وتسجيلها.</p>
              <Link to="/student" className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground transition hover:opacity-90">
                <LogIn className="size-5" aria-hidden="true" /> تسجيل الدخول إلى حساب الطالب
              </Link>
            </div>
          ) : isAdmin ? (
            <div className="mt-6 rounded-2xl bg-muted p-5">
              <p className="font-semibold text-foreground">أنت مسجّل الدخول كمسؤول. تابع تسجيلات الطلاب من صفحة «المسؤول».</p>
              <Link to="/admin" hash="course-registration-tracking" className="mt-4 inline-flex min-h-12 items-center rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground transition hover:opacity-90">متابعة تسجيل المواد</Link>
            </div>
          ) : loading || !profile ? (
            notice ? <p role="alert" className="mt-6 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">{notice.text}</p> : <p role="status" className="mt-6 text-muted-foreground">جارٍ تحميل بياناتك وموادك...</p>
          ) : (
            <div className="mt-6 space-y-6">
              <div className="rounded-2xl bg-secondary p-5">
                <div className="flex items-center gap-2 font-bold text-primary"><UserRound className="size-5" aria-hidden="true" /> بيانات الطالب</div>
                <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                  <div><dt className="inline text-muted-foreground">الاسم: </dt><dd className="inline font-semibold text-foreground">{profile.full_name || "—"}</dd></div>
                  <div className="min-w-0"><dt className="inline text-muted-foreground">البريد الإلكتروني: </dt><dd className="inline break-all font-semibold text-foreground">{profile.email ?? session.user.email ?? "—"}</dd></div>
                  <div><dt className="inline text-muted-foreground">القسم: </dt><dd className="inline font-semibold text-foreground">{departmentName(profile.department) || "—"}</dd></div>
                  <div><dt className="inline text-muted-foreground">الفرقة: </dt><dd className="inline font-semibold text-foreground">{yearName(profile.study_year) || "—"}</dd></div>
                </dl>
                {savedCode ? (
                  <div className="mt-4 text-sm" data-student-code-saved>
                    <p><span className="text-muted-foreground">الكود / الرقم الجامعي: </span><bdi dir="ltr" className="font-bold text-foreground">{savedCode}</bdi>
                      <span className="ms-2 inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-xs font-bold text-success"><BadgeCheck className="size-3.5" aria-hidden="true" /> محفوظ في حسابك</span>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">لتعديل الكود تواصل مع إدارة الكلية.</p>
                  </div>
                ) : (
                  <div className="mt-4 max-w-sm space-y-1 text-sm text-foreground">
                    <label className="block space-y-1">
                      الكود / الرقم الجامعي (اختياري)
                      <input
                        value={studentCode}
                        onChange={(event) => {
                          setStudentCode(event.target.value);
                          setCodeState(null);
                        }}
                        onBlur={() => void saveStudentCode()}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void saveStudentCode();
                          }
                        }}
                        maxLength={40}
                        inputMode="numeric"
                        dir="ltr"
                        className="h-11 w-full rounded-lg border border-input bg-background px-3 text-right"
                      />
                    </label>
                    <p className="text-xs text-muted-foreground">يُحفظ الكود في حسابك تلقائيًا بعد كتابته، ولا يُطلب منك مرة أخرى.</p>
                    {codeState && <p role={codeState.tone === "error" ? "alert" : "status"} className={codeState.tone === "error" ? "text-xs font-semibold text-destructive" : codeState.tone === "success" ? "text-xs font-semibold text-success" : "text-xs text-muted-foreground"}>{codeState.text}</p>}
                  </div>
                )}
                {missingDetails && (
                  <p className="mt-3 text-sm text-muted-foreground">
                    لم تحفظ القسم والفرقة بعد، لذلك تظهر المواد العامة فقط.{" "}
                    <Link to="/student" className="font-semibold text-primary underline underline-offset-4">أكمل بياناتك في حساب الطالب</Link>
                  </p>
                )}
              </div>

              <p className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-4 text-center text-lg font-bold text-primary" aria-live="polite">
                عدد المواد المسجلة: {savedCount.toLocaleString("ar-EG")} من {studentCourses.length.toLocaleString("ar-EG")}
              </p>

              {locked && registration && (
                <div role="status" data-already-registered className="rounded-2xl border-2 border-success bg-success/10 p-5">
                  <p className="flex items-center gap-2 text-xl font-bold text-success"><LockKeyhole className="size-6 shrink-0" aria-hidden="true" /> أنت مسجل بالفعل</p>
                  <p className="mt-1 text-sm text-foreground">تم حفظ تسجيلك، ولا يمكن التسجيل مرة أخرى أو التعديل إلا إذا فتح المسؤول إمكانية التعديل.</p>
                </div>
              )}
              {!locked && registration && windowState.open && (
                <p role="status" data-edit-open className="flex items-start gap-2 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm font-semibold text-primary">
                  <UnlockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {registration.edit_unlocked ? "سمح لك المسؤول بتعديل تسجيلك مرة واحدة. بعد «حفظ التعديلات» يُغلق التعديل مرة أخرى." : "فتح المسؤول إمكانية تعديل التسجيل حاليًا. عدّل اختياراتك ثم اضغط «حفظ التعديلات»."}
                </p>
              )}

              {!windowState.open && !locked && (
                <p className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">{windowStateLabel(windowState)}، لذلك يظهر تسجيلك للعرض فقط ولا يمكن تعديله الآن.</p>
              )}

              {locked ? null : studentCourses.length === 0 ? (
                <p className="rounded-xl bg-muted p-5 text-muted-foreground">لم تُضف مواد لقسمك وفرقتك بعد. ستظهر هنا عندما تضيفها إدارة الكلية.</p>
              ) : (
                <ul className="space-y-3">
                  {studentCourses.map((course) => {
                    const checked = selected.has(course.id);
                    const isSaved = savedIds.has(course.id);
                    return (
                      <li key={course.id}>
                        <label className={`flex cursor-pointer items-center gap-4 rounded-2xl border-2 p-4 transition ${checked ? "border-primary bg-primary/5" : "border-border bg-background hover:border-primary/40"} ${canChoose ? "" : "cursor-not-allowed opacity-80"}`}>
                          <input type="checkbox" checked={checked} disabled={!canChoose} onChange={() => toggle(course.id)} className="size-6 shrink-0 accent-[var(--color-primary)]" aria-describedby={`course-${course.id}-meta`} />
                          <span className="min-w-0 flex-1">
                            <span className="block font-bold text-foreground">{course.name}</span>
                            <span id={`course-${course.id}-meta`} className="mt-1 block text-sm text-muted-foreground">
                              {course.code ? <>الكود: <span dir="ltr">{course.code}</span> · </> : null}عدد الساعات: {formatHours(course.credit_hours)}
                            </span>
                          </span>
                          <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${isSaved ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
                            {isSaved ? <CheckCircle2 className="size-4" aria-hidden="true" /> : <CircleDashed className="size-4" aria-hidden="true" />}
                            {isSaved ? "مسجلة" : "غير مسجلة"}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}

              {!locked && studentCourses.length > 0 && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    المواد المختارة الآن: {selectedCount.toLocaleString("ar-EG")} · مجموع الساعات: {formatHours(selectedHours)}
                  </p>
                  <button
                    type="button"
                    onClick={() => void save()}
                    disabled={saving || !canChoose || selectedCount === 0 || (Boolean(registration) && !dirty)}
                    className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-4 text-lg font-bold text-primary-foreground shadow-soft transition hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Save className="size-5" aria-hidden="true" />
                    {saving ? "جارٍ الحفظ..." : saveLabel}
                  </button>
                  {canChoose && registration && dirty && (
                    <p className="text-center text-sm text-muted-foreground">لديك تعديلات لم تُحفظ بعد. اضغط «حفظ التعديلات» لتحديث تسجيلك.</p>
                  )}
                </div>
              )}

              {registration && (
                <div
                  role="status"
                  aria-live="polite"
                  data-saved-summary
                  className={`rounded-2xl border-2 p-5 transition ${justSaved ? "border-success bg-success/10 shadow-soft" : "border-success/40 bg-success/5"}`}
                >
                  <p className="flex items-center gap-2 text-lg font-bold text-success">
                    <ClipboardCheck className="size-6 shrink-0" aria-hidden="true" />
                    حالة التسجيل: {SAVE_SUCCESS_MESSAGE}
                  </p>
                  <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                    <div><dt className="inline text-muted-foreground">عدد المواد المسجلة: </dt><dd className="inline font-bold text-foreground">{coursesCountLabel(savedList.length)}</dd></div>
                    <div><dt className="inline text-muted-foreground">تاريخ الحفظ: </dt><dd className="inline font-bold text-foreground" dir="ltr">{formatSaveDate(registration.updated_at)}</dd></div>
                    <div><dt className="inline text-muted-foreground">وقت الحفظ: </dt><dd className="inline font-bold text-foreground">{formatSaveTime(registration.updated_at)}</dd></div>
                  </dl>
                  <p className="mt-3 text-sm font-semibold text-foreground">المواد المسجلة:</p>
                  {savedList.length === 0 ? (
                    <p className="mt-1 text-sm text-muted-foreground">لا توجد مواد محفوظة من قائمة قسمك الحالية.</p>
                  ) : (
                    <ol className="mt-2 list-decimal space-y-1 ps-6 text-foreground">
                      {savedList.map((course) => (
                        <li key={course.id}>
                          {course.name}
                          {course.code && <span className="text-xs text-muted-foreground"> · <bdi dir="ltr">{course.code}</bdi></span>}
                        </li>
                      ))}
                    </ol>
                  )}
                  {dirty && <p className="mt-3 text-sm font-semibold text-terracotta">هذا هو آخر تسجيل محفوظ. التعديلات الحالية لم تُحفظ بعد.</p>}
                </div>
              )}

              {notice && (
                <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-xl border p-4 text-center font-semibold ${notice.tone === "success" ? "border-success/40 bg-success/10 text-success" : notice.tone === "error" ? "border-destructive/40 bg-destructive/5 text-destructive" : "border-border bg-muted text-foreground"}`}>
                  {notice.text}
                </p>
              )}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
