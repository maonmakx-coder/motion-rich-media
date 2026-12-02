import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignVideoRow } from "@/lib/site.functions";

const links = vi.hoisted(() => ({ linkVideo: vi.fn(), unlinkVideo: vi.fn(), uploadLibraryVideo: vi.fn() }));
vi.mock("@/lib/sign-links-client", () => ({
  linkVideo: links.linkVideo,
  unlinkVideo: links.unlinkVideo,
  uploadLibraryVideo: links.uploadLibraryVideo,
  validateSignVideo: (file: File) => (file.name.endsWith(".mp4") ? null : "يسمح برفع فيديو MP4 فقط."),
}));

// The six-step section has its own tests (guide-step-videos-manager.test.tsx).
vi.mock("@/components/admin/GuideStepVideosManager", () => ({ GuideStepVideosManager: () => <section data-guide-step-videos /> }));
import { SignPageVideosManager } from "@/components/admin/SignPageVideosManager";

const pageHtml = `<html><body><header><nav><a href="/news">الأخبار</a></nav></header><main id="main"><h1>الجداول</h1><h2>الجداول الدراسية</h2><h2>مواعيد المحاضرات</h2><button>إظهار كل الجداول</button></main></body></html>`;
const mp4 = () => new File([new Uint8Array(2048)], "schedules.mp4", { type: "video/mp4" });
const row = (key: string, label: string, video_path = `sign-library/${label}.mp4`): SignVideoRow => ({ key, label, page: "sign-pages", description: "", lesson: "", video_path, file_name: "v.mp4", thumbnail_path: null });
const uploaded = { videoPath: "sign-library/new.mp4", label: "جديد", fileName: "schedules.mp4", thumbnailPath: null, sourceKey: "sign-library:new" };

let onRefresh: ReturnType<typeof vi.fn>;

async function renderManager(videos: Record<string, SignVideoRow> = {}) {
  render(<SignPageVideosManager videos={videos} onRefresh={onRefresh as never} />);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  onRefresh = vi.fn(async () => {});
  links.linkVideo.mockResolvedValue(undefined);
  links.unlinkVideo.mockResolvedValue({ ok: true, keptInLibrary: true });
  links.uploadLibraryVideo.mockResolvedValue(uploaded);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(pageHtml, { status: 200 })));
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("admin: linking sign-language videos to pages and content", () => {
  it("reads everything on the chosen page and links a newly uploaded video to one element", async () => {
    await renderManager();
    fireEvent.change(screen.getByLabelText("الصفحة"), { target: { value: "/schedules" } });
    await waitFor(() => expect(screen.getByText("عناصر الصفحة الحالية: 5")).toBeInTheDocument());
    expect(fetch).toHaveBeenLastCalledWith("/schedules", expect.anything());

    fireEvent.change(screen.getByLabelText(/ما الذي يشرحه الفيديو/), { target: { value: "مواعيد المحاضرات" } });
    expect(screen.getByLabelText("عنوان الفيديو")).toHaveValue("شرح «مواعيد المحاضرات»");
    fireEvent.change(screen.getByLabelText(/فيديو لغة الإشارة \(MP4/), { target: { files: [mp4()] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو" }));
    });

    // Uploaded into the library first, then linked: removing the link never removes the video.
    expect(links.uploadLibraryVideo).toHaveBeenCalledWith(expect.any(File), "شرح «مواعيد المحاضرات»");
    expect(links.linkVideo).toHaveBeenCalledWith("sign:/schedules#مواعيد المحاضرات", "شرح «مواعيد المحاضرات»", "مواعيد المحاضرات", uploaded);
    expect(onRefresh).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("تم حفظ الفيديو وربطه بـ«مواعيد المحاضرات».");
  });

  it("links a video that is already in the library to the whole page, without uploading", async () => {
    await renderManager({ "deaf-support:term:1": row("deaf-support:term:1", "يلا", "admin/yalla.mp4") });
    fireEvent.change(screen.getByLabelText("الصفحة"), { target: { value: "/news" } });
    fireEvent.click(screen.getByRole("radio", { name: /من مكتبة الفيديوهات \(1\)/ }));
    fireEvent.change(screen.getByLabelText("فيديو من المكتبة"), { target: { value: "admin/yalla.mp4" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو" }));
    });
    expect(links.uploadLibraryVideo).not.toHaveBeenCalled();
    expect(links.linkVideo).toHaveBeenCalledWith("sign:/news", "شرح صفحة الأخبار والإعلانات", "الصفحة كاملة", expect.objectContaining({ videoPath: "admin/yalla.mp4", sourceKey: "deaf-support:term:1" }));
  });

  it("links a button of the page, and menu items for every page", async () => {
    await renderManager({ "sign-library:1": row("sign-library:1", "شرح") });
    fireEvent.change(screen.getByLabelText("الصفحة"), { target: { value: "/schedules" } });
    await waitFor(() => expect(screen.getByText("عناصر الصفحة الحالية: 5")).toBeInTheDocument());
    const picker = screen.getByLabelText(/ما الذي يشرحه الفيديو/);
    expect(screen.getByRole("option", { name: "زر: إظهار كل الجداول" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /من مكتبة الفيديوهات/ }));
    fireEvent.change(screen.getByLabelText("فيديو من المكتبة"), { target: { value: "sign-library/شرح.mp4" } });

    fireEvent.change(picker, { target: { value: "إظهار كل الجداول" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو" }));
    });
    expect(links.linkVideo.mock.calls[0]![0]).toBe("sign:/schedules#إظهار كل الجداول");

    fireEvent.change(picker, { target: { value: "الأخبار" } });
    expect(screen.getByLabelText(/اعرضه في كل صفحات الموقع/)).toBeChecked();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو" }));
    });
    expect(links.linkVideo.mock.calls[1]![0]).toBe("sign:*#الأخبار");
  });

  it("links a typed word for every page of the site", async () => {
    await renderManager({ "sign-library:1": row("sign-library:1", "تسجيل") });
    fireEvent.change(screen.getByLabelText(/ما الذي يشرحه الفيديو/), { target: { value: "__other__" } });
    fireEvent.change(screen.getByLabelText(/النص كما يظهر في الصفحة/), { target: { value: "تسجيل الدخول" } });
    fireEvent.click(screen.getByLabelText(/اعرضه في كل صفحات الموقع/));
    fireEvent.click(screen.getByRole("radio", { name: /من مكتبة الفيديوهات/ }));
    fireEvent.change(screen.getByLabelText("فيديو من المكتبة"), { target: { value: "sign-library/تسجيل.mp4" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو" }));
    });
    expect(links.linkVideo.mock.calls[0]![0]).toBe("sign:*#تسجيل الدخول");
  });

  it("refuses files that are not MP4", async () => {
    await renderManager();
    fireEvent.change(screen.getByLabelText(/فيديو لغة الإشارة \(MP4/), { target: { files: [new File(["x"], "sign.mov", { type: "video/quicktime" })] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("يسمح برفع فيديو MP4 فقط.");
    expect(links.uploadLibraryVideo).not.toHaveBeenCalled();
  });

  it("shows coverage, keeps links whose text changed, and «حذف الفيديو» removes it from that text", async () => {
    await renderManager({
      "sign:/schedules": row("sign:/schedules", "شرح الجداول"),
      "sign:/schedules#جداول قديمة": row("sign:/schedules#جداول قديمة", "شرح قديم"),
      "sign:*#تسجيل الدخول": row("sign:*#تسجيل الدخول", "شرح الدخول"),
    });
    const scheduleRow = screen.getByRole("button", { name: "إدارة فيديوهات صفحة الجداول ومواعيد المحاضرات" }).closest("tr")!;
    expect(scheduleRow).toHaveTextContent("موجود");
    expect(scheduleRow).toHaveTextContent("1");
    fireEvent.click(screen.getByRole("button", { name: "إدارة فيديوهات صفحة الجداول ومواعيد المحاضرات" }));
    await waitFor(() => expect(screen.getByText(/قد لا يكون هذا النص ظاهرًا الآن/)).toBeInTheDocument());
    expect(screen.getByText("روابط تظهر في كل صفحات الموقع")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حذف فيديو شرح قديم" }));
    });
    expect(window.confirm).toHaveBeenCalled();
    expect(links.unlinkVideo).toHaveBeenCalledWith("sign:/schedules#جداول قديمة");
    expect(screen.getByRole("status")).toHaveTextContent("تم حذف الفيديو من «جداول قديمة»");
  });

  it("«تغيير الفيديو» opens a saved link in the form; «حفظ الفيديو» saves the new video to the same place", async () => {
    await renderManager({ "sign:/schedules#مواعيد المحاضرات": row("sign:/schedules#مواعيد المحاضرات", "شرح المواعيد") });
    fireEvent.change(screen.getByLabelText("الصفحة"), { target: { value: "/schedules" } });
    await waitFor(() => expect(screen.getByText("عناصر الصفحة الحالية: 5")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "تغيير فيديو شرح المواعيد" }));
    expect(screen.getByLabelText(/ما الذي يشرحه الفيديو/)).toHaveValue("مواعيد المحاضرات");
    expect(screen.getByLabelText("عنوان الفيديو")).toHaveValue("شرح المواعيد");
    expect(screen.getByText("لم يتم اختيار فيديو")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/فيديو لغة الإشارة \(MP4/), { target: { files: [mp4()] } });
    expect(screen.queryByText("لم يتم اختيار فيديو")).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو" }));
    });
    expect(links.linkVideo).toHaveBeenCalledWith("sign:/schedules#مواعيد المحاضرات", "شرح المواعيد", "مواعيد المحاضرات", uploaded);
    expect(screen.getByRole("status")).toHaveTextContent("تم حفظ الفيديو الجديد لـ«مواعيد المحاضرات»");
  });

  it("is named «إدارة فيديوهات لغة الإشارة» and shows which texts have a video and which need one", async () => {
    await renderManager({ "sign:/schedules#مواعيد المحاضرات": row("sign:/schedules#مواعيد المحاضرات", "شرح المواعيد") });
    expect(screen.getByRole("heading", { name: "إدارة فيديوهات لغة الإشارة" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("الصفحة"), { target: { value: "/schedules" } });
    await waitFor(() => expect(screen.getByText("عناصر الصفحة الحالية: 5")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "تحتاج إلى فيديو (3)" })).toBeInTheDocument();
    // Texts without a video: «غير موجود – يحتاج إلى إضافة فيديو» and an «إضافة فيديو» button.
    const missing = document.querySelectorAll('[data-sign-status="missing"]');
    expect([...missing].map((item) => item.querySelector(".text-sm")?.textContent)).toEqual(["الجداول", "الجداول الدراسية", "إظهار كل الجداول"]);
    expect(missing[0]).toHaveTextContent("غير موجود – يحتاج إلى إضافة فيديو");

    fireEvent.click(screen.getByRole("button", { name: "لها فيديو (1)" }));
    const linked = document.querySelector('[data-sign-status="linked"]')!;
    expect(linked).toHaveTextContent("مواعيد المحاضرات");
    expect(linked).toHaveTextContent("الفيديو موجود");
    expect(screen.getByRole("button", { name: "تعديل أو استبدال فيديو «مواعيد المحاضرات»" })).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حذف فيديو «مواعيد المحاضرات»" }));
    });
    expect(links.unlinkVideo).toHaveBeenCalledWith("sign:/schedules#مواعيد المحاضرات");

    // «إضافة فيديو» → «رفع فيديو» → «حفظ الفيديو» links the upload to exactly that text.
    fireEvent.click(screen.getByRole("button", { name: "تحتاج إلى فيديو (3)" }));
    fireEvent.click(screen.getByRole("button", { name: "إضافة فيديو لـ«الجداول الدراسية»" }));
    expect(screen.getByLabelText(/ما الذي يشرحه الفيديو/)).toHaveValue("الجداول الدراسية");
    expect(screen.getByText("رفع فيديو")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/فيديو لغة الإشارة \(MP4/), { target: { files: [mp4()] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو" }));
    });
    expect(links.linkVideo).toHaveBeenCalledWith("sign:/schedules#الجداول الدراسية", "شرح «الجداول الدراسية»", "الجداول الدراسية", uploaded);
  });

  it("does nothing when the admin cancels «حذف»", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    await renderManager({ "sign:/schedules": row("sign:/schedules", "شرح الجداول") });
    fireEvent.click(screen.getByRole("button", { name: "إدارة فيديوهات صفحة الجداول ومواعيد المحاضرات" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حذف فيديو شرح الجداول" }));
    });
    expect(links.unlinkVideo).not.toHaveBeenCalled();
  });
});

describe("«رحلتك في ست خطوات» is managed from «إدارة فيديوهات لغة الإشارة»", () => {
  it("shows the six-step videos inside the same section", () => {
    const { container } = render(<SignPageVideosManager videos={{}} onRefresh={vi.fn(async () => {})} />);
    const section = screen.getByRole("heading", { name: "إدارة فيديوهات لغة الإشارة" }).closest("section")!;
    expect(section.querySelector("[data-guide-step-videos]")).not.toBeNull();
    expect(container.querySelectorAll("[data-guide-step-videos]")).toHaveLength(1);
  });
});
