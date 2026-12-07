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

  it("keeps the Arabic text and reports when translation is unavailable", async () => {
    document.body.innerHTML = "<p>تحميل</p>";
    const problems: Array<string | null> = [];
    const translator = new PageTranslator(async () => Promise.reject(new Error("TRANSLATION_UNAVAILABLE")), (p) => problems.push(p), () => undefined);
    translator.setLanguage("en");
    await wait();
    expect(document.body.textContent).toBe("تحميل");
    expect(problems).toContain("TRANSLATION_UNAVAILABLE");
    translator.stop();
  });
});
