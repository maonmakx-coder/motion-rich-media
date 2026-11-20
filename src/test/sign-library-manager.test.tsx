import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryVideo, SignTopic } from "@/lib/sign-library";

const server = vi.hoisted(() => ({ saveSignVideo: vi.fn(), deleteSignVideo: vi.fn() }));
vi.mock("@/lib/admin.functions", () => server);

const client = vi.hoisted(() => ({
  uploads: [] as Array<{ bucket: string; path: string; type: string }>,
  uploadWithProgress: vi.fn(),
  removeUploadedFiles: vi.fn(),
  saveSignTopics: vi.fn(),
  captureVideoCover: vi.fn(),
}));
vi.mock("@/lib/sign-library-client", () => ({
  uploadWithProgress: client.uploadWithProgress,
  removeUploadedFiles: client.removeUploadedFiles,
  saveSignTopics: client.saveSignTopics,
  captureVideoCover: client.captureVideoCover,
}));

import { SignLibraryManager } from "@/components/sign-language/SignLibraryManager";

const topics: SignTopic[] = [
  { id: "t-alpha", name: "الحروف الأبجدية", description: "" },
  { id: "t-family", name: "الأسرة", description: "" },
];

const existing: LibraryVideo = {
  key: "sign-language:video:1",
  title: "الأم",
  description: "إشارة الأم",
  topicId: "t-family",
  published: true,
  videoPath: "sign-language/old.mp4",
  fileName: "mother.mp4",
  thumbnailPath: "sign-language-covers/old.jpg",
  createdAt: "2026-11-10T10:00:00Z",
  updatedAt: "2026-11-10T10:00:00Z",
};

const mp4 = (name = "alif.mp4", size = 2048) => new File([new Uint8Array(size)], name, { type: "video/mp4" });

let onVideosChanged: ReturnType<typeof vi.fn>;
let onTopicsChanged: ReturnType<typeof vi.fn>;

function renderManager(videos: LibraryVideo[] = [existing], list = topics) {
  return render(<SignLibraryManager videos={videos} topics={list} onVideosChanged={onVideosChanged as never} onTopicsChanged={onTopicsChanged as never} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  client.uploads = [];
  onVideosChanged = vi.fn(async () => {});
  onTopicsChanged = vi.fn();
  client.uploadWithProgress.mockImplementation((bucket: string, path: string, _file: Blob, type: string, onProgress: (n: number) => void) => {
    client.uploads.push({ bucket, path, type });
    onProgress(0.5);
    return { promise: Promise.resolve().then(() => onProgress(1)), abort: vi.fn() };
  });
  client.captureVideoCover.mockResolvedValue(new Blob(["jpg"], { type: "image/jpeg" }));
  server.saveSignVideo.mockResolvedValue({ ok: true });
  server.deleteSignVideo.mockResolvedValue({ ok: true });
  client.saveSignTopics.mockResolvedValue(undefined);
  Element.prototype.scrollIntoView = vi.fn();
});

async function fillNewVideo({ title = "حرف الألف", file = mp4() }: { title?: string; file?: File | null } = {}) {
  fireEvent.click(screen.getByRole("button", { name: /إضافة فيديو جديد/ }));
  if (file) fireEvent.change(screen.getByLabelText("اختيار ملف الفيديو"), { target: { files: [file] } });
  fireEvent.change(screen.getByLabelText("اسم الموضوع أو الكلمة أو الجملة"), { target: { value: title } });
  fireEvent.change(screen.getByLabelText("القسم أو الموضوع التابع له"), { target: { value: "t-alpha" } });
  fireEvent.change(screen.getByLabelText("وصف الفيديو"), { target: { value: "طريقة الإشارة لحرف الألف" } });
}

describe("sign-language video manager (content administrator)", () => {
  it("uploads a new MP4 to storage, saves its data and links it to its topic", async () => {
    renderManager();
    await fillNewVideo();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /رفع وحفظ الفيديو/ }));
    });
    await screen.findByText("تم رفع الفيديو وحفظه ونشره للطلاب بنجاح.");

    expect(client.uploads[0]).toMatchObject({ bucket: "sign-videos", type: "video/mp4" });
    expect(client.uploads[0]!.path).toMatch(/^sign-language\/[0-9a-f-]+\.mp4$/);
    // No cover chosen: a frame from the video becomes the cover.
    expect(client.uploads[1]).toMatchObject({ bucket: "site-media", type: "image/jpeg" });
    const saved = server.saveSignVideo.mock.calls[0]![0].data;
    expect(saved).toMatchObject({
      label: "حرف الألف",
      description: "طريقة الإشارة لحرف الألف",
      lesson: "t-alpha",
      page: "sign-language",
      video_path: client.uploads[0]!.path,
      file_name: "alif.mp4",
      thumbnail_path: client.uploads[1]!.path,
    });
    expect(saved.key).toMatch(/^sign-language:video:/);
    expect(onVideosChanged).toHaveBeenCalled();
  });

  it("uses the administrator's own cover and can save the video hidden", async () => {
    renderManager();
    await fillNewVideo();
    fireEvent.change(screen.getByLabelText("اختيار صورة الغلاف"), { target: { files: [new File(["p"], "cover.png", { type: "image/png" })] } });
    fireEvent.click(screen.getByRole("button", { name: /مخفي مؤقتًا/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /رفع وحفظ الفيديو/ }));
    });
    await screen.findByText(/تم رفع الفيديو وحفظه مخفيًا/);
    expect(client.captureVideoCover).not.toHaveBeenCalled();
    expect(client.uploads[1]).toMatchObject({ bucket: "site-media", type: "image/png" });
    expect(client.uploads[1]!.path).toMatch(/\.png$/);
    expect(server.saveSignVideo.mock.calls[0]![0].data.page).toBe("sign-language:hidden");
  });

  it("rejects files that are not MP4 and requires a video and topic", async () => {
    renderManager();
    fireEvent.click(screen.getByRole("button", { name: /إضافة فيديو جديد/ }));
    fireEvent.change(screen.getByLabelText("اختيار ملف الفيديو"), { target: { files: [new File(["x"], "clip.mov", { type: "video/quicktime" })] } });
    expect(screen.getByRole("alert")).toHaveTextContent("يجب أن يكون الفيديو بصيغة MP4.");

    fireEvent.change(screen.getByLabelText("اسم الموضوع أو الكلمة أو الجملة"), { target: { value: "حرف الباء" } });
    await act(async () => {
      fireEvent.submit(screen.getByRole("button", { name: /رفع وحفظ الفيديو/ }).closest("form")!);
    });
    expect(screen.getByRole("alert")).toHaveTextContent("اختر ملف الفيديو بصيغة MP4.");
    expect(client.uploadWithProgress).not.toHaveBeenCalled();
    expect(server.saveSignVideo).not.toHaveBeenCalled();
  });

  it("removes the uploaded files if saving the data fails", async () => {
    server.saveSignVideo.mockRejectedValue(new Error("تعذر حفظ بيانات الفيديو"));
    renderManager();
    await fillNewVideo();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /رفع وحفظ الفيديو/ }));
    });
    await screen.findByText("تعذر حفظ بيانات الفيديو");
    expect(client.removeUploadedFiles).toHaveBeenCalledWith("sign-videos", [client.uploads[0]!.path]);
    expect(client.removeUploadedFiles).toHaveBeenCalledWith("site-media", [client.uploads[1]!.path]);
    expect(onVideosChanged).not.toHaveBeenCalled();
  });

  it("explains a permission refusal from the server", async () => {
    server.saveSignVideo.mockRejectedValue(new Error("Forbidden"));
    renderManager();
    await fillNewVideo();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /رفع وحفظ الفيديو/ }));
    });
    await screen.findByText(/ليست لديك صلاحية إدارة فيديوهات لغة الإشارة/);
  });

  it("edits a video's details without re-uploading its files", async () => {
    renderManager();
    fireEvent.click(screen.getByRole("button", { name: /^تعديل$/ }));
    expect(screen.getByLabelText("اسم الموضوع أو الكلمة أو الجملة")).toHaveValue("الأم");
    fireEvent.change(screen.getByLabelText("اسم الموضوع أو الكلمة أو الجملة"), { target: { value: "الأم (ماما)" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /حفظ التعديلات/ }));
    });
    await screen.findByText("تم حفظ التعديلات بنجاح.");
    expect(client.uploadWithProgress).not.toHaveBeenCalled();
    const saved = server.saveSignVideo.mock.calls[0]![0].data;
    expect(saved).toMatchObject({ key: existing.key, label: "الأم (ماما)", lesson: "t-family", video_path: "sign-language/old.mp4", file_name: "mother.mp4" });
    expect(saved).not.toHaveProperty("thumbnail_path"); // keep the current cover
  });

  it("hides and publishes a video", async () => {
    renderManager();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^إخفاء$/ }));
    });
    await screen.findByText("تم إخفاء «الأم» مؤقتًا عن الطلاب.");
    expect(server.saveSignVideo.mock.calls[0]![0].data).toMatchObject({ key: existing.key, page: "sign-language:hidden", video_path: existing.videoPath });
  });

  it("deletes a video and its files only after confirmation", async () => {
    renderManager();
    fireEvent.click(screen.getByRole("button", { name: /^حذف$/ }));
    expect(server.deleteSignVideo).not.toHaveBeenCalled();
    const confirm = screen.getByRole("group", { name: "تأكيد حذف الأم" });
    await act(async () => {
      fireEvent.click(within(confirm).getByRole("button", { name: /تأكيد الحذف/ }));
    });
    await screen.findByText("تم حذف «الأم» وملفاته من التخزين.");
    expect(server.deleteSignVideo).toHaveBeenCalledWith({ data: { key: existing.key } });
  });

  it("adds topics without code and refuses to delete a topic that has videos", async () => {
    renderManager();
    fireEvent.change(screen.getByLabelText("اسم الموضوع الجديد"), { target: { value: "الألوان" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /إضافة موضوع/ }));
    });
    await waitFor(() => expect(client.saveSignTopics).toHaveBeenCalled());
    const savedTopics = client.saveSignTopics.mock.calls[0]![0] as SignTopic[];
    expect(savedTopics.map((t) => t.name)).toEqual(["الحروف الأبجدية", "الأسرة", "الألوان"]);
    expect(onTopicsChanged).toHaveBeenCalledWith(savedTopics);

    fireEvent.click(screen.getByRole("button", { name: "حذف موضوع الأسرة" }));
    expect(screen.getByText(/لا يمكن حذف «الأسرة» لأن به 1 فيديو/)).toBeInTheDocument();
    expect(client.saveSignTopics).toHaveBeenCalledTimes(1);
  });

  it("offers the suggested topics when they are missing", async () => {
    renderManager([], []);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "إضافة الموضوعات المقترحة" }));
    });
    const savedTopics = client.saveSignTopics.mock.calls[0]![0] as SignTopic[];
    expect(savedTopics.map((t) => t.name)).toEqual(["الحروف الأبجدية", "الأرقام", "التحية والتعارف", "الأسرة", "المشاعر"]);
  });
});
