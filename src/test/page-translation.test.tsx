import { afterEach, describe, expect, it, vi } from "vitest";
import { PageTranslator } from "@/lib/page-translation";

const dictionary: Record<string, string> = {
  "المكتبة التعليمية": "Educational Library",
  "ابحث عن مادة": "Search for a subject",
  "تحميل": "Download",
  "خبر جديد": "New announcement",
};
const wait = () => new Promise((resolve) => setTimeout(resolve, 250));

describe("«الترجمة»: translating the page text", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    localStorage.clear();
  });

  it("translates text, labels and new content, then puts the Arabic back exactly", async () => {
    document.body.innerHTML = `
      <h1> المكتبة التعليمية </h1>
      <input placeholder="ابحث عن مادة" />
      <button aria-label="تحميل"><img src="/a.png" alt="" /></button>
      <video src="/v.mp4"></video>
      <p data-no-translate>العربية</p>
      <span>2026</span>`;
    const original = document.body.innerHTML;
    const translate = vi.fn(async (texts: string[]) => texts.map((t) => dictionary[t] ?? t));
    const translator = new PageTranslator(translate, () => undefined, () => undefined);

    translator.setLanguage("en");
    await wait();
    expect(document.querySelector("h1")!.textContent).toBe(" Educational Library ");
    expect(document.querySelector("input")!.getAttribute("placeholder")).toBe("Search for a subject");
    expect(document.querySelector("button")!.getAttribute("aria-label")).toBe("Download");
    expect(document.querySelector("[data-no-translate]")!.textContent).toBe("العربية");
    expect(document.querySelector("img")!.getAttribute("src")).toBe("/a.png");
    expect(document.querySelector("video")!.getAttribute("src")).toBe("/v.mp4");

    // Content that appears later is translated too.
    const news = document.createElement("p");
    news.textContent = "خبر جديد";
    document.body.append(news);
    await wait();
    expect(news.textContent).toBe("New announcement");

    news.remove();
    translator.setLanguage("ar");
    expect(document.body.innerHTML).toBe(original);
  });

  it("asks only once for text it already knows", async () => {
    document.body.innerHTML = "<p>تحميل</p><p>تحميل</p>";
    const translate = vi.fn(async (texts: string[]) => texts.map((t) => dictionary[t] ?? t));
    const translator = new PageTranslator(translate, () => undefined, () => undefined);
    translator.setLanguage("en");
    await wait();
    translator.setLanguage("ar");
    translator.setLanguage("en");
    await wait();
    expect(translate).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toBe("DownloadDownload");
    translator.stop();
  });

  it("uses the short fixed English names of the main menu without asking the server", async () => {
    document.body.innerHTML = '<nav><a>الرئيسية</a><a>كيفية تسجيل المواد إلكترونيًا</a><a>الصم وضعاف السمع</a></nav>';
    const translate = vi.fn(async (texts: string[]) => texts);
    const translator = new PageTranslator(translate, () => undefined, () => undefined);
    translator.setLanguage("en");
    await wait();
    expect([...document.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["Home", "Course Registration", "Deaf Support"]);
    expect(translate).not.toHaveBeenCalled();
    translator.setLanguage("ar");
    expect(document.querySelector("a")!.textContent).toBe("الرئيسية");
  });

  it("writes numbers in English digits at once, without asking the server", async () => {
    document.body.innerHTML = "<span>١٤</span><span>٧٪</span>";
    const translate = vi.fn(async (texts: string[]) => texts);
    const translator = new PageTranslator(translate, () => undefined, () => undefined);
    translator.setLanguage("en");
    await wait();
    expect(document.body.textContent).toBe("147%");
    expect(translate).not.toHaveBeenCalled();
    translator.setLanguage("ar");
    expect(document.body.textContent).toBe("١٤٧٪");
  });

  it("keeps the Arabic text, retries by itself when the service is busy, and tells only after repeated failures", async () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML = "<p>تحميل</p>";
      const problems: Array<string | null> = [];
      let calls = 0;
      const translate = vi.fn(async (texts: string[]) => {
        calls++;
        if (calls <= 3) throw new Error("TRANSLATION_BUSY");
        return texts.map((t) => dictionary[t] ?? t);
      });
      const translator = new PageTranslator(translate, (p) => problems.push(p), () => undefined);
      translator.setLanguage("en");
      await vi.advanceTimersByTimeAsync(100);
      expect(document.body.textContent).toBe("تحميل");
      expect(problems.filter(Boolean)).toEqual([]); // the first failures are retried quietly
      await vi.advanceTimersByTimeAsync(1600); // second try
      await vi.advanceTimersByTimeAsync(3100); // third try: now the visitor is told
      expect(problems).toContain("TRANSLATION_RETRYING");
      await vi.advanceTimersByTimeAsync(6100); // fourth try succeeds
      expect(document.body.textContent).toBe("Download");
      expect(problems[problems.length - 1]).toBeNull();
      translator.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks again only for the texts the server could not translate yet", async () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML = "<p>تحميل</p><p>خبر جديد</p>";
      let first = true;
      const translate = vi.fn(async (texts: string[]) => {
        const answers = texts.map((t) => (first && t === "خبر جديد" ? null : dictionary[t] ?? t));
        first = false;
        return answers;
      });
      const translator = new PageTranslator(translate, () => undefined, () => undefined);
      translator.setLanguage("en");
      await vi.advanceTimersByTimeAsync(100);
      expect(document.body.textContent).toBe("Downloadخبر جديد");
      await vi.advanceTimersByTimeAsync(1700);
      expect(document.body.textContent).toBe("DownloadNew announcement");
      expect(translate.mock.calls[1]![0]).toEqual(["خبر جديد"]);
      translator.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
