import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  Link: ({ children, className, to }: { children: React.ReactNode; className?: string; to?: string }) => <a href={to} className={className}>{children}</a>,
}));

const db = vi.hoisted(() => ({
  session: null as null | { user: { id: string; email: string } },
  profile: null as null | { department: string | null; study_year: string | null },
  tables: {} as Record<string, unknown[]>,
  calls: [] as Array<[string, string, unknown]>,
}));

vi.mock("@/integrations/supabase/client", () => {
  const builder = (table: string) => {
    const query: Record<string, unknown> = {};
    Object.assign(query, {
      select: () => query,
      order: () => query,
      eq: (column: string, value: unknown) => (db.calls.push([table, `eq:${column}`, value]), query),
      update: (row: unknown) => (db.calls.push([table, "update", row]), query),
      insert: async (row: unknown) => (db.calls.push([table, "insert", row]), { error: null }),
      maybeSingle: async () => {
        if (table === "profiles") {
          const update = [...db.calls].reverse().find((call) => call[0] === "profiles" && call[1] === "update");
          if (update && db.profile) db.profile = { ...db.profile, ...(update[2] as object) };
          return { data: db.profile, error: null };
        }
        return { data: null, error: null };
      },
      then: (resolve: (value: unknown) => void) => resolve({ data: db.tables[table] ?? [], error: null }),
    });
    return query;
  };
  const channel = { on: () => channel, subscribe: () => channel };
  return {
    supabase: {
      from: builder,
      auth: {
        getSession: async () => ({ data: { session: db.session } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      },
      channel: () => channel,
      removeChannel: async () => undefined,
    },
  };
});
const pdf = vi.hoisted(() => ({ printElement: vi.fn(), downloadElementAsPdf: vi.fn(async () => undefined), OFFSCREEN_SHEET_STYLE: { position: "absolute", top: 0, left: "-10000px", width: "1000px", pointerEvents: "none" } }));
vi.mock("@/lib/export-pdf", () => pdf);
const mobile = vi.hoisted(() => ({ value: false }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => mobile.value }));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: {}, content: {} }) }));

import { Route as SchedulesRoute } from "@/routes/schedules";
import { Route as LibraryRoute } from "@/routes/library";

const flush = async () => {
  for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
};
const pageOf = (route: unknown) => (route as { options: { component: () => React.JSX.Element } }).options.component;
const lecture = (id: string, subject: string, day: number, start: string, extra: Record<string, unknown> = {}) => ({
  id, dept_slug: "educational-technology", year_index: 0, day_of_week: day, start_time: start, end_time: "12:00:00",
  subject_name: subject, lecture_type: "theoretical", instructor_name: "د. منى", room: "101", location: "المبنى الرئيسي", status: "confirmed", ...extra,
});

beforeEach(() => {
  mobile.value = false;
  db.session = { user: { id: "student-1", email: "student@example.com" } };
  db.profile = { department: "educational-technology", study_year: "0" };
  db.tables = {};
  db.calls = [];
});

describe("timetable and library need a signed-in student", () => {
  it("visitors see only «سجّل الدخول لعرض مكتبتك وجدولك», with no lectures or files", async () => {
    db.session = null;
    db.tables["schedule_lectures"] = [lecture("l1", "مادة", 6, "08:00:00")];
    const { unmount } = render(React.createElement(pageOf(SchedulesRoute)));
    await flush();
    expect(screen.getByRole("heading", { name: "سجّل الدخول لعرض مكتبتك وجدولك" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(db.calls.some((call) => call[0] === "schedule_lectures")).toBe(false);
    unmount();
    render(React.createElement(pageOf(LibraryRoute)));
    await flush();
    expect(screen.getByRole("heading", { name: "سجّل الدخول لعرض مكتبتك وجدولك" })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("ابحث عن محاضرة أو مادة...")).not.toBeInTheDocument();
  });

  it("a student without a department / year chooses them once, saved to the account", async () => {
    db.profile = { department: null, study_year: null };
    render(React.createElement(pageOf(SchedulesRoute)));
    await flush();
    expect(screen.getByText(/لا يمكن تغيير القسم أو الفرقة بعد الحفظ إلا عن طريق إدارة الكلية/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "القسم" }), { target: { value: "art-education" } });
    fireEvent.change(screen.getByRole("combobox", { name: "الفرقة الدراسية" }), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "حفظ القسم والفرقة" }));
    await flush();
    expect(db.calls).toContainEqual(["profiles", "update", { department: "art-education", study_year: "1" }]);
    expect(screen.getByText("الجدول الدراسي – التربية الفنية – الفرقة الثانية")).toBeInTheDocument();
  });
});

describe("the student's timetable", () => {
  it("reads only the student's department and year, with no department / year pickers", async () => {
    db.tables["schedule_lectures"] = [lecture("l1", "الوسائط المتعددة", 0, "10:00:00")];
    render(React.createElement(pageOf(SchedulesRoute)));
    await flush();
    expect(db.calls).toContainEqual(["schedule_lectures", "eq:dept_slug", "educational-technology"]);
    expect(db.calls).toContainEqual(["schedule_lectures", "eq:year_index", 0]);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByText("الكل", { selector: "option" })).not.toBeInTheDocument();
    expect(screen.getByText("الجدول الدراسي – تكنولوجيا التعليم – الفرقة الأولى")).toBeInTheDocument();
  });

  it("has day buttons Saturday to Thursday (no Friday), a type filter, the six columns and a count", async () => {
    db.tables["schedule_lectures"] = [
      lecture("l1", "مادة الأحد", 0, "10:00:00"),
      lecture("l2", "مادة السبت", 6, "08:00:00", { lecture_type: "practical", status: "soon" }),
      lecture("l3", "مادة السبت الثانية", 6, "12:00:00", { status: "off" }),
    ];
    const { container } = render(React.createElement(pageOf(SchedulesRoute)));
    await flush();
    const dayButtons = within(screen.getByRole("group", { name: "أيام الدراسة" })).getAllByRole("button");
    expect(dayButtons.map((button) => button.textContent)).toEqual(["الأسبوع كامل", "السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"]);
    expect(screen.queryByRole("button", { name: "الجمعة" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["الوقت", "اسم المادة", "نوع المحاضرة", "اسم الدكتور", "القاعة والمكان", "حالة المحاضرة"]);
    // Saturday first, then by time.
    const rows = Array.from(container.querySelectorAll("[data-lecture-row]")).map((row) => row.querySelectorAll("td")[1]!.textContent);
    expect(rows).toEqual(["مادة السبت", "مادة السبت الثانية", "مادة الأحد"]);
    expect(Array.from(container.querySelectorAll("[data-lecture-status]")).map((badge) => badge.textContent)).toEqual(["قيد التأكيد", "إجازة", "مؤكدة"]);
    expect(screen.getByText("عدد المحاضرات: 3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "الأحد" }));
    expect(screen.getByText("عدد المحاضرات: 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "الأسبوع كامل" }));
    fireEvent.click(within(screen.getByRole("group", { name: "نوع المحاضرة" })).getByRole("button", { name: "عملي" }));
    expect(screen.getByText("عدد المحاضرات: 1")).toBeInTheDocument();
    expect(container.querySelector("[data-lecture-row]")).toHaveTextContent("مادة السبت");
  });

  it("prints the table and offers «تحميل الجدول PDF»", async () => {
    db.tables["schedule_lectures"] = [lecture("l1", "مادة", 6, "08:00:00")];
    render(React.createElement(pageOf(SchedulesRoute)));
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "طباعة الجدول" }));
    expect(pdf.printElement).toHaveBeenCalledTimes(1);
    const printed = pdf.printElement.mock.calls[0]![0] as HTMLElement;
    expect(printed).toContainElement(screen.getByRole("table"));
    fireEvent.click(screen.getByRole("button", { name: "تحميل الجدول PDF" }));
    await flush();
    expect(pdf.downloadElementAsPdf).toHaveBeenCalledWith(printed, "الجدول الدراسي - تكنولوجيا التعليم – الفرقة الأولى - الأسبوع كامل");
  });
});

describe("the student's library", () => {
  it("reads only the student's department and year, keeps the search, and has no «الكل» chips", async () => {
    db.tables["library_items"] = [
      { id: "i1", title: "EDT101", dept: "تكنولوجيا التعليم", study_year: "الفرقة الأولى", item_type: "محاضرة", format: "PDF", file_path: "library/a.pdf", file_name: "a.pdf" },
    ];
    render(React.createElement(pageOf(LibraryRoute)));
    await flush();
    expect(db.calls).toContainEqual(["library_items", "eq:dept", "تكنولوجيا التعليم"]);
    expect(db.calls).toContainEqual(["library_items", "eq:study_year", "الفرقة الأولى"]);
    expect(screen.getByText("مكتبة تكنولوجيا التعليم – الفرقة الأولى")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("ابحث عن محاضرة أو مادة...")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "الكل" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "EDT101" })).toBeInTheDocument();
  });
});

describe("the timetable on phones", () => {
  it("shows one card per lecture that fits the screen, and keeps the full table hidden for print and PDF", async () => {
    mobile.value = true;
    db.tables["schedule_lectures"] = [
      lecture("l1", "مادة الأحد", 0, "10:00:00"),
      lecture("l2", "مادة السبت", 6, "08:00:00", { lecture_type: "practical", status: "soon" }),
    ];
    const { container } = render(React.createElement(pageOf(SchedulesRoute)));
    await flush();
    const cards = Array.from(container.querySelectorAll("[data-lecture-card]"));
    expect(cards.map((card) => card.querySelector("p")!.textContent)).toEqual(["مادة السبت", "مادة الأحد"]);
    expect(cards[0]).toHaveTextContent("قيد التأكيد");
    expect(cards[0]).toHaveTextContent("عملي");
    expect(cards[0]).toHaveTextContent("د. منى");
    expect(cards[0]).toHaveTextContent("101 – المبنى الرئيسي");
    expect(cards[0]!.querySelector("[data-time-start]")).toHaveTextContent("08:00");
    // The table is still in the page (for print / PDF) but hidden from the screen and screen readers.
    const table = container.querySelector("table")!;
    const hidden = table.closest("[aria-hidden]") as HTMLElement;
    expect(hidden).toHaveAttribute("aria-hidden", "true");
    expect(hidden.style.left).toBe("-10000px");
    fireEvent.click(screen.getByRole("button", { name: "طباعة الجدول" }));
    expect((pdf.printElement.mock.calls.at(-1)![0] as HTMLElement).contains(table)).toBe(true);
  });
});
