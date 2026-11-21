import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, className, to, params, search, onClick }: { children: React.ReactNode; className?: string; to: string; params?: { slug?: string }; search?: { newsId?: string }; onClick?: () => void }) => (
    <a href={`${to.replace("$slug", params?.slug ?? "")}${search?.newsId ? `?newsId=${search.newsId}` : ""}`} className={className} onClick={(event) => { event.preventDefault(); onClick?.(); }}>{children}</a>
  ),
}));

const db = vi.hoisted(() => ({ news: [] as Array<{ id: string; title: string; body: string; published_on: string }>, filters: [] as string[] }));
vi.mock("@/integrations/supabase/client", () => {
  const builder = () => {
    let keyword = "";
    const query: Record<string, unknown> = {};
    Object.assign(query, {
      select: () => query,
      eq: () => query,
      order: () => query,
      ilike: (_column: string, pattern: string) => {
        keyword = pattern.replace(/%/g, "");
        db.filters.push(keyword);
        return query;
      },
      limit: () => query,
      then: (resolve: (value: unknown) => void) => resolve({ data: db.news.filter((item) => item.title.includes(keyword)), error: null }),
    });
    return query;
  };
  return { supabase: { from: builder } };
});

import { ImportantDates } from "@/components/site/ImportantDates";

const flush = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});

beforeEach(() => {
  db.filters = [];
  db.news = [
    { id: "n-exams", title: "إعلان مواعيد امتحانات منتصف الفصل", body: "تبدأ الامتحانات وفق الجدول المعلن.", published_on: "2026-11-01" },
    { id: "n-reg", title: "بدء التسجيل الإلكتروني لطلاب الفرقة الأولى", body: "يبدأ التسجيل عبر الموقع.", published_on: "2026-11-02" },
    { id: "n-art", title: "معرض الفنون السنوي لقسم التربية الفنية", body: "يضم المعرض أعمال الطلاب.", published_on: "2026-11-03" },
  ];
});

describe("«مواعيد مهمة»", () => {
  it("keeps the three cards with their gold «قريباً» badge, each one fully pressable", () => {
    render(<ImportantDates />);
    expect(screen.getByRole("heading", { name: "مواعيد مهمة" })).toBeInTheDocument();
    for (const title of ["امتحانات منتصف الفصل الأول", "نهاية تسجيل الطلاب الجدد", "معرض الفنون السنوي"]) {
      const card = screen.getByRole("button", { name: new RegExp(title) });
      expect(within(card).getByText("قريباً")).toBeInTheDocument(); // the badge is part of the card
      expect(card.className).toContain("w-full");
    }
  });

  const cases = [
    { title: "امتحانات منتصف الفصل الأول", keyword: "امتحانات", news: "n-exams", newsTitle: "إعلان مواعيد امتحانات منتصف الفصل", pages: { "الجدول الدراسي": "/schedules", "الأخبار والإعلانات": "/news" } },
    { title: "نهاية تسجيل الطلاب الجدد", keyword: "التسجيل", news: "n-reg", newsTitle: "بدء التسجيل الإلكتروني لطلاب الفرقة الأولى", pages: { "دليل الطالب الجديد": "/guide", "حساب الطالب": "/student" } },
    { title: "معرض الفنون السنوي", keyword: "معرض الفنون", news: "n-art", newsTitle: "معرض الفنون السنوي لقسم التربية الفنية", pages: { "معرض الصور": "/gallery", "قسم التربية الفنية": "/departments/art-education" } },
  ];

  for (const item of cases) {
    it(`«${item.title}» opens its details, the related news and pages`, async () => {
      render(<ImportantDates />);
      fireEvent.click(screen.getByRole("button", { name: new RegExp(item.title) }));
      await flush();
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByRole("heading", { name: item.title })).toBeInTheDocument();
      expect(within(dialog).getByRole("status")).toHaveTextContent("الموعد: قريباً. ستتوفر التفاصيل والمواعيد الدقيقة قريباً");
      expect(db.filters).toEqual([item.keyword]);
      expect(within(dialog).getByText(item.newsTitle)).toBeInTheDocument();
      expect(within(dialog).getByRole("link", { name: /عرض الخبر كاملاً/ })).toHaveAttribute("href", `/news?newsId=${item.news}`);
      for (const [label, href] of Object.entries(item.pages)) expect(within(dialog).getByRole("link", { name: new RegExp(label) })).toHaveAttribute("href", href);
      fireEvent.click(within(dialog).getByRole("link", { name: /عرض الخبر كاملاً/ }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); // closes when going to the page
    });
  }

  it("still opens with the «قريباً» message when there is no related news", async () => {
    db.news = [];
    render(<ImportantDates />);
    fireEvent.click(screen.getByRole("button", { name: /معرض الفنون السنوي/ }));
    await flush();
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("status")).toHaveTextContent("ستتوفر التفاصيل");
    expect(within(dialog).queryByRole("link", { name: /عرض الخبر كاملاً/ })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: /معرض الصور/ })).toBeInTheDocument();
  });
});
