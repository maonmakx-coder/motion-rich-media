// Hands text from the speech-to-text tool to the student portal's message
// form (complaints & suggestions to the college administration).
// Stored for this browser tab only and discarded after a few hours.

const KEY = "edusp:message-draft";
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

type Draft = { text: string; savedAt: number };

function read(): Draft | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Draft>;
    if (typeof parsed.text !== "string" || !parsed.text.trim() || typeof parsed.savedAt !== "number") return null;
    if (Date.now() - parsed.savedAt > MAX_AGE_MS) {
      window.sessionStorage.removeItem(KEY);
      return null;
    }
    return { text: parsed.text, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function saveMessageDraft(text: string) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ text: text.trim(), savedAt: Date.now() } satisfies Draft));
    return true;
  } catch {
    return false;
  }
}

/** True when there is dictated text waiting to be sent. */
export function hasMessageDraft() {
  return read() !== null;
}

/** Returns the waiting text once and removes it. */
export function takeMessageDraft() {
  const draft = read();
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
  return draft?.text ?? null;
}
