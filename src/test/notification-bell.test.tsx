import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isUnread, type SiteNotification } from "@/lib/notifications";

const db = vi.hoisted(() => ({
  rows: [] as SiteNotification[],
  onChange: null as null | (() => void),
}));

vi.mock("@/integrations/supabase/client", () => {
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    limit: async () => ({ data: db.rows, error: null }),
  };
  const channel = {
    on: (_type: string, _filter: unknown, cb: () => void) => {
      db.onChange = cb;
      return channel;
    },
    subscribe: () => channel,
  };
  return { supabase: { from: () => query, channel: () => channel, removeChannel: vi.fn() } };
});

const toast = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast }));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, onClick, className, search, ...rest }: { children: React.ReactNode; onClick?: (event: React.MouseEvent) => void; className?: string; search?: { newsId?: string } }) => (
    <a
      href={search?.newsId ? `/news?newsId=${search.newsId}` : "/news"}
      onClick={(event) => {
        event.preventDefault(); // the test page does not navigate
        onClick?.(event);
      }}
      className={className}
      aria-label={(rest as { "aria-label"?: string })["aria-label"]}
    >
      {children}
    </a>
  ),
}));

import { NotificationBell } from "@/components/site/NotificationBell";

const today = new Date().toISOString().slice(0, 10);
const item = (id: string, title: string, extra: Partial<SiteNotification> = {}): SiteNotification => ({
  id,
  title,
  body: `تفاصيل ${title}`,
  tag: "إعلان",
  published_on: today,
  urgent: false,
  ...extra,
});

async function renderBell() {
  render(<NotificationBell solid />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const bell = () => screen.getByRole("button", { name: /التنبيهات/ });

beforeEach(() => {
  window.localStorage.clear();
  db.rows = [
    item("a", "بدء التسجيل الإلكتروني", { urgent: true }),
    item("b", "معرض الفنون السنوي"),
    item("old", "خبر قديم", { published_on: "2020-01-01" }),
  ];
});

afterEach(() => vi.clearAllMocks());

describe("notification helpers", () => {
  it("treats recent unread news as new and old news as read", () => {
    expect(isUnread(item("x", "t"), new Set())).toBe(true);
    expect(isUnread(item("x", "t"), new Set(["x"]))).toBe(false);
    expect(isUnread(item("x", "t", { published_on: "2020-01-01" }), new Set())).toBe(false);
  });
});

describe("notification bell", () => {
  it("shows the number of new notifications on the bell", async () => {
    await renderBell();
    expect(bell()).toHaveAccessibleName("التنبيهات: 2 غير مقروء");
    expect(within(bell()).getByText("2")).toBeInTheDocument();
  });

  it("lists new and read notifications; each one opens its own news item in one press", async () => {
    await renderBell();
    fireEvent.click(bell());
    const newSection = screen.getByRole("region", { name: "تنبيهات جديدة" });
    const readSection = screen.getByRole("region", { name: "تنبيهات مقروءة" });
    expect(within(newSection).getByText("بدء التسجيل الإلكتروني")).toBeInTheDocument();
    expect(within(newSection).getByText("عاجل")).toBeInTheDocument();
    expect(within(readSection).getByText("خبر قديم")).toBeInTheDocument();
    expect(screen.queryByText("فتح الخبر كاملًا")).not.toBeInTheDocument();

    // The whole notification (its title and the rest of it) is the link to its news item.
    expect(screen.getByText("بدء التسجيل الإلكتروني").closest("a")).toHaveAttribute("href", "/news?newsId=a");
    expect(screen.getByText("خبر قديم").closest("a")).toHaveAttribute("href", "/news?newsId=old");
    const art = screen.getByText("معرض الفنون السنوي").closest("a")!;
    expect(art).toHaveAttribute("href", "/news?newsId=b");
    expect(within(art).getByText("إعلان")).toBeInTheDocument();

    fireEvent.click(screen.getByText("معرض الفنون السنوي"));
    // Opening it marks it as read and closes the window.
    expect(bell()).toHaveAccessibleName("التنبيهات: 1 غير مقروء");
    expect(JSON.parse(window.localStorage.getItem("edusp:notifications:read") ?? "[]")).toContain("b");
    expect(screen.queryByRole("region", { name: "تنبيهات جديدة" })).not.toBeInTheDocument();
  });

  it("marks everything as read", async () => {
    await renderBell();
    fireEvent.click(bell());
    fireEvent.click(screen.getByText("تحديد الكل كمقروء"));
    expect(bell()).toHaveAccessibleName("التنبيهات");
    expect(screen.queryByRole("region", { name: "تنبيهات جديدة" })).not.toBeInTheDocument();
  });

  it("remembers read notifications on the next visit", async () => {
    window.localStorage.setItem("edusp:notifications:read", JSON.stringify(["a", "b"]));
    await renderBell();
    expect(bell()).toHaveAccessibleName("التنبيهات");
  });

  it("shows a visual cue, without sound, when a new notification arrives", async () => {
    await renderBell();
    db.rows = [item("c", "إعلان نتيجة الامتحانات", { urgent: true }), ...db.rows];
    await act(async () => {
      db.onChange?.();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(toast).toHaveBeenCalledWith("تنبيه عاجل جديد", { description: "إعلان نتيجة الامتحانات" });
    expect(bell()).toHaveAccessibleName("التنبيهات: 3 غير مقروء");
    expect(bell().className).toContain("ring-gold");
  });
});
