import type { SignVideoRow } from "@/lib/site.functions";
import { findSlotVideo, pageVideoKey, targetVideoKey } from "@/lib/sign-pages";

export const DEPARTMENT_VIDEO_TEXT = "فيديو القسم";

/**
 * Where a department's video can already be saved in «إدارة الفيديوهات», in order:
 * the department page's own video (sign-language explanation of the whole page), a video linked to
 * «فيديو القسم» on this page, then the video linked to the department's card on «الأقسام».
 */
export function departmentVideoKeys(slug: string, name: string) {
  const path = `/departments/${slug}`;
  return [pageVideoKey(path), targetVideoKey(path, DEPARTMENT_VIDEO_TEXT), targetVideoKey("/departments", name)];
}

/** Finds the saved video for a department; a library video named «شرح صفحة قسم …» also counts. */
export function findDepartmentVideo(videos: Record<string, SignVideoRow>, slug: string, name: string) {
  return findSlotVideo(videos, departmentVideoKeys(slug, name), `شرح صفحة قسم ${name}`, true);
}
