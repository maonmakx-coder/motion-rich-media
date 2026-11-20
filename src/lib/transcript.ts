// Pure helpers that turn browser speech-recognition results into clean text:
// only the words the speaker said, in order, without repeats caused by the
// browser re-sending earlier results (common on Android Chrome and Safari).

type Alternative = { transcript: string };
export type RecognitionResultLike = ArrayLike<Alternative> & { isFinal: boolean };

/** Removes invisible direction marks and extra spaces; never changes words. */
export function cleanSpeechText(text: string) {
  return text
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Comparison key for one word: ignores tashkeel, tatweel and alef/ya/ta-marbuta spelling variants. */
function wordKey(word: string) {
  return word
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[.,،؛;:!?؟"'«»()-]/g, "")
    .toLowerCase();
}

function words(text: string) {
  return text ? text.split(" ") : [];
}

function sameWords(a: string[], b: string[]) {
  return a.length === b.length && a.every((word, i) => wordKey(word) === wordKey(b[i] ?? ""));
}

/**
 * Appends `next` to `base`, dropping words that are already at the end of
 * `base` (an overlap of two or more words). Single repeated words such as
 * "لا لا" are kept, because people really say them.
 */
export function mergeTranscript(base: string, next: string) {
  const a = words(cleanSpeechText(base));
  const b = words(cleanSpeechText(next));
  if (a.length === 0) return b.join(" ");
  if (b.length === 0) return a.join(" ");
  const maxOverlap = Math.min(8, a.length, b.length);
  for (let k = maxOverlap; k >= 2; k--) {
    if (sameWords(a.slice(-k), b.slice(0, k))) return [...a, ...b.slice(k)].join(" ");
  }
  return [...a, ...b].join(" ");
}

/** Adds one recognition result to the text of the current session. */
function appendResult(acc: string, transcript: string) {
  const a = words(acc);
  const b = words(transcript);
  if (a.length === 0) return transcript;
  // Cumulative result (Android): the new result repeats everything so far and adds to it.
  if (b.length > a.length && sameWords(b.slice(0, a.length), a)) return transcript;
  // The same phrase delivered twice.
  if (b.length >= 2 && b.length <= a.length && sameWords(a.slice(-b.length), b)) return acc;
  return mergeTranscript(acc, transcript);
}

/**
 * Builds the text of one recognition session from the browser's full result
 * list. Rebuilding (instead of appending per event) means a result can never
 * be counted twice, whatever the browser does with `resultIndex`.
 */
export function buildSessionTranscript(results: ArrayLike<RecognitionResultLike>) {
  let final = "";
  let interim = "";
  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const transcript = cleanSpeechText(result?.[0]?.transcript ?? "");
    if (!transcript) continue;
    if (result?.isFinal) final = appendResult(final, transcript);
    else interim = appendResult(interim, transcript);
  }
  // Some browsers repeat the confirmed words at the start of the live guess.
  if (final && interim) {
    const f = words(final);
    const g = words(interim);
    if (g.length >= f.length && sameWords(g.slice(0, f.length), f)) interim = g.slice(f.length).join(" ");
  }
  return { final, interim };
}

/**
 * Adds newly recognised spoken words to the text box, which also holds what the person types.
 * Spoken words go at the end: on the same line when the box still ends with the previous spoken
 * words (`continueSpoken`), otherwise on a new line after the typed text. Nothing is replaced.
 */
export function appendSpokenText(current: string, words: string, continueSpoken: boolean) {
  const spoken = cleanSpeechText(words);
  if (!spoken) return current;
  if (!current.trim()) return spoken;
  if (continueSpoken) return `${current.replace(/[ \t]+$/, "")} ${spoken}`;
  const base = current.replace(/[ \t]+$/, "");
  return `${base}${base.endsWith("\n") ? "" : "\n"}${spoken}`;
}
