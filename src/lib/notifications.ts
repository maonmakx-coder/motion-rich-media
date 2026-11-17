// Visual notifications (no sound) built from the college's published news.
// Read state is kept per browser, so no student data or database change is needed.

export type SiteNotification = {
  id: string;
  title: string;
  body: string;
  tag: string;
  published_on: string;
  urgent: boolean;
};

const READ_KEY = "edusp:notifications:read";
/** Older news is considered already read on a first visit, so the badge stays meaningful. */
export const NOTIFICATION_WINDOW_DAYS = 30;
export const NOTIFICATION_LIMIT = 20;

export function loadReadIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(READ_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

export function saveReadIds(ids: Set<string>, keep: string[]) {
  try {
    // Only remember ids that still exist so storage does not grow forever.
    const kept = keep.filter((id) => ids.has(id));
    window.localStorage.setItem(READ_KEY, JSON.stringify(kept));
  } catch {
    /* private mode or blocked storage: read state lasts for this visit only */
  }
}

export function isRecent(publishedOn: string, now = Date.now()) {
  const time = new Date(publishedOn).getTime();
  if (Number.isNaN(time)) return false;
  return now - time <= NOTIFICATION_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

export function isUnread(item: SiteNotification, readIds: Set<string>, now = Date.now()) {
  return !readIds.has(item.id) && isRecent(item.published_on, now);
}

export function formatNotificationDate(publishedOn: string) {
  const date = new Date(publishedOn);
  if (Number.isNaN(date.getTime())) return publishedOn;
  return date.toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" });
}
