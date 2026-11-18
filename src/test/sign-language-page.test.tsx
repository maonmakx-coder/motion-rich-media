import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

vi.mock("@/components/site/Header", () => ({
  navItems: [{ to: "/deaf-support", label: "الصم وضعاف السمع" }],
}));

vi.mock("@/lib/site.functions", () => ({
  getPublicSiteData: async () => ({
    content: {},
    videos: {
      "deaf-support:term:1": { key: "deaf-support:term:1", label: "التحية", page: "/deaf-support", description: "إشارة التحية", lesson: "عام", video_path: "admin/hello.mp4", file_name: null, thumbnail_path: null },
      "deaf-support:term:2": { key: "deaf-support:term:2", label: "الشكر", page: "/deaf-support", description: "", lesson: "الكلمات اليومية", video_path: "admin/thanks.mp4", file_name: null, thumbnail_path: "thumbs/thanks.jpg" },
      "deaf-support:term:3": { key: "deaf-support:term:3", label: "لم يكتمل", page: "/deaf-support", description: "", lesson: "عام", video_path: null, file_name: null, thumbnail_path: null },
      "icon-tutorial:accessibility.font-decrease": { key: "icon-tutorial:accessibility.font-decrease", label: "شرح", page: "icon-tutorials", description: "طريقة تصغير الخط", lesson: "إمكانية الوصول", video_path: "icon-tutorials/font.mp4", file_name: null, thumbnail_path: null },
    },
  }),
}));

vi.mock("@/integrations/supabase/client", () => {
  const missingTable = { data: null, error: { code: "PGRST205", message: "Could not find the table" } };
  const query = { select: () => query, order: () => query, eq: () => query, maybeSingle: async () => ({ data: null }), then: (resolve: (v: unknown) => void) => resolve(missingTable) };
  return {
    supabase: {
      auth: { getSession: async () => ({ data: { session: null } }) },
      from: () => query,
    },
  };
});

import { Route } from "@/routes/sign-language";

const Page = (Route as unknown as { options: { component: () => React.JSX.Element } }).options.component;

async function renderPage() {
  render(<Page />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("sign-language page", () => {
  it("shows every saved sign video even when the extra content table is missing", async () => {
    await renderPage();
    const videos = screen.getByRole("region", { name: "فيديوهات لغة الإشارة" });
    expect(within(videos).getByText("التحية")).toBeInTheDocument();
    expect(within(videos).getByText("الشكر")).toBeInTheDocument();
    expect(within(videos).queryByText("لم يكتمل")).not.toBeInTheDocument(); // no uploaded file yet
    expect(within(videos).getAllByText("الصم وضعاف السمع")).toHaveLength(2);

    const icons = screen.getByRole("region", { name: "شرح أيقونات الموقع بلغة الإشارة" });
    expect(within(icons).getByText("تصغير حجم الخط")).toBeInTheDocument();
    expect(within(icons).getByText("طريقة تصغير الخط")).toBeInTheDocument();

    expect(screen.queryByText("تعذر تحميل المحتوى.")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "المحتوى التعليمي" })).not.toBeInTheDocument();
  });

  it("plays a video inside its card", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "مشاهدة: التحية" }));
    const video = document.querySelector("video");
    expect(video?.getAttribute("src")).toBe("/api/public/media/sign-videos/admin/hello.mp4");
    expect(screen.getByRole("button", { name: /إخفاء الفيديو/ })).toBeInTheDocument();
  });

  it("filters videos by search and by section", async () => {
    await renderPage();
    fireEvent.change(screen.getByPlaceholderText(/ابحث عن فيديو/), { target: { value: "الشكر" } });
    expect(screen.getByText("الشكر")).toBeInTheDocument();
    expect(screen.queryByText("التحية")).not.toBeInTheDocument();
    expect(screen.queryByText("تصغير حجم الخط")).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/ابحث عن فيديو/), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /شرح أيقونات الموقع/ }));
    expect(screen.queryByText("التحية")).not.toBeInTheDocument();
    expect(screen.getByText("تصغير حجم الخط")).toBeInTheDocument();
  });
});
