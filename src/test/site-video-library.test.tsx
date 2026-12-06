import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import type { SignVideoRow } from "@/lib/site.functions";

const server = vi.hoisted(() => ({
  deleted: [] as string[],
  saved: [] as Record<string, unknown>[],
  moved: [] as Record<string, unknown>[],
  uploads: [] as { key: string; details: Record<string, unknown>; file: string }[],
  failDelete: new Set<string>(),
}));
vi.mock("@/lib/admin.functions", () => ({
  deleteSignVideo: async ({ data }: { data: { key: string } }) => {
    if (server.failDelete.has(data.key)) throw new Error("fail");
    server.deleted.push(data.key);
    return { ok: true };
  },
  saveSignVideo: async ({ data }: { data: Record<string, unknown> }) => {
    server.saved.push(data);
    return { ok: true };
  },
  moveSignVideo: async ({ data }: { data: Record<string, unknown> }) => {
    server.moved.push(data);
    return { ok: true };
  },
}));
vi.mock("@/lib/sign-links-client", () => ({
  validateSignVideo: (file: File) => (/\.(mp4|webm)$/.test(file.name) ? null : "يسمح برفع فيديو MP4 أو WEBM فقط."),
  validateNewsVideo: () => null,
  uploadVideoFor: async (key: string, details: Record<string, unknown>, file: File) => {
    server.uploads.push({ key, details, file: file.name });
  },
}));
vi.mock("@/lib/public-sign-videos", () => ({ resetPublicSignVideos: vi.fn() }));

import { SiteVideoLibraryManager } from "@/components/admin/SiteVideoLibraryManager";
import { buildVideoLibrary, describeVideo, filterVideoLibrary } from "@/lib/video-library";

const row = (key: string, label: string, overrides: Partial<SignVideoRow> = {}): SignVideoRow => ({
  key, label, page: "sign-pages", description: "", lesson: "عام", video_path: `sign-pages/${key.length}-${label.length}.mp4`, file_name: "v.mp4", thumbnail_path: "sign-library-covers/c.jpg", ...overrides,
});

const INITIAL: Record<string, SignVideoRow> = Object.fromEntries([
  row("sign:/", "شرح صفحة الرئيسية", { lesson: "الصفحة كاملة", video_path: "sign-library/home.mp4" }),
  row("sign-library:a", "شرح صفحة الرئيسية", { page: "sign-library", video_path: "sign-library/home.mp4" }),
  row("sign:/guide#التنسيق", "شرح الخطوة ١: التنسيق"),
  row("sign:/guide#اختبارات القدرات", "شرح الخطوة ٢: اختبارات القدرات"),
  row("sign:/guide#تجهيز الأوراق", "شرح الخطوة ٣: تجهيز الأوراق"),
  row("sign:/guide#نظام الفرق", "شرح نظام الفرق"),
  row("icon-tutorial:gallery.open-photo", "شرح استخدام فتح صورة من المعرض", { page: "icon-tutorials" }),
  row("news-video:n1", "حفل الكلية الموسيقي", { page: "news-videos", video_path: "news-videos/n1.mp4" }),
  row("lecture-video:l1", "الماده", { page: "lecture-videos", lesson: "تكنولوجيا التعليم – الفرقة الأولى" }),
].map((item) => [item.key, item]));

function Harness() {
  const [videos, setVideos] = useState(INITIAL);
  const refresh = async () => {
    // As the database after the server calls: deleted rows are gone, renamed / moved rows updated.
    setVideos((current) => {
      const next = { ...current };
      for (const key of server.deleted) delete next[key];
      for (const saved of server.saved) next[saved["key"] as string] = { ...next[saved["key"] as string]!, label: saved["label"] as string };
      for (const moved of server.moved) {
        const item = next[moved["from"] as string];
        if (item) {
          delete next[moved["from"] as string];
          next[moved["to"] as string] = { ...item, key: moved["to"] as string };
        }
      }
      return next;
    });
  };
  return <SiteVideoLibraryManager videos={videos} onRefresh={refresh} />;
}

const flush = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
});
const item = (name: string) => screen.getByRole("heading", { name }).closest("li")!;

beforeEach(() => {
  server.deleted = [];
  server.saved = [];
  server.moved = [];
  server.uploads = [];
  server.failDelete = new Set();
});

describe("library model", () => {
  it("organises every video by section and place, keeping the name as on the site", () => {
    const entries = buildVideoLibrary(INITIAL);
    expect(entries).toHaveLength(Object.keys(INITIAL).length);
    expect(describeVideo(INITIAL["sign:/guide#التنسيق"]!)).toMatchObject({ section: "guide-steps", path: "/guide", siteText: "التنسيق", name: "شرح الخطوة ١: التنسيق", movable: true });
    expect(describeVideo(INITIAL["sign:/guide#نظام الفرق"]!)).toMatchObject({ section: "elements", place: "دليل الطالب الجديد" });
    expect(describeVideo(INITIAL["sign:/"]!)).toMatchObject({ section: "pages", place: "الرئيسية", siteText: null });
    expect(describeVideo(INITIAL["sign-library:a"]!)).toMatchObject({ section: "uploads", movable: true });
    // «شرح الأيقونات» was removed: a leftover video of it is not shown anywhere on the site.
    expect(describeVideo(INITIAL["icon-tutorial:gallery.open-photo"]!)).toMatchObject({ section: "other", movable: false });
    expect(describeVideo(INITIAL["news-video:n1"]!)).toMatchObject({ section: "news", movable: false });
    expect(filterVideoLibrary(entries, "اختبارات", "all").map((entry) => entry.key)).toEqual(["sign:/guide#اختبارات القدرات"]);
    expect(filterVideoLibrary(entries, "", "guide-steps")).toHaveLength(3);
  });
});

describe("admin: «مكتبة فيديوهات الموقع»", () => {
  it("lists every video with its thumbnail, section and actions", () => {
    render(<Harness />);
    expect(screen.getByRole("heading", { name: "مكتبة فيديوهات الموقع" })).toBeInTheDocument();
    expect(screen.getByText(/عدد الفيديوهات: ٩/)).toBeInTheDocument();
    const step = item("شرح الخطوة ١: التنسيق");
    expect(step.querySelector("img")?.getAttribute("src")).toContain("sign-library-covers/c.jpg");
    expect(within(step).getByText("خطوات التقديم «رحلتك في ست خطوات»")).toBeInTheDocument();
    for (const name of ["تشغيل", "تعديل", "استبدال", "نقل", "حذف"]) expect(within(step).getByRole("button", { name: new RegExp(name) })).toBeInTheDocument();
    expect(within(item("حفل الكلية الموسيقي")).queryByRole("button", { name: /نقل/ })).not.toBeInTheDocument();
  });

  it("searches by name and filters by section", () => {
    render(<Harness />);
    fireEvent.change(screen.getByPlaceholderText("ابحث عن فيديو باسمه..."), { target: { value: "الموسيقي" } });
    expect(within(screen.getByRole("list", { name: "فيديوهات الموقع" })).getAllByRole("listitem")).toHaveLength(1);
    fireEvent.change(screen.getByPlaceholderText("ابحث عن فيديو باسمه..."), { target: { value: "" } });
    fireEvent.change(screen.getByRole("combobox", { name: "تصفية حسب القسم" }), { target: { value: "guide-steps" } });
    expect(within(screen.getByRole("list", { name: "فيديوهات الموقع" })).getAllByRole("listitem").map((li) => li.querySelector("h3")?.textContent)).toEqual([
      "شرح الخطوة ٢: اختبارات القدرات", "شرح الخطوة ١: التنسيق", "شرح الخطوة ٣: تجهيز الأوراق",
    ].sort((a, b) => a.localeCompare(b, "ar")));
  });

  it("deletes only the two selected videos, after confirming, and updates the list", async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("checkbox", { name: "تحديد شرح الخطوة ٢: اختبارات القدرات" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "تحديد شرح الخطوة ٣: تجهيز الأوراق" }));
    expect(screen.getByText("المحدد: ٢")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /حذف المحدد/ }));
    // Nothing is deleted before the administrator confirms.
    expect(server.deleted).toEqual([]);
    const confirm = screen.getByRole("alertdialog");
    expect(within(confirm).getByText("شرح الخطوة ٢: اختبارات القدرات")).toBeInTheDocument();
    expect(within(confirm).getByText("شرح الخطوة ٣: تجهيز الأوراق")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(confirm).getByRole("button", { name: /نعم، احذف/ }));
    });
    await flush();
    expect(server.deleted.sort()).toEqual(["sign:/guide#اختبارات القدرات", "sign:/guide#تجهيز الأوراق"]);
    expect(screen.queryByRole("heading", { name: "شرح الخطوة ٢: اختبارات القدرات" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "شرح الخطوة ١: التنسيق" })).toBeInTheDocument();
    expect(screen.getByText(/عدد الفيديوهات: ٧/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("لم تتغير أي فيديوهات أخرى");
  });

  it("cancelling the confirmation deletes nothing", () => {
    render(<Harness />);
    fireEvent.click(within(item("حفل الكلية الموسيقي")).getByRole("button", { name: /حذف/ }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "إلغاء" }));
    expect(server.deleted).toEqual([]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("reports a video that could not be deleted and keeps it selected", async () => {
    server.failDelete.add("news-video:n1");
    render(<Harness />);
    fireEvent.click(screen.getByRole("checkbox", { name: "تحديد حفل الكلية الموسيقي" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "تحديد الماده" }));
    fireEvent.click(screen.getByRole("button", { name: /حذف المحدد/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /نعم، احذف/ }));
    });
    await flush();
    expect(server.deleted).toEqual(["lecture-video:l1"]);
    expect(screen.getByRole("alert")).toHaveTextContent("تعذر حذف: حفل الكلية الموسيقي");
    expect(screen.getByRole("checkbox", { name: "تحديد حفل الكلية الموسيقي" })).toBeChecked();
  });

  it("renames a video, keeping its file and place", async () => {
    render(<Harness />);
    fireEvent.click(within(item("شرح نظام الفرق")).getByRole("button", { name: /تعديل/ }));
    fireEvent.change(screen.getByLabelText("اسم الفيديو"), { target: { value: "نظام الفرق الدراسية" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الاسم" }));
    });
    await flush();
    expect(server.saved).toEqual([expect.objectContaining({ key: "sign:/guide#نظام الفرق", label: "نظام الفرق الدراسية", video_path: INITIAL["sign:/guide#نظام الفرق"]!.video_path })]);
    expect(screen.getByRole("heading", { name: "نظام الفرق الدراسية" })).toBeInTheDocument();
  });

  it("replaces a video in the same place", async () => {
    render(<Harness />);
    fireEvent.click(within(item("شرح الخطوة ١: التنسيق")).getByRole("button", { name: /استبدال/ }));
    fireEvent.change(screen.getByLabelText("الفيديو الجديد لـشرح الخطوة ١: التنسيق"), { target: { files: [new File(["x"], "new.mp4", { type: "video/mp4" })] } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "حفظ الفيديو الجديد" }));
    });
    await flush();
    expect(server.uploads).toEqual([{ key: "sign:/guide#التنسيق", file: "new.mp4", details: expect.objectContaining({ label: "شرح الخطوة ١: التنسيق", page: "sign-pages", folder: "sign-pages" }) }]);
  });

  it("moves a video to another page or text, and refuses a place that already has one", async () => {
    render(<Harness />);
    fireEvent.click(within(item("شرح نظام الفرق")).getByRole("button", { name: /نقل/ }));
    fireEvent.change(screen.getByLabelText(/النص على الموقع \(فارغ/), { target: { value: "التنسيق" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "نقل الفيديو" }));
    });
    expect(server.moved).toEqual([]);
    expect(screen.getByRole("alert")).toHaveTextContent("يوجد فيديو محفوظ بالفعل");
    fireEvent.change(screen.getByLabelText("نقل إلى صفحة"), { target: { value: "/departments" } });
    fireEvent.change(screen.getByLabelText(/النص على الموقع \(فارغ/), { target: { value: "نظام الفرق" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "نقل الفيديو" }));
    });
    await flush();
    expect(server.moved).toEqual([{ from: "sign:/guide#نظام الفرق", to: "sign:/departments#نظام الفرق", lesson: "نظام الفرق" }]);
    expect(within(item("شرح نظام الفرق")).getByText(/^الأقسام/)).toBeInTheDocument();
  });

  it("adds a new video to a page text", async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "إضافة فيديو جديد" }));
    const form = screen.getByRole("form", { name: "إضافة فيديو جديد" });
    fireEvent.change(within(form).getByLabelText("اسم الفيديو (كما يظهر في الموقع)"), { target: { value: "شرح الفرقة الأولى" } });
    fireEvent.change(within(form).getByLabelText("الصفحة"), { target: { value: "/guide" } });
    fireEvent.change(within(form).getByLabelText(/النص على الموقع الذي يشرحه/), { target: { value: "الفرقة الأولى" } });
    fireEvent.change(within(form).getByLabelText("ملف الفيديو الجديد (MP4)"), { target: { files: [new File(["x"], "y1.mp4", { type: "video/mp4" })] } });
    await act(async () => {
      fireEvent.click(within(form).getByRole("button", { name: /حفظ الفيديو/ }));
    });
    await flush();
    expect(server.uploads).toEqual([{ key: "sign:/guide#الفرقة الأولى", file: "y1.mp4", details: expect.objectContaining({ label: "شرح الفرقة الأولى", lesson: "الفرقة الأولى", page: "sign-pages" }) }]);
  });

  it("plays a video", () => {
    render(<Harness />);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
    fireEvent.click(within(item("حفل الكلية الموسيقي")).getByRole("button", { name: /تشغيل/ }));
    expect(screen.getByRole("dialog").querySelector("video")?.getAttribute("src")).toBe("/api/public/media/sign-videos/news-videos/n1.mp4");
  });
});
