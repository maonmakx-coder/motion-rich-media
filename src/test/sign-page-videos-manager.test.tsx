import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

const server = vi.hoisted(() => ({ saveSignVideo: vi.fn(), deleteSignVideo: vi.fn() }));
vi.mock("@/lib/admin.functions", () => server);

const storage = vi.hoisted(() => ({ uploads: [] as Array<{ bucket: string; path: string }>, removed: [] as Array<{ bucket: string; paths: string[] }> }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string) => (storage.uploads.push({ bucket, path }), { error: null }),
        remove: async (paths: string[]) => (storage.removed.push({ bucket, paths }), { error: null }),
      }),
    },
  },
}));

import { SignPageVideosManager } from "@/components/admin/SignPageVideosManager";

const pageHtml = `<html><body><main id="main"><h1>الجداول</h1><h2>الجداول الدراسية</h2><h2>مواعيد المحاضرات</h2></main></body></html>`;
const mp4 = () => new File([new Uint8Array(2048)], "schedules.mp4", { type: "video/mp4" });
const row = (key: string, label: string): SignVideoRow => ({ key, label, page: "sign-pages", description: "", lesson: "", video_path: "sign-pages/old.mp4", file_name: "old.mp4", thumbnail_path: null });

let onRefresh: ReturnType<typeof vi.fn>;

async function renderManager(videos: Record<string, SignVideoRow> = {}) {
  render(<SignPageVideosManager videos={videos} onRefresh={onRefresh as never} />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  storage.uploads = [];
  storage.removed = [];
  onRefresh = vi.fn(async () => {});
  server.saveSignVideo.mockResolvedValue({ ok: true });
  server.deleteSignVideo.mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(pageHtml, { status: 200 })));
  vi.spyOn(window, "confirm").mockReturnValue(true);
  // jsdom cannot decode video, so the automatic cover is skipped as for an unreadable file.
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
    throw new Error("no video decoding in tests");
  });
});

describe("admin: sign-language videos for pages and sections", () => {
  it("reads the sections of the chosen page and links an uploaded video to one of them", async () => {
    await renderManager();
    fireEvent.change(screen.getByLabelText("الصفحة"), { target: { value: "/schedules" } });
    await waitFor(() => expect(screen.getByText("أقسام الصفحة الحالية: 2")).toBeInTheDocument());
    expect(fetch).toHaveBeenLastCalledWith("/schedules", expect.anything());

    fireEvent.change(screen.getByLabelText(/ما الذي يشرحه الفيديو/), { target: { value: "مواعيد المحاضرات" } });
    expect(screen.getByLabelText("عنوان الفيديو")).toHaveValue("شرح قسم «مواعيد المحاضرات»");
    fireEvent.change(screen.getByLabelText(/فيديو لغة الإشارة \(MP4/), { target: { files: [mp4()] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "رفع الفيديو وربطه" }));
    });

    await waitFor(() => expect(server.saveSignVideo).toHaveBeenCalledTimes(1));
    expect(storage.uploads[0]).toEqual({ bucket: "sign-videos", path: expect.stringMatching(/^sign-pages\/[0-9a-f-]{36}\.mp4$/) });
    expect(server.saveSignVideo.mock.calls[0]![0].data).toMatchObject({
      key: "sign:/schedules#مواعيد المحاضرات",
      label: "شرح قسم «مواعيد المحاضرات»",
      lesson: "مواعيد المحاضرات",
      page: "sign-pages",
      video_path: storage.uploads[0]!.path,
      file_name: "schedules.mp4",
    });
    expect(onRefresh).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("تم رفع الفيديو وربطه بقسم «مواعيد المحاضرات».");
  });

  it("saves a whole-page explanation and removes the upload again if saving is refused", async () => {
    server.saveSignVideo.mockRejectedValue(new Error("Forbidden"));
    await renderManager();
    fireEvent.change(screen.getByLabelText("الصفحة"), { target: { value: "/news" } });
    fireEvent.change(screen.getByLabelText(/فيديو لغة الإشارة \(MP4/), { target: { files: [mp4()] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "رفع الفيديو وربطه" }));
    });
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("تعذر رفع الفيديو"));
    expect(server.saveSignVideo.mock.calls[0]![0].data).toMatchObject({ key: "sign:/news", lesson: "الصفحة كاملة", label: "شرح صفحة الأخبار والإعلانات" });
    expect(storage.removed).toContainEqual({ bucket: "sign-videos", paths: [storage.uploads[0]!.path] });
  });

  it("refuses files that are not MP4", async () => {
    await renderManager();
    fireEvent.change(screen.getByLabelText(/فيديو لغة الإشارة \(MP4/), { target: { files: [new File(["x"], "sign.mov", { type: "video/quicktime" })] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "رفع الفيديو وربطه" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("يسمح برفع فيديو MP4 فقط.");
    expect(storage.uploads).toEqual([]);
  });

  it("shows each page's coverage and flags a video whose section heading changed", async () => {
    await renderManager({
      "sign:/schedules": row("sign:/schedules", "شرح الجداول"),
      "sign:/schedules#جداول قديمة": row("sign:/schedules#جداول قديمة", "شرح قديم"),
    });
    const scheduleRow = screen.getByRole("button", { name: "إدارة فيديوهات صفحة الجداول ومواعيد المحاضرات" }).closest("tr")!;
    expect(scheduleRow).toHaveTextContent("موجود");
    expect(scheduleRow).toHaveTextContent("1");
    fireEvent.click(screen.getByRole("button", { name: "إدارة فيديوهات صفحة الجداول ومواعيد المحاضرات" }));
    await waitFor(() => expect(screen.getByText(/هذا القسم لم يعد موجودًا بنفس العنوان/)).toBeInTheDocument());

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حذف شرح قديم" }));
    });
    expect(server.deleteSignVideo).toHaveBeenCalledWith({ data: { key: "sign:/schedules#جداول قديمة" } });
  });
});
