// Translates the text of the page in place (Arabic → English) and puts the Arabic back on demand.
// It works on what is on the screen, so it covers every page, the content loaded from the database
// and text that appears later (new pages, opened windows). Pictures, videos and layout are left
// alone; only text and the readable labels of elements (placeholder, title, aria-label, alt) change.
//
// Speed: known translations (kept in the browser) are shown at once; the text on the screen is
// asked for first, in small requests sent side by side and shown as each answer arrives; text
// further down the page is asked for only when the visitor scrolls near it.

import { FIXED_ENGLISH } from "@/lib/fixed-translations";

export type SiteLanguage = "ar" | "en";
/** English for each text, or null for a text the server could not translate yet (asked again later). */
type Translate = (texts: string[]) => Promise<Array<string | null>>;

const ARABIC = /[\u0600-\u06FF]/;
/** Arabic letters (not only Arabic digits and punctuation). */
const ARABIC_LETTERS = /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF]/;
const LOCAL_SIGNS: Record<string, string> = { "\u066B": ".", "\u066C": ",", "\u060C": ",", "\u061B": ";", "\u061F": "?", "\u066A": "%" };

/** Numbers and signs only («١٤», «٧٪»): written in English digits here, without asking the server. */
function localEnglish(text: string) {
  if (ARABIC_LETTERS.test(text)) return undefined;
  return text
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(((d.charCodeAt(0) - 0x0660) % 0x90) % 10))
    .replace(/[\u066B\u066C\u060C\u061B\u061F\u066A]/g, (c) => LOCAL_SIGNS[c] ?? c);
}
const ATTRIBUTES = ["placeholder", "title", "aria-label", "alt"] as const;
const SKIP = "script,style,noscript,textarea,code,pre,[data-no-translate],[contenteditable='true']";
const STORE_KEY = "site-translations-en";
const STORE_LIMIT = 4000;
const BATCH_TEXTS = 30;
const BATCH_CHARS = 4000;
/** Requests at a time: few, so the translation service is not asked too much at once («busy»). */
const PARALLEL = 2;
/** Waits before asking again after a failure: 1.5 s, 3 s, 6 s … up to 20 s. */
const retryDelay = (failures: number) => Math.min(1500 * 2 ** (failures - 1), 20_000);
/** Failures in a row before the visitor is told (the earlier ones are retried quietly). */
const TELL_AFTER = 3;
/** How far outside the screen text is already translated (pixels). */
const NEAR = 600;

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return new Map<string, string>(raw ? (JSON.parse(raw) as Array<[string, string]>) : []);
  } catch {
    return new Map<string, string>();
  }
}

/** Leading and trailing spaces are kept as they are; only the words in between are translated. */
function split(value: string) {
  const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(value)!;
  return { before: match[1]!, core: match[2]!, after: match[3]! };
}

export class PageTranslator {
  private language: SiteLanguage = "ar";
  private readonly known: Map<string, string>;
  /** Text shown by us → its Arabic original, per text node. */
  private readonly textOriginals = new Map<Text, { original: string; shown: string }>();
  private readonly attributeOriginals = new Map<Element, Map<string, { original: string; shown: string }>>();
  private readonly waiting = new Set<string>();
  private readonly inflight = new Set<string>();
  /** Elements whose text waits until they come near the screen. */
  private readonly later = new Set<Element>();
  private scroller: IntersectionObserver | null = null;
  private applyFrame = 0;
  private pausedUntil = 0;
  private failures = 0;
  private retryTimer = 0;
  private observer: MutationObserver | null = null;
  private timer = 0;
  private applying = false;
  private saveTimer = 0;

  constructor(
    private readonly translate: Translate,
    private readonly onProblem: (problem: string | null) => void,
    private readonly onBusy: (busy: boolean) => void,
  ) {
    this.known = loadStore();
    // Keep what was learned even when the visitor leaves the page right away.
    window.addEventListener("pagehide", () => this.saveNow());
  }

  setLanguage(language: SiteLanguage) {
    if (language === this.language) return;
    this.language = language;
    if (language === "en") {
      this.translateTitle();
      this.translateWithin(document.body);
      this.watch();
    } else {
      this.observer?.disconnect();
      this.observer = null;
      this.scroller?.disconnect();
      this.scroller = null;
      this.later.clear();
      window.clearTimeout(this.timer);
      window.clearTimeout(this.retryTimer);
      this.retryTimer = 0;
      this.failures = 0;
      this.pausedUntil = 0;
      this.onProblem(null);
      window.cancelAnimationFrame(this.applyFrame);
      this.applyFrame = 0;
      this.waiting.clear();
      this.onBusy(false);
      this.restore();
    }
  }

  stop() {
    this.setLanguage("ar");
  }

  private skipped(element: Element | null) {
    return !element || Boolean(element.closest(SKIP));
  }

  /** Whether the element is on the screen or close to it (hidden elements wait until shown). */
  private near(element: Element) {
    if (element.closest("head") || typeof IntersectionObserver === "undefined") return true;
    if (this.later.has(element)) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    return rect.bottom > -NEAR && rect.top < window.innerHeight + NEAR;
  }

  /** Text of this element is asked for when the element comes near the screen. */
  private wait(element: Element) {
    if (this.later.has(element)) return;
    this.scroller ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          this.scroller?.unobserve(entry.target);
          this.later.delete(entry.target);
          if (this.language === "en") this.translateWithin(entry.target);
        }
      },
      { rootMargin: `${NEAR}px 0px` },
    );
    this.later.add(element);
    this.scroller.observe(element);
  }

  private translateWithin(root: Node) {
    if (root.nodeType === Node.TEXT_NODE) {
      this.translateText(root as Text);
      return;
    }
    if (!(root instanceof Element) || this.skipped(root)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let node: Node | null = walker.currentNode; node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) this.translateText(node as Text);
      else this.translateAttributes(node as Element);
    }
  }

  private translateText(node: Text) {
    if (this.skipped(node.parentElement)) return;
    const value = node.nodeValue ?? "";
    const record = this.textOriginals.get(node);
    if (record && record.shown === value) return; // already ours
    if (!ARABIC.test(value)) return;
    const { before, core, after } = split(value);
    const english = localEnglish(core) ?? FIXED_ENGLISH[core] ?? this.known.get(core);
    if (english === undefined) {
      if (this.waiting.has(core) || this.inflight.has(core)) return;
      if (this.near(node.parentElement!)) this.queue(core);
      else this.wait(node.parentElement!);
      return;
    }
    const shown = before + english + after;
    this.textOriginals.set(node, { original: value, shown });
    this.write(() => (node.nodeValue = shown));
  }

  private translateAttributes(element: Element) {
    if (this.skipped(element)) return;
    for (const name of ATTRIBUTES) {
      const value = element.getAttribute(name);
      if (!value || !ARABIC.test(value)) continue;
      const records = this.attributeOriginals.get(element);
      if (records?.get(name)?.shown === value) continue;
      const english = localEnglish(value.trim()) ?? FIXED_ENGLISH[value.trim()] ?? this.known.get(value.trim());
      if (english === undefined) {
        if (this.waiting.has(value.trim()) || this.inflight.has(value.trim())) continue;
        if (this.near(element)) this.queue(value.trim());
        else this.wait(element);
        continue;
      }
      const map = records ?? new Map();
      map.set(name, { original: value, shown: english });
      this.attributeOriginals.set(element, map);
      this.write(() => element.setAttribute(name, english));
    }
  }

  private translateTitle() {
    const title = document.querySelector("title");
    if (title?.firstChild?.nodeType === Node.TEXT_NODE) this.translateText(title.firstChild as Text);
  }

  private write(change: () => void) {
    this.applying = true;
    try {
      change();
    } finally {
      this.applying = false;
    }
  }

  private queue(text: string) {
    if (!text || this.waiting.has(text) || this.inflight.has(text)) return;
    if (Date.now() < this.pausedUntil) return; // the last request failed: it is asked again when the wait ends
    this.waiting.add(text);
    this.onBusy(true);
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.fetchWaiting(), 30);
  }

  private async fetchWaiting() {
    const texts = [...this.waiting];
    this.waiting.clear();
    if (!texts.length || this.language !== "en") return;
    texts.forEach((text) => this.inflight.add(text));
    const batches: string[][] = [[]];
    let chars = 0;
    for (const text of texts) {
      const batch = batches[batches.length - 1]!;
      if (batch.length >= BATCH_TEXTS || (batch.length && chars + text.length > BATCH_CHARS)) {
        batches.push([text]);
        chars = text.length;
      } else {
        batch.push(text);
        chars += text.length;
      }
    }
    // A few requests at a time; each answer is shown as soon as it arrives.
    let next = 0;
    const worker = async () => {
      while (next < batches.length && this.language === "en") {
        const batch = batches[next++]!;
        let complete = false;
        try {
          const answers = await this.translate(batch.map((t) => t.slice(0, 2000)));
          complete = true;
          batch.forEach((text, index) => {
            const english = answers[index];
            if (typeof english === "string") this.known.set(text, english);
            else complete = false;
          });
          this.save();
          this.scheduleApply();
        } catch (error) {
          console.warn("Translation failed, trying again shortly", error);
        } finally {
          batch.forEach((text) => this.inflight.delete(text));
        }
        if (complete) this.recovered();
        else this.retryLater();
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, batches.length) }, worker));
    this.onBusy(this.language === "en" && (this.waiting.size > 0 || this.inflight.size > 0 || this.retryTimer !== 0));
  }

  private recovered() {
    if (!this.failures) return;
    this.failures = 0;
    this.onProblem(null);
  }

  /** Something was not translated: ask again by itself after a short, growing wait. */
  private retryLater() {
    this.failures++;
    const delay = retryDelay(this.failures);
    this.pausedUntil = Date.now() + delay;
    if (this.failures >= TELL_AFTER) this.onProblem("TRANSLATION_RETRYING");
    window.clearTimeout(this.retryTimer);
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = 0;
      this.pausedUntil = 0;
      this.scheduleApply();
    }, delay);
  }

  /** Shows the newly known translations (once per frame, however many answers arrived). */
  private scheduleApply() {
    if (this.applyFrame) return;
    this.applyFrame = window.requestAnimationFrame(() => {
      this.applyFrame = 0;
      if (this.language !== "en") return;
      this.translateTitle();
      this.translateWithin(document.body);
      if (!this.waiting.size && !this.inflight.size && !this.retryTimer) this.onBusy(false);
    });
  }

  private save() {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.saveNow(), 300);
  }

  private saveNow() {
    window.clearTimeout(this.saveTimer);
    try {
      const entries = [...this.known.entries()].slice(-STORE_LIMIT);
      localStorage.setItem(STORE_KEY, JSON.stringify(entries));
    } catch {
      // Browser storage full or blocked: translations are simply asked again next time.
    }
  }

  private watch() {
    if (this.observer) return;
    this.observer = new MutationObserver((records) => {
      if (this.applying) return;
      for (const record of records) {
        if (record.type === "characterData") {
          const node = record.target as Text;
          const ours = this.textOriginals.get(node);
          if (ours && ours.shown !== node.nodeValue) this.textOriginals.delete(node); // the site changed it
          this.translateText(node);
        } else if (record.type === "attributes" && record.target instanceof Element) {
          const element = record.target;
          const ours = this.attributeOriginals.get(element)?.get(record.attributeName ?? "");
          if (ours && ours.shown !== element.getAttribute(record.attributeName ?? "")) this.attributeOriginals.get(element)?.delete(record.attributeName ?? "");
          this.translateAttributes(element);
        } else {
          record.addedNodes.forEach((node) => this.translateWithin(node));
          if (record.target.nodeName === "TITLE") this.translateTitle();
        }
      }
    });
    this.observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRIBUTES] });
    const title = document.querySelector("title");
    if (title) this.observer.observe(title, { subtree: true, childList: true, characterData: true });
  }

  /** Puts the Arabic text back wherever the page still shows our English. */
  private restore() {
    this.write(() => {
      for (const [node, { original, shown }] of this.textOriginals) {
        if (node.isConnected && node.nodeValue === shown) node.nodeValue = original;
      }
      for (const [element, records] of this.attributeOriginals) {
        for (const [name, { original, shown }] of records) {
          if (element.isConnected && element.getAttribute(name) === shown) element.setAttribute(name, original);
        }
      }
    });
    this.textOriginals.clear();
    this.attributeOriginals.clear();
  }
}
