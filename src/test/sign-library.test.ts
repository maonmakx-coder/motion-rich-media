import { describe, expect, it } from "vitest";
import {
  LIBRARY_HIDDEN_PAGE,
  LIBRARY_PAGE,
  filterVideos,
  groupByTopic,
  newLibraryKey,
  parseTopics,
  serializeTopics,
  sortVideos,
  toLibraryVideo,
  validateCoverFile,
  validateVideoFile,
  type LibraryVideo,
  type SignTopic,
  type SignVideoDbRow,
} from "@/lib/sign-library";

const topics: SignTopic[] = [
  { id: "t-alpha", name: "الحروف الأبجدية", description: "" },
  { id: "t-family", name: "الأسرة", description: "" },
  { id: "t-empty", name: "المشاعر", description: "" },
];

function video(key: string, title: string, topicId: string, createdAt: string, published = true): LibraryVideo {
  return { key, title, description: "", topicId, published, videoPath: `${key}.mp4`, fileName: "v.mp4", thumbnailPath: null, createdAt, updatedAt: createdAt };
}

const videos = [
  video("a", "حرف الألف", "t-alpha", "2026-11-01T10:00:00Z"),
  video("b", "الأم", "t-family", "2026-11-10T10:00:00Z"),
  video("c", "الأب", "t-family", "2026-11-05T10:00:00Z"),
];

describe("sign-language library rules", () => {
  it("accepts only MP4 videos up to 50 MB", () => {
    expect(validateVideoFile({ name: "alif.mp4", type: "video/mp4", size: 1000 })).toBeNull();
    expect(validateVideoFile({ name: "alif.mov", type: "video/quicktime", size: 1000 })).toMatch(/MP4/);
    expect(validateVideoFile({ name: "alif.mp4", type: "video/webm", size: 1000 })).toMatch(/MP4/);
    expect(validateVideoFile({ name: "big.mp4", type: "video/mp4", size: 51 * 1024 * 1024 })).toMatch(/50 ميجابايت/);
    expect(validateVideoFile({ name: "empty.mp4", type: "video/mp4", size: 0 })).toMatch(/فارغ/);
  });

  it("accepts JPG, PNG or WEBP covers up to 5 MB", () => {
    expect(validateCoverFile({ name: "c.jpg", type: "image/jpeg", size: 1000 })).toBeNull();
    expect(validateCoverFile({ name: "c.gif", type: "image/gif", size: 1000 })).toMatch(/JPG/);
    expect(validateCoverFile({ name: "c.png", type: "image/png", size: 6 * 1024 * 1024 })).toMatch(/5 ميجابايت/);
  });

  it("reads and writes the topic list safely", () => {
    expect(parseTopics(serializeTopics(topics))).toEqual(topics);
    expect(parseTopics("not json")).toEqual([]);
    expect(parseTopics(JSON.stringify([{ id: "x", name: "  " }, { id: "y", name: "الأرقام" }, { id: "y", name: "مكرر" }]))).toEqual([
      { id: "y", name: "الأرقام", description: "" },
    ]);
  });

  it("only treats finished library rows as videos, and reads publication state", () => {
    const row: SignVideoDbRow = { key: newLibraryKey(), label: "صباح الخير", description: "تحية", lesson: "t-greet", page: LIBRARY_PAGE, video_path: "sign-language/x.mp4", file_name: "x.mp4", thumbnail_path: null, created_at: "2026-11-18T00:00:00Z", updated_at: "2026-11-18T00:00:00Z" };
    expect(toLibraryVideo(row)).toMatchObject({ title: "صباح الخير", topicId: "t-greet", published: true });
    expect(toLibraryVideo({ ...row, page: LIBRARY_HIDDEN_PAGE })?.published).toBe(false);
    expect(toLibraryVideo({ ...row, video_path: null })).toBeNull(); // no upload yet
    expect(toLibraryVideo({ ...row, key: "deaf-support:term:1" })).toBeNull(); // other site videos
  });

  it("searches names, descriptions and topics, ignoring Arabic spelling variants", () => {
    expect(filterVideos(videos, topics, "الام", null).map((v) => v.key)).toEqual(["b"]);
    expect(filterVideos(videos, topics, "الأسرة", null).map((v) => v.key)).toEqual(["b", "c"]);
    expect(filterVideos(videos, topics, "", "t-alpha").map((v) => v.key)).toEqual(["a"]);
    expect(filterVideos(videos, topics, "غير موجود", null)).toEqual([]);
  });

  it("shows the newest videos first, or by name", () => {
    expect(sortVideos(videos, "newest").map((v) => v.key)).toEqual(["b", "c", "a"]);
    expect(sortVideos(videos, "oldest").map((v) => v.key)).toEqual(["a", "c", "b"]);
    expect(sortVideos(videos, "name").map((v) => v.title)).toEqual(["الأب", "الأم", "حرف الألف"]);
  });

  it("groups videos by topic in the administrator's order and skips empty topics", () => {
    const groups = groupByTopic(videos, topics);
    expect(groups.map((g) => g.topic?.name)).toEqual(["الحروف الأبجدية", "الأسرة"]);
    expect(groups[1]!.videos.map((v) => v.title)).toEqual(["الأب", "الأم"]);
  });
});
