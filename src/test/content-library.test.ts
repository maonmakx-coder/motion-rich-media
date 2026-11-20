import { describe, expect, it } from "vitest";
import { ICON_TUTORIAL_TARGETS } from "@/lib/icon-tutorials";
import {
  coverage,
  iconStatuses,
  orphanRecords,
  recordsToCsv,
  saveErrorMessage,
  searchLibrary,
  toRecord,
  validateCoverFile,
  validateVideoFile,
  type TutorialRow,
} from "@/lib/content-library";

const row = (id: string, overrides: Partial<TutorialRow> = {}): TutorialRow => ({
  key: `icon-tutorial:${id}`,
  label: `شرح ${id}`,
  description: "",
  lesson: "",
  page: "icon-tutorials",
  video_path: `icon-tutorials/${id}.mp4`,
  file_name: `${id}.mp4`,
  thumbnail_path: null,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  ...overrides,
});

const records = (rows: TutorialRow[]) => rows.map(toRecord).filter((record) => record !== null);

describe("icon tutorial records", () => {
  it("keeps only saved icon tutorial videos", () => {
    expect(toRecord(row("header.search"))?.target?.label).toBe("البحث في الموقع");
    expect(toRecord(row("header.search", { video_path: null }))).toBeNull();
    expect(toRecord(row("header.search", { page: "/deaf-support" }))).toBeNull();
    expect(toRecord({ ...row("x"), key: "sign-language:video:1" })).toBeNull();
  });

  it("gives every icon of the site exactly one status and counts coverage per group", () => {
    const list = records([row("header.search"), row("header.notifications"), row("library.download")]);
    const statuses = iconStatuses(list);
    expect(statuses).toHaveLength(ICON_TUTORIAL_TARGETS.length);
    expect(statuses.filter((status) => status.record).map((status) => status.target.id)).toEqual(["header.search", "header.notifications", "library.download"]);

    const stats = coverage(list);
    expect(stats).toMatchObject({ total: ICON_TUTORIAL_TARGETS.length, linked: 3, missing: ICON_TUTORIAL_TARGETS.length - 3 });
    expect(stats.groups.find((group) => group.group === "التنقل في الموقع")).toEqual({ group: "التنقل في الموقع", total: 5, linked: 2 });
    expect(stats.groups.reduce((sum, group) => sum + group.total, 0)).toBe(ICON_TUTORIAL_TARGETS.length);
  });

  it("keeps videos of icons that were removed from the site visible instead of losing them", () => {
    const list = records([row("header.search"), row("old.removed-icon")]);
    expect(orphanRecords(list).map((record) => record.key)).toEqual(["icon-tutorial:old.removed-icon"]);
    expect(coverage(list).linked).toBe(1);
  });

  it("searches titles and icon names ignoring Arabic spelling variants, filters by group and sorts", () => {
    const list = records([
      row("accessibility.font-increase", { label: "تكبير الخط للقراءة", updated_at: "2026-11-02T10:00:00Z", created_at: "2026-11-03T10:00:00Z" }),
      row("header.search", { label: "أداة البحث", updated_at: "2026-11-05T10:00:00Z" }),
      row("library.download", { label: "بحث المكتبة وتنزيل الملفات", updated_at: "2026-11-04T10:00:00Z" }),
    ]);
    expect(searchLibrary(list, "اداة", null, "updated").map((record) => record.targetId)).toEqual(["header.search"]);
    expect(searchLibrary(list, "حجم الخط", null, "updated").map((record) => record.targetId)).toEqual(["accessibility.font-increase"]);
    expect(searchLibrary(list, "", "المكتبة والجداول", "updated").map((record) => record.targetId)).toEqual(["library.download"]);
    expect(searchLibrary(list, "", null, "updated").map((record) => record.targetId)).toEqual(["header.search", "library.download", "accessibility.font-increase"]);
    expect(searchLibrary(list, "", null, "created")[0]?.targetId).toBe("accessibility.font-increase");
    expect(searchLibrary(list, "", null, "name").map((record) => record.title)).toEqual(["أداة البحث", "بحث المكتبة وتنزيل الملفات", "تكبير الخط للقراءة"]);
  });
});

describe("upload validation", () => {
  const file = (name: string, type: string, size: number) => ({ name, type, size });

  it("accepts only MP4 videos up to 50 MB", () => {
    expect(validateVideoFile(file("sign.mp4", "video/mp4", 1024))).toBeNull();
    expect(validateVideoFile(file("SIGN.MP4", "", 1024))).toBeNull();
    expect(validateVideoFile(file("sign.mov", "video/quicktime", 1024))).toBe("يسمح برفع فيديو بصيغة MP4 فقط.");
    expect(validateVideoFile(file("sign.mp4", "video/mp4", 0))).toBe("ملف الفيديو فارغ.");
    expect(validateVideoFile(file("sign.mp4", "video/mp4", 51 * 1024 * 1024))).toContain("الحد الأقصى 50 ميجابايت");
  });

  it("accepts JPG, PNG, WEBP and AVIF covers up to 20 MB", () => {
    expect(validateCoverFile(file("c.png", "image/png", 2048))).toBeNull();
    expect(validateCoverFile(file("c.gif", "image/gif", 2048))).toContain("JPG أو PNG");
    expect(validateCoverFile(file("c.jpg", "image/jpeg", 21 * 1024 * 1024))).toContain("الحد الأقصى 20 ميجابايت");
  });
});

describe("database export and messages", () => {
  it("exports the saved data as CSV that Excel opens in Arabic", () => {
    const csv = recordsToCsv(records([row("header.search", { label: 'شرح "البحث", الجديد', description: "سطر أول\nسطر ثاني" })]));
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe("المعرّف,الأيقونة,مكان الأيقونة,عنوان الفيديو,الوصف,اسم الملف,مسار الفيديو,صورة الغلاف,تاريخ الإضافة,آخر تحديث");
    expect(lines[1]).toContain('icon-tutorial:header.search,البحث في الموقع,رأس الموقع');
    expect(csv).toContain('"شرح ""البحث"", الجديد"');
    expect(csv).toContain('"سطر أول\nسطر ثاني"');
  });

  it("explains permission problems and keeps clear Arabic server messages", () => {
    expect(saveErrorMessage(new Error("Forbidden"))).toContain("ليست لديك صلاحية");
    expect(saveErrorMessage(new Error("تم إلغاء الرفع."))).toBe("تم إلغاء الرفع، ولم يتغير أي شيء في المكتبة.");
    expect(saveErrorMessage(new Error("الأيقونة المختارة لها فيديو بالفعل. احذفه أو اختر أيقونة أخرى"))).toBe("الأيقونة المختارة لها فيديو بالفعل. احذفه أو اختر أيقونة أخرى");
    expect(saveErrorMessage(new Error("fetch failed"), "تعذر حذف الفيديو.")).toBe("تعذر حذف الفيديو.");
  });
});
