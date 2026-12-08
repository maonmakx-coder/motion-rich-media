import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ updates: [] as { values: Record<string, unknown>; id: unknown }[], fail: false }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      update: (values: Record<string, unknown>) => ({
        eq: (_column: string, id: unknown) => ({
          select: async () => {
            if (db.fail) return { data: null, error: new Error("denied") };
            db.updates.push({ values, id });
            return { data: [{ id, ...values }], error: null };
          },
        }),
      }),
    }),
  },
}));

import { AdminLecturesTable, type AdminLecture } from "@/components/admin/AdminLecturesTable";
import { DEFAULT_DAY, filterLectures, NO_FILTERS, sortLectures, STUDY_DAYS } from "@/lib/schedule";

const lecture = (id: string, overrides: Partial<AdminLecture>): AdminLecture => ({
  id, dept_slug: "educational-technology", year_index: 0, day_of_week: 0, start_time: "09:00:00", end_time: "10:00:00",
  subject_name: id, lecture_type: "theoretical", instructor_name: "د. أحمد", room: "101", location: "المبنى أ", status: "confirmed", ...overrides,
});

const LECTURES = [
  lecture("حاسب", { day_of_week: 0 }),
  lecture("برمجة", { day_of_week: 6, lecture_type: "practical", start_time: "11:00:00", end_time: "12:00:00" }),
  lecture("رسم", { dept_slug: "art-education", year_index: 1, day_of_week: 2 }),
  lecture("وسائط", { year_index: 1, day_of_week: 6, start_time: "08:00:00", status: "off" }),
];

function renderTable(overrides: Partial<React.ComponentProps<typeof AdminLecturesTable>> = {}) {
  const props = { lectures: LECTURES, busy: false, hasVideo: () => false, onEdit: vi.fn(), onDelete: vi.fn(), onRefresh: vi.fn(async () => {}), ...overrides };
  render(<AdminLecturesTable {...props} />);
  return props;
}
const rows = () => screen.getAllByRole("row").slice(1);
const subjects = () => rows().map((row) => row.querySelector("td:nth-child(3) .font-bold")?.textContent);

beforeEach(() => {
  db.updates = [];
  db.fail = false;
});

describe("study days", () => {
  it("are Saturday to Thursday, without Friday, Saturday first", () => {
    expect(STUDY_DAYS.map((day) => day.label)).toEqual(["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"]);
    expect(DEFAULT_DAY).toBe("6");
    expect(sortLectures(LECTURES).map((item) => item.id)).toEqual(["وسائط", "برمجة", "حاسب", "رسم"]);
    expect(filterLectures(LECTURES, NO_FILTERS)).toHaveLength(4);
  });
});

describe("admin «المحاضرات المسجلة»", () => {
  it("lists every lecture in one compact row, Saturday first", () => {
    renderTable();
    expect(subjects()).toEqual(["وسائط", "برمجة", "حاسب", "رسم"]);
    expect(screen.getByText("المعروض: ٤ من ٤ محاضرة")).toBeInTheDocument();
    const time = rows()[0]!.querySelector("[data-time-range]")!;
    expect(time).toHaveTextContent("08:00–10:00");
    expect(time.querySelector("[data-time-start]")).toHaveTextContent("08:00");
  });

  it("filters by department, year, day and type together, and resets", () => {
    renderTable();
    fireEvent.change(screen.getByRole("combobox", { name: "تصفية المحاضرات حسب القسم" }), { target: { value: "educational-technology" } });
    expect(subjects()).toEqual(["وسائط", "برمجة", "حاسب"]);
    fireEvent.change(screen.getByRole("combobox", { name: "تصفية المحاضرات حسب اليوم" }), { target: { value: "6" } });
    expect(subjects()).toEqual(["وسائط", "برمجة"]);
    fireEvent.change(screen.getByRole("combobox", { name: "تصفية المحاضرات حسب النوع" }), { target: { value: "practical" } });
    expect(subjects()).toEqual(["برمجة"]);
    fireEvent.change(screen.getByRole("combobox", { name: "تصفية المحاضرات حسب الفرقة" }), { target: { value: "1" } });
    expect(screen.getByText("لا توجد محاضرات مطابقة للفلاتر.")).toBeInTheDocument();
    expect(screen.getByText("المعروض: ٠ من ٤ محاضرة")).toBeInTheDocument();
    const dayOptions = within(screen.getByRole("combobox", { name: "تصفية المحاضرات حسب اليوم" })).getAllByRole("option").map((option) => option.textContent);
    expect(dayOptions).toEqual(["كل الأيام", "السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"]);
    fireEvent.click(screen.getByRole("button", { name: /إعادة تعيين الفلاتر/ }));
    expect(subjects()).toHaveLength(4);
  });

  it("shows each lecture's own status and saves a change to the database", async () => {
    const props = renderTable();
    const group = screen.getByRole("group", { name: "حالة محاضرة وسائط" });
    expect(within(group).getByRole("button", { name: "إجازة" })).toHaveAttribute("aria-pressed", "true");
    const other = screen.getByRole("group", { name: "حالة محاضرة حاسب" });
    await act(async () => {
      fireEvent.click(within(other).getByRole("button", { name: "قيد التأكيد" }));
    });
    expect(db.updates).toEqual([{ values: { status: "soon" }, id: "حاسب" }]);
    expect(within(other).getByRole("button", { name: "قيد التأكيد" })).toHaveAttribute("aria-pressed", "true");
    expect(within(group).getByRole("button", { name: "إجازة" })).toHaveAttribute("aria-pressed", "true");
    expect(props.onRefresh).toHaveBeenCalled();
  });

  it("puts the status back and says so when it cannot be saved", async () => {
    db.fail = true;
    renderTable();
    const group = screen.getByRole("group", { name: "حالة محاضرة حاسب" });
    await act(async () => {
      fireEvent.click(within(group).getByRole("button", { name: "إجازة" }));
    });
    expect(within(group).getByRole("button", { name: "مؤكدة" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("تعذر حفظ حالة «حاسب»");
  });

  it("keeps «حذف» and editing by pressing a cell", () => {
    const props = renderTable();
    fireEvent.click(screen.getByRole("button", { name: "حذف محاضرة رسم" }));
    expect(props.onDelete).toHaveBeenCalledWith("رسم");
    fireEvent.click(screen.getByRole("button", { name: "تعديل اسم الدكتور لمحاضرة برمجة" }));
    expect(props.onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "برمجة" }));
  });
});
