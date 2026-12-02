import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

const links = vi.hoisted(() => ({ uploadVideoFor: vi.fn(), unlinkVideo: vi.fn() }));
vi.mock("@/lib/sign-links-client", () => ({
  uploadVideoFor: links.uploadVideoFor,
  unlinkVideo: links.unlinkVideo,
  validateSignVideo: (file: File) => (file.name.endsWith(".mp4") ? null : "يسمح برفع فيديو MP4 فقط."),
}));
vi.mock("@/lib/site.functions", () => ({ getPublicSiteData: async () => ({ videos: {}, content: {} }) }));

import { GuideStepVideosManager } from "@/components/admin/GuideStepVideosManager";

const STEPS = ["التنسيق", "اختبارات القدرات", "تجهيز الأوراق", "التسجيل بالكلية", "الالتحاق بالقسم", "بداية الدراسة"];
const row = (key: string, label: string): SignVideoRow => ({ key, label, page: "sign-pages", description: "", lesson: "", video_path: "sign-pages/old.mp4", file_name: "old.mp4", thumbnail_path: null });
const mp4 = (name = "step.mp4") => new File([new Uint8Array(1024)], name, { type: "video/mp4" });
let onRefresh: ReturnType<typeof vi.fn>;
const step = (title: string) => document.querySelector(`[data-guide-step="${title}"]`) as HTMLElement;

beforeEach(() => {
  vi.clearAllMocks();
  onRefresh = vi.fn(async () => {});
  links.uploadVideoFor.mockResolvedValue(undefined);
  links.unlinkVideo.mockResolvedValue({ ok: true });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("admin: «رحلتك في ست خطوات» inside «إدارة فيديوهات لغة الإشارة»", () => {
  it("lists the six steps with their status", () => {
    render(<GuideStepVideosManager videos={{ "sign:/guide#تجهيز الأوراق": row("sign:/guide#تجهيز الأوراق", "شرح تجهيز الأوراق") }} onRefresh={onRefresh as never} />);
    expect(screen.getByRole("heading", { name: "فيديوهات «رحلتك في ست خطوات»" })).toBeInTheDocument();
    expect(within(screen.getByRole("list")).getAllByRole("heading").map((h) => h.textContent)).toEqual(STEPS);
    expect(step("تجهيز الأوراق")).toHaveTextContent("تم حفظ الفيديو");
    expect(step("التنسيق")).toHaveTextContent("لا يوجد فيديو");
    expect(document.querySelector("[data-guide-steps-saved]")).toHaveTextContent("الخطوات التي لها فيديو: ١ من ٦");
    // A step without a video: «رفع فيديو»; with a video: «استبدال الفيديو» and «حذف الفيديو».
    expect(within(step("التنسيق")).getByText("رفع فيديو")).toBeInTheDocument();
    expect(within(step("التنسيق")).queryByRole("button", { name: /حذف فيديو/ })).not.toBeInTheDocument();
    expect(within(step("تجهيز الأوراق")).getByText("استبدال الفيديو")).toBeInTheDocument();
    expect(within(step("تجهيز الأوراق")).getByRole("button", { name: "حذف فيديو الخطوة ٣: تجهيز الأوراق" })).toBeInTheDocument();
  });

  it("uploads and saves a video for exactly one step", async () => {
    render(<GuideStepVideosManager videos={{}} onRefresh={onRefresh as never} />);
    const save = screen.getByRole("button", { name: "حفظ الفيديو: الخطوة ١: التنسيق" });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText("رفع فيديو الخطوة ١: التنسيق (MP4)"), { target: { files: [mp4("tansiq.mp4")] } });
    expect(within(step("التنسيق")).getByText("tansiq.mp4")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(save);
    });
    expect(links.uploadVideoFor).toHaveBeenCalledTimes(1);
    expect(links.uploadVideoFor).toHaveBeenCalledWith("sign:/guide#التنسيق", expect.objectContaining({ label: "شرح الخطوة ١: التنسيق", page: "sign-pages" }), expect.any(File));
    expect(onRefresh).toHaveBeenCalled();
    expect(within(step("التنسيق")).getByRole("status")).toHaveTextContent("تم حفظ الفيديو. يظهر زر «شاهد الفيديو» للطلاب");
  });

  it("refuses files that are not MP4", () => {
    render(<GuideStepVideosManager videos={{}} onRefresh={onRefresh as never} />);
    fireEvent.change(screen.getByLabelText("رفع فيديو الخطوة ٢: اختبارات القدرات (MP4)"), { target: { files: [new File(["x"], "a.mov", { type: "video/quicktime" })] } });
    expect(within(step("اختبارات القدرات")).getByRole("alert")).toHaveTextContent("MP4");
  });

  it("replaces a saved video in the same step, and deletes it after confirmation", async () => {
    const key = "sign:/guide#بداية الدراسة";
    render(<GuideStepVideosManager videos={{ [key]: row(key, "شرح قديم") }} onRefresh={onRefresh as never} />);
    fireEvent.change(screen.getByLabelText("استبدال فيديو الخطوة ٦: بداية الدراسة (MP4)"), { target: { files: [mp4("new.mp4")] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو: الخطوة ٦: بداية الدراسة" }));
    });
    expect(links.uploadVideoFor).toHaveBeenCalledWith(key, expect.anything(), expect.any(File));
    expect(within(step("بداية الدراسة")).getByRole("status")).toHaveTextContent("تم استبدال الفيديو");

    vi.mocked(window.confirm).mockReturnValueOnce(false);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حذف فيديو الخطوة ٦: بداية الدراسة" }));
    });
    expect(links.unlinkVideo).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حذف فيديو الخطوة ٦: بداية الدراسة" }));
    });
    expect(links.unlinkVideo).toHaveBeenCalledWith(key);
    expect(within(step("بداية الدراسة")).getByRole("status")).toHaveTextContent("تم حذف الفيديو");
  });
});
