import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildStudentRegistrationRows,
  coursesCountLabel,
  formatSaveDate,
  formatSaveTime,
  coursesForStudent,
  filterRegistrationRows,
  registeredCount,
  registrationStats,
  registrationWindowState,
  type Course,
} from "@/lib/course-registration";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, className, to, hash }: { children: React.ReactNode; className?: string; to: string; hash?: string }) => (
    <a href={`${to}${hash ? `#${hash}` : ""}`} className={className}>{children}</a>
  ),
}));

// In-memory stand-in for Supabase: one student signed in, the database keeps one row per student.
const db = vi.hoisted(() => ({
  session: null as null | { user: { id: string; email: string } },
  courses: [] as Array<Record<string, unknown>>,
  registrations: new Map<string, { user_id: string; course_ids: string[]; created_at: string; updated_at: string; edit_unlocked: boolean }>(),
  settings: { is_open: true, opens_at: null, closes_at: null, note: "", updated_at: "2026-12-01T00:00:00Z", allow_changes: false } as Record<string, unknown>,
  profile: { full_name: "طالب تجريبي", email: "s@example.com", department: "educational-technology", study_year: "0", student_code: null } as Record<string, unknown>,
  upserts: 0,
  profileUpdates: 0,
  saveTimes: ["2026-12-02T14:10:00Z", "2026-12-02T15:25:00Z", "2026-12-02T16:00:00Z"],
}));

vi.mock("@/integrations/supabase/client", () => {
  const from = (table: string) => {
    const filters: Record<string, unknown> = {};
    let pending: { user_id: string; course_ids: string[] } | null = null;
    let profileUpdate: Record<string, unknown> | null = null;
    const result = () => {
      if (table === "course_catalog") return { data: db.courses, error: null };
      if (table === "course_registration_settings") return { data: db.settings, error: null };
      if (table === "profiles") {
        if (profileUpdate) {
          db.profileUpdates += 1;
          // Like the database: a saved code stays; the student cannot change it.
          const saved = db.profile["student_code"];
          if (!saved) db.profile = { ...db.profile, student_code: String(profileUpdate["student_code"]).trim() };
          profileUpdate = null;
        }
        return { data: db.profile, error: null };
      }
      if (table === "course_registrations") {
        if (pending) {
          const previous = db.registrations.get(pending.user_id);
          // Like the database policy: a saved registration changes only when the admin allowed it.
          if (previous && !previous.edit_unlocked && !db.settings["allow_changes"]) return { data: null, error: { code: "42501", message: "row-level security" } };
          db.upserts += 1;
          const savedAt = db.saveTimes[db.upserts - 1] ?? "2026-12-02T17:00:00Z";
          const row = { user_id: pending.user_id, course_ids: pending.course_ids, created_at: previous?.created_at ?? savedAt, updated_at: savedAt, edit_unlocked: false };
          db.registrations.set(pending.user_id, row);
          return { data: row, error: null };
        }
        return { data: db.registrations.get(String(filters["user_id"])) ?? null, error: null };
      }
      return { data: null, error: null };
    };
    const query: Record<string, unknown> = {};
    Object.assign(query, {
      select: () => query,
      order: () => query,
      eq: (column: string, value: unknown) => {
        filters[column] = value;
        return query;
      },
      update: (values: Record<string, unknown>) => {
        profileUpdate = values;
        return query;
      },
      upsert: (row: { user_id: string; course_ids: string[] }) => {
        pending = row;
        return query;
      },
      maybeSingle: () => Promise.resolve(result()),
      single: () => Promise.resolve(result()),
      then: (resolve: (value: unknown) => void) => resolve(result()),
    });
    return query;
  };
  return {
    supabase: {
      from,
      auth: {
        getSession: () => Promise.resolve({ data: { session: db.session } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      },
    },
  };
});

import { CourseRegistrationPanel } from "@/components/site/CourseRegistrationPanel";

const course = (id: string, extra: Partial<Course> = {}): Course => ({ id, dept_slug: null, year_index: null, code: "", name: id, credit_hours: 3, sort_order: 0, ...extra });

const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });

describe("course registration helpers", () => {
  it("gives each student the courses of their department and year plus general courses", () => {
    const list = [course("general"), course("tech-1", { dept_slug: "educational-technology", year_index: 0 }), course("tech-2", { dept_slug: "educational-technology", year_index: 1 }), course("music-1", { dept_slug: "music-education", year_index: 0 })];
    expect(coursesForStudent(list, "educational-technology", "0").map((c) => c.id)).toEqual(["general", "tech-1"]);
    expect(coursesForStudent(list, null, null).map((c) => c.id)).toEqual(["general"]);
  });

  it("formats the save date and time in the college's time zone, and counts courses in Arabic", () => {
    expect(formatSaveDate("2026-12-02T14:10:00Z")).toBe("02/12/2026");
    expect(formatSaveTime("2026-12-02T14:10:00Z")).toBe("04:10 م");
    expect(formatSaveDate(null)).toBe("—");
    expect([1, 2, 3, 11].map(coursesCountLabel)).toEqual(["مادة واحدة", "مادتان", "3 مواد", "11 مادة"]);
  });

  it("counts only existing, distinct courses", () => {
    expect(registeredCount(["a", "a", "gone"], [course("a"), course("b")])).toBe(1);
  });

  it("follows the registration window", () => {
    const base = { is_open: true, opens_at: null, closes_at: null, note: "", updated_at: "" };
    const now = new Date("2026-12-02T12:00:00Z");
    expect(registrationWindowState(base, now).open).toBe(true);
    expect(registrationWindowState({ ...base, is_open: false }, now).reason).toBe("closed");
    expect(registrationWindowState({ ...base, opens_at: "2026-12-10T00:00:00Z" }, now).reason).toBe("not-started");
    expect(registrationWindowState({ ...base, closes_at: "2026-12-01T00:00:00Z" }, now).reason).toBe("ended");
  });

  it("builds the admin list, statistics and filters without the admin account", () => {
    const profiles = [
      { id: "s1", full_name: "أ", email: "a@x.com", student_code: "101", department: null, study_year: null },
      { id: "s2", full_name: "ب", email: "b@x.com", department: null, study_year: null },
      { id: "s3", full_name: "ج", email: "c@x.com", department: null, study_year: null },
      { id: "admin", full_name: "Admin", email: "admin@edusp-portal.app", department: null, study_year: null },
    ];
    const registrations = [{ user_id: "s1", course_ids: ["a", "b"], created_at: "", updated_at: "2026-12-02T10:00:00Z" }];
    const rows = buildStudentRegistrationRows(profiles, registrations, [course("a"), course("b")], "admin@edusp-portal.app");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ registered: true, registeredCourses: 2, savedAt: "2026-12-02T10:00:00Z", student_code: "101" });
    expect(registrationStats(rows)).toEqual({ total: 3, registered: 1, notRegistered: 2, rate: 33 });
    expect(filterRegistrationRows(rows, "not-registered").map((r) => r.id)).toEqual(["s2", "s3"]);
    expect(filterRegistrationRows(rows, "registered").map((r) => r.id)).toEqual(["s1"]);
  });
});

describe("CourseRegistrationPanel", () => {
  beforeEach(() => {
    db.session = { user: { id: "student-1", email: "s@example.com" } };
    db.registrations.clear();
    db.upserts = 0;
    db.profileUpdates = 0;
    db.settings = { ...db.settings, is_open: true, allow_changes: false };
    db.profile = { ...db.profile, student_code: null };
    vi.spyOn(window, "confirm").mockReturnValue(true);
    db.courses = [
      { id: "c1", dept_slug: "educational-technology", year_index: 0, code: "ET101", name: "مقدمة في تكنولوجيا التعليم", credit_hours: 3, sort_order: 0 },
      { id: "c2", dept_slug: null, year_index: null, code: "", name: "لغة إنجليزية", credit_hours: 2, sort_order: 1 },
      { id: "c3", dept_slug: "music-education", year_index: 0, code: "MU1", name: "صولفيج", credit_hours: 2, sort_order: 2 },
    ];
  });

  it("asks a visitor to sign in", async () => {
    db.session = null;
    render(<CourseRegistrationPanel />);
    await flush();
    expect(screen.getByRole("link", { name: /تسجيل الدخول إلى حساب الطالب/ })).toHaveAttribute("href", "/student");
  });

  it("registers once, then shows «أنت مسجل بالفعل» with the saved courses and no second registration", async () => {
    const view = render(<CourseRegistrationPanel />);
    await flush();
    expect(screen.getByText("طالب تجريبي")).toBeInTheDocument();
    expect(screen.queryByText("صولفيج")).not.toBeInTheDocument();
    expect(screen.getByText(/عدد المواد المسجلة: ٠ من ٢/)).toBeInTheDocument();
    expect(screen.getByText(/ET101/)).toBeInTheDocument();
    expect(screen.getAllByText("غير مسجلة")).toHaveLength(2);
    expect(screen.queryByText("أنت مسجل بالفعل")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: /مقدمة في تكنولوجيا التعليم/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /لغة إنجليزية/ }));
    fireEvent.click(screen.getByRole("button", { name: "حفظ التسجيل" }));
    await flush();
    expect(window.confirm).toHaveBeenCalled();
    expect(db.registrations.get("student-1")?.course_ids).toEqual(["c1", "c2"]);
    const summary = () => document.querySelector("[data-saved-summary]") as HTMLElement;
    expect(summary()).toHaveTextContent("حالة التسجيل: تم حفظ المواد بنجاح");
    expect(summary()).toHaveTextContent("عدد المواد المسجلة: مادتان");
    expect(summary()).toHaveTextContent("مقدمة في تكنولوجيا التعليم");
    expect(summary()).toHaveTextContent("لغة إنجليزية");
    expect(summary()).toHaveTextContent("تاريخ الحفظ: 02/12/2026");
    expect(summary()).toHaveTextContent("وقت الحفظ: 04:10 م");
    // Saved: «أنت مسجل بالفعل», no checkboxes and no save button any more.
    expect(screen.getByText("أنت مسجل بالفعل")).toBeInTheDocument();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /حفظ/ })).not.toBeInTheDocument();

    // Coming back: the same — the saved courses and «أنت مسجل بالفعل».
    view.unmount();
    render(<CourseRegistrationPanel />);
    await flush();
    expect(screen.getByText("أنت مسجل بالفعل")).toBeInTheDocument();
    expect(summary()).toHaveTextContent("مقدمة في تكنولوجيا التعليم");
    expect(screen.getByText(/عدد المواد المسجلة: ٢ من ٢/)).toBeInTheDocument();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(db.upserts).toBe(1);
  });

  it("lets a registered student change the registration once when the admin allowed it", async () => {
    db.registrations.set("student-1", { user_id: "student-1", course_ids: ["c1"], created_at: "2026-12-02T14:10:00Z", updated_at: "2026-12-02T14:10:00Z", edit_unlocked: true });
    db.upserts = 1;
    render(<CourseRegistrationPanel />);
    await flush();
    expect(screen.queryByText("أنت مسجل بالفعل")).not.toBeInTheDocument();
    expect(document.querySelector("[data-edit-open]")).toHaveTextContent("سمح لك المسؤول بتعديل تسجيلك مرة واحدة");
    expect(screen.getByRole("button", { name: "حفظ التعديلات" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /لغة إنجليزية/ }));
    fireEvent.click(screen.getByRole("button", { name: "حفظ التعديلات" }));
    await flush();
    expect(db.registrations.get("student-1")?.course_ids).toEqual(["c1", "c2"]);
    expect(document.querySelector("[data-saved-summary]")).toHaveTextContent("وقت الحفظ: 05:25 م");
    // The permission was used: locked again.
    expect(screen.getByText("أنت مسجل بالفعل")).toBeInTheDocument();
  });

  it("refuses a second registration that the database does not allow, and shows the saved one", async () => {
    render(<CourseRegistrationPanel />);
    await flush();
    // Registered meanwhile from another device:
    db.registrations.set("student-1", { user_id: "student-1", course_ids: ["c2"], created_at: "2026-12-02T14:10:00Z", updated_at: "2026-12-02T14:10:00Z", edit_unlocked: false });
    fireEvent.click(screen.getByRole("checkbox", { name: /مقدمة في تكنولوجيا التعليم/ }));
    fireEvent.click(screen.getByRole("button", { name: "حفظ التسجيل" }));
    await flush();
    expect(db.registrations.get("student-1")?.course_ids).toEqual(["c2"]);
    expect(screen.getByText("أنت مسجل بالفعل")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("أنت مسجل بالفعل");
  });

  it("saves the student code to the account once, shows it afterwards and does not ask again", async () => {
    const view = render(<CourseRegistrationPanel />);
    await flush();
    const field = screen.getByRole("textbox", { name: /الكود \/ الرقم الجامعي/ });
    fireEvent.change(field, { target: { value: "20" } });
    fireEvent.blur(field);
    await flush();
    expect(screen.getByRole("alert")).toHaveTextContent("3 أحرف أو أرقام على الأقل");
    expect(db.profileUpdates).toBe(0);
    fireEvent.change(field, { target: { value: " 2026101 " } });
    fireEvent.blur(field);
    await flush();
    expect(db.profile["student_code"]).toBe("2026101");
    expect(document.querySelector("[data-student-code-saved]")).toHaveTextContent("2026101");
    expect(screen.queryByRole("textbox", { name: /الكود/ })).not.toBeInTheDocument();
    // Saving the courses keeps the code; coming back shows it without asking.
    fireEvent.click(screen.getByRole("checkbox", { name: /لغة إنجليزية/ }));
    fireEvent.click(screen.getByRole("button", { name: "حفظ التسجيل" }));
    await flush();
    view.unmount();
    render(<CourseRegistrationPanel />);
    await flush();
    expect(document.querySelector("[data-student-code-saved]")).toHaveTextContent("محفوظ في حسابك");
    expect(db.profile["student_code"]).toBe("2026101");
  });

  it("locks the choices when registration is closed", async () => {
    db.settings = { ...db.settings, is_open: false };
    render(<CourseRegistrationPanel />);
    await flush();
    expect(screen.getByRole("checkbox", { name: /لغة إنجليزية/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "حفظ التسجيل" })).toBeDisabled();
  });
});
