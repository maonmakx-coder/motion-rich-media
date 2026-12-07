// Translates the text of the page in place (Arabic → English) and puts the Arabic back on demand.
// It works on what is on the screen, so it covers every page, the content loaded from the database
// and text that appears later (new pages, opened windows). Pictures, videos and layout are left
// alone; only text and the readable labels of elements (placeholder, title, aria-label, alt) change.

export type SiteLanguage = "ar" | "en";
type Translate = (texts: string[]) => Promise<string[]>;

const ARABIC = /[؀-ۿ]/;
const ATTRIBUTES = ["placeholder", "title", "aria-label", "alt"] as const;
const SKIP = "script,style,noscript,textarea,code,pre,[data-no-translate],[contenteditable='true']";
const STORE_KEY = "site-translations-en";
const STORE_LIMIT = 4000;
const BATCH_TEXTS = 60;
const BATCH_CHARS = 9000;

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
  }

  setLanguage(language: SiteLanguage) {
    if (language === this.language) return;
    this.language = language;
    if (language === "en") {
      this.translateWithin(document.body);
      this.translateTitle();
      this.watch();
    } else {
      this.observer?.disconnect();
      this.observer = null;
      window.clearTimeout(this.timer);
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
    const english = this.known.get(core);
    if (english === undefined) {
      this.queue(core);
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
      const english = this.known.get(value.trim());
      if (english === undefined) {
        this.queue(value.trim());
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
    if (!text || this.waiting.has(text)) return;
    this.waiting.add(text);
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.fetchWaiting(), 120);
  }

  private async fetchWaiting() {
    const texts = [...this.waiting];
    this.waiting.clear();
    if (!texts.length || this.language !== "en") return;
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
    this.onBusy(true);
    try {
      await Promise.all(
        batches.map(async (batch) => {
          const answers = await this.translate(batch.map((t) => t.slice(0, 2000)));
          batch.forEach((text, index) => this.known.set(text, answers[index] ?? text));
        }),
      );
      this.onProblem(null);
      this.save();
    } catch (error) {
      console.warn("Translation failed", error);
      this.onProblem(error instanceof Error ? error.message : "TRANSLATION_UNAVAILABLE");
    } finally {
      this.onBusy(this.waiting.size > 0);
    }
    if (this.language === "en") {
      this.translateWithin(document.body);
      this.translateTitle();
    }
  }

  private save() {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      try {
        const entries = [...this.known.entries()].slice(-STORE_LIMIT);
        localStorage.setItem(STORE_KEY, JSON.stringify(entries));
      } catch {
        // Browser storage full or blocked: translations are simply asked again next time.
      }
    }, 500);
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
