import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const data = vi.hoisted(() => ({
  profiles: [
    { id: "s1", full_name: "سارة أحمد", email: "sara@example.com", student_code: "2026101", department: "educational-technology", study_year: "0" },
    { id: "s2", full_name: "محمد علي", email: "mo@example.com", student_code: null, department: null, study_year: null },
    { id: "s3", full_name: "منى حسن", email: "mona@example.com", student_code: "2026305", department: "art-education", study_year: "2" },
    { id: "s4", full_name: "يوسف كمال", email: "youssef@example.com", student_code: "2026102", department: "educational-technology", study_year: "1" },
    { id: "admin", full_name: "Admin", email: "admin@edusp-portal.app", student_code: null, department: null, study_year: null },
  ],
  registrations: [{ user_id: "s1", course_ids: ["c1", "c2"], created_at: "2026-12-01T09:00:00Z", updated_at: "2026-12-02T14:10:00Z", edit_unlocked: false }] as Array<Record<string, unknown>>,
  updates: [] as Array<{ table: string; values: Record<string, unknown>; filter: unknown }>,
  courses: [
    { id: "c1", dept_slug: null, year_index: null, code: "ET101", name: "مادة أولى", credit_hours: 3, sort_order: 0 },
    { id: "c2", dept_slug: null, year_index: null, code: "", name: "مادة ثانية", credit_hours: 2, sort_order: 1 },
  ],
}));

vi.mock("@/integrations/supabase/client", () => {
  const from = (table: string) => {
    const rows = table === "profiles" ? data.profiles : table === "course_registrations" ? data.registrations : table === "course_catalog" ? data.courses : [];
    const query: Record<string, unknown> = {};
    let update: Record<string, unknown> | null = null;
    Object.assign(query, {
      select: () => query,
      order: () => query,
      update: (values: Record<string, unknown>) => {
        update = values;
        return query;
      },
      eq: (_column: string, value: unknown) => {
        if (update) {
          data.updates.push({ table, values: update, filter: value });
          const target = data.registrations.find((row) => row["user_id"] === value);
          if (table === "course_registrations" && target) Object.assign(target, update);
        }
        return query;
      },
      maybeSingle: () => Promise.resolve(update ? { data: { user_id: "s1" }, error: null } : { data: { is_open: true, opens_at: null, closes_at: null, note: "", updated_at: "", allow_changes: false }, error: null }),
      then: (resolve: (value: unknown) => void) => resolve({ data: rows, error: null }),
    });
    return query;
  };
  return { supabase: { from } };
});

const server = vi.hoisted(() => ({ updateStudentCode: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/admin-students.functions", () => ({ updateStudentCode: server.updateStudentCode }));

import { CourseRegistrationTrackingPanel } from "@/components/admin/CourseRegistrationTrackingPanel";

describe("«متابعة تسجيل المواد»", () => {
  it("shows statistics, every student's status and filters the students who have not registered", async () => {
    render(<CourseRegistrationTrackingPanel />);
    await act(async () => {
      for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByRole("heading", { name: "متابعة تسجيل المواد" })).toBeInTheDocument();
    const stat = (name: string) => document.querySelector(`[data-stat="${name}"]`)?.textContent;
    expect(stat("total")).toBe("٤");
    expect(stat("registered")).toBe("١");
    expect(stat("not-registered")).toBe("٣");
    expect(stat("rate")).toBe("٢٥٪");

    const table = screen.getByRole("table");
    expect(within(table).getByText("سارة أحمد")).toBeInTheDocument();
    expect(within(table).getByText("الكود: 2026101")).toBeInTheDocument();
    expect(within(table).getByText(/تم الحفظ/)).toBeInTheDocument();
    const saraRow = within(table).getByText("سارة أحمد").closest("tr") as HTMLElement;
    for (const cell of ["تكنولوجيا التعليم", "الفرقة الأولى", "مادة أولى، مادة ثانية", "مادتان", "02/12/2026", "04:10 م"]) {
      expect(within(saraRow).getByText(cell)).toBeInTheDocument();
    }
    expect(within(table).getAllByText(/لم يسجل بعد/).length).toBeGreaterThan(0);
    expect(within(table).queryByText("Admin")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "لم يسجل بعد (٣)" }));
    expect(within(screen.getByRole("table")).queryByText("سارة أحمد")).not.toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("محمد علي")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "تم الحفظ (١)" }));
    expect(within(screen.getByRole("table")).getByText("سارة أحمد")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).queryByText("محمد علي")).not.toBeInTheDocument();

    // «عرض البيانات» opens the student's saved courses and last save time.
    fireEvent.click(within(screen.getByRole("table")).getByRole("button", { name: "عرض بيانات سارة أحمد" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "سارة أحمد" })).toBeInTheDocument();
    expect(within(dialog).getByText("مادة أولى")).toBeInTheDocument();
    expect(within(dialog).getByText("مادة ثانية")).toBeInTheDocument();
    expect(within(dialog).getByText("ET101")).toBeInTheDocument();
    expect(within(dialog).getByText("04:10 م")).toBeInTheDocument();
    expect(within(dialog).getByText("2026101")).toBeInTheDocument();
  });
  it("filters by department, year and search together, updates the numbers, and «عرض كل الطلاب» clears them", async () => {
    render(<CourseRegistrationTrackingPanel />);
    await act(async () => {
      for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const stat = (name: string) => document.querySelector(`[data-stat="${name}"]`)?.textContent;
    const names = () => within(screen.getByRole("table")).queryAllByText(/^(سارة أحمد|محمد علي|منى حسن|يوسف كمال)$/).map((el) => el.textContent);
    const department = screen.getByRole("combobox", { name: "اختيار القسم" });
    const year = screen.getByRole("combobox", { name: "اختيار الفرقة" });
    // Every department of the site and the four years are offered.
    expect(within(department).getAllByRole("option").map((o) => o.textContent)).toContain("كل الأقسام");
    expect(within(year).getAllByRole("option").map((o) => o.textContent)).toEqual(["كل الفرق", "الفرقة الأولى", "الفرقة الثانية", "الفرقة الثالثة", "الفرقة الرابعة"]);

    fireEvent.change(department, { target: { value: "educational-technology" } });
    expect(names().sort()).toEqual(["سارة أحمد", "يوسف كمال"].sort());
    expect(stat("total")).toBe("٢");
    expect(stat("registered")).toBe("١");
    expect(stat("not-registered")).toBe("١");

    fireEvent.change(year, { target: { value: "1" } });
    expect(names()).toEqual(["يوسف كمال"]);
    expect(stat("total")).toBe("١");
    expect(document.querySelector("[data-students-shown]")).toHaveTextContent("يتم عرض ١ من ٤ طالب · تكنولوجيا التعليم · الفرقة الثانية");

    fireEvent.click(screen.getByRole("button", { name: "عرض كل الطلاب" }));
    expect(names()).toHaveLength(4);
    expect(stat("total")).toBe("٤");

    // Search by student code, by email, by name.
    const search = screen.getByRole("searchbox", { name: "البحث عن طالب" });
    fireEvent.change(search, { target: { value: "2026305" } });
    expect(names()).toEqual(["منى حسن"]);
    fireEvent.change(search, { target: { value: "mo@example" } });
    expect(names()).toEqual(["محمد علي"]);
    fireEvent.change(search, { target: { value: "يوسف" } });
    expect(names()).toEqual(["يوسف كمال"]);
    // A department with no matching student says so.
    fireEvent.change(department, { target: { value: "art-education" } });
    expect(screen.getByText(/لا يوجد طلاب مطابقون لهذه الاختيارات/)).toBeInTheDocument();
  });

  it("lets the admin allow one student to change the registration, and edit the student code", async () => {
    render(<CourseRegistrationTrackingPanel />);
    await act(async () => {
      for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    });
    fireEvent.click(within(screen.getByRole("table")).getByRole("button", { name: "عرض بيانات سارة أحمد" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("التسجيل مغلق للتعديل")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "السماح لهذا الطالب بالتعديل" }));
      for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(data.updates).toContainEqual({ table: "course_registrations", values: { edit_unlocked: true }, filter: "s1" });
    expect(within(screen.getByRole("dialog")).getByText("مسموح لهذا الطالب بتعديل تسجيله مرة واحدة")).toBeInTheDocument();

    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "تعديل الكود الجامعي" }));
    fireEvent.change(within(screen.getByRole("dialog")).getByRole("textbox", { name: "الكود / الرقم الجامعي" }), { target: { value: "2026999" } });
    await act(async () => {
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "حفظ الكود" }));
      for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(server.updateStudentCode).toHaveBeenCalledWith({ data: { id: "s1", student_code: "2026999" } });
  });
});
