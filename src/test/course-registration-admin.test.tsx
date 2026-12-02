import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const data = vi.hoisted(() => ({
  profiles: [
    { id: "s1", full_name: "سارة أحمد", email: "sara@example.com", student_code: "2026101", department: "educational-technology", study_year: "0" },
    { id: "s2", full_name: "محمد علي", email: "mo@example.com", student_code: null, department: null, study_year: null },
    { id: "admin", full_name: "Admin", email: "admin@edusp-portal.app", student_code: null, department: null, study_year: null },
  ],
  registrations: [{ user_id: "s1", course_ids: ["c1", "c2"], created_at: "2026-12-01T09:00:00Z", updated_at: "2026-12-02T14:10:00Z" }],
  courses: [
    { id: "c1", dept_slug: null, year_index: null, code: "ET101", name: "مادة أولى", credit_hours: 3, sort_order: 0 },
    { id: "c2", dept_slug: null, year_index: null, code: "", name: "مادة ثانية", credit_hours: 2, sort_order: 1 },
  ],
}));

vi.mock("@/integrations/supabase/client", () => {
  const from = (table: string) => {
    const rows = table === "profiles" ? data.profiles : table === "course_registrations" ? data.registrations : table === "course_catalog" ? data.courses : [];
    const query: Record<string, unknown> = {};
    Object.assign(query, {
      select: () => query,
      order: () => query,
      eq: () => query,
      maybeSingle: () => Promise.resolve({ data: { is_open: true, opens_at: null, closes_at: null, note: "", updated_at: "" }, error: null }),
      then: (resolve: (value: unknown) => void) => resolve({ data: rows, error: null }),
    });
    return query;
  };
  return { supabase: { from } };
});

import { CourseRegistrationTrackingPanel } from "@/components/admin/CourseRegistrationTrackingPanel";

describe("«متابعة تسجيل المواد»", () => {
  it("shows statistics, every student's status and filters the students who have not registered", async () => {
    render(<CourseRegistrationTrackingPanel />);
    await act(async () => {
      for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByRole("heading", { name: "متابعة تسجيل المواد" })).toBeInTheDocument();
    const stat = (name: string) => document.querySelector(`[data-stat="${name}"]`)?.textContent;
    expect(stat("total")).toBe("٢");
    expect(stat("registered")).toBe("١");
    expect(stat("not-registered")).toBe("١");
    expect(stat("rate")).toBe("٥٠٪");

    const table = screen.getByRole("table");
    expect(within(table).getByText("سارة أحمد")).toBeInTheDocument();
    expect(within(table).getByText("الكود: 2026101")).toBeInTheDocument();
    expect(within(table).getByText(/تم الحفظ/)).toBeInTheDocument();
    const saraRow = within(table).getByText("سارة أحمد").closest("tr") as HTMLElement;
    for (const cell of ["تكنولوجيا التعليم", "الفرقة الأولى", "مادة أولى، مادة ثانية", "مادتان", "02/12/2026", "04:10 م"]) {
      expect(within(saraRow).getByText(cell)).toBeInTheDocument();
    }
    expect(within(table).getByText(/لم يسجل بعد/)).toBeInTheDocument();
    expect(within(table).queryByText("Admin")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "لم يسجل بعد" }));
    expect(within(screen.getByRole("table")).queryByText("سارة أحمد")).not.toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("محمد علي")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "تم الحفظ" }));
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
});
