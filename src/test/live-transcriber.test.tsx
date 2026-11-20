import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LiveTranscriber } from "@/components/site/LiveTranscriber";
import { TRANSCRIPT_STORAGE_KEY, type BrowserRecognition } from "@/hooks/use-live-transcription";
import { appendSpokenText, buildSessionTranscript, mergeTranscript } from "@/lib/transcript";

type StartBehaviour = "ok" | "throw" | "refuse" | "silent";

/** Imitates the browser's SpeechRecognition, including sessions that end on silence. */
class FakeRecognition implements BrowserRecognition {
  static instances: FakeRecognition[] = [];
  /** How the next start() calls behave (then "ok"). */
  static plan: StartBehaviour[] = [];
  lang = "";
  continuous = false;
  interimResults = false;
  maxAlternatives = 0;
  running = false;
  onstart: (() => void) | null = null;
  onresult: BrowserRecognition["onresult"] = null;
  onerror: BrowserRecognition["onerror"] = null;
  onend: (() => void) | null = null;
  constructor() {
    FakeRecognition.instances.push(this);
  }
  start() {
    const behaviour = FakeRecognition.plan.shift() ?? "ok";
    if (behaviour === "throw") throw new Error("InvalidStateError");
    if (behaviour === "silent") return; // never reports onstart
    if (behaviour === "refuse") {
      this.onerror?.({ error: "not-allowed" });
      this.onend?.();
      return;
    }
    this.running = true;
    this.onstart?.();
  }
  stop() {
    this.end();
  }
  abort() {
    this.end();
  }
  /** The browser ends the session (silence, time limit...). */
  end() {
    if (!this.running) return;
    this.running = false;
    this.onend?.();
  }
  /** The full result list of this session; each entry is [text, isFinal]. */
  speak(results: Array<[string, boolean]>, resultIndex = 0) {
    this.onresult?.({ resultIndex, results: results.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal })) });
  }
}

const rec = () => FakeRecognition.instances.at(-1)!;
const box = () => screen.getByLabelText(/^النص:/) as HTMLTextAreaElement;
/** The text box (spoken + typed), lines joined for easy comparison. */
const text = () => box().value.replace(/\s+/g, " ").trim();
const interim = () => (screen.getByTestId("interim-speech").textContent ?? "").replace(/\s+/g, " ").trim();
const status = () => screen.getByRole("status").textContent ?? "";
const press = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  FakeRecognition.instances = [];
  FakeRecognition.plan = [];
  window.sessionStorage.clear();
  (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRecognition;
});

afterEach(() => {
  vi.useRealTimers();
  delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
});

describe("transcript helpers", () => {
  it("collapses Android-style cumulative results into one copy", () => {
    const results = ["أهلا", "أهلا بيكم", "أهلا بيكم في الكلية"].map((transcript) => Object.assign([{ transcript }], { isFinal: true }));
    expect(buildSessionTranscript(results)).toEqual({ final: "أهلا بيكم في الكلية", interim: "" });
  });

  it("puts spoken words at the end: same line after spoken words, new line after typed text", () => {
    expect(appendSpokenText("", "أهلا", false)).toBe("أهلا");
    expect(appendSpokenText("أهلا", "بيكم", true)).toBe("أهلا بيكم");
    expect(appendSpokenText("ملاحظة كتبتها", "كلام جديد", false)).toBe("ملاحظة كتبتها\nكلام جديد");
    expect(appendSpokenText("سطر\n", "كلام", false)).toBe("سطر\nكلام");
  });

  it("joins sessions without repeating the words at the boundary, and keeps words people repeat", () => {
    expect(mergeTranscript("رايح الكلية بكرة", "الكليه بكره الصبح")).toBe("رايح الكلية بكرة الصبح");
    expect(mergeTranscript("شكرا جدا", "جدا")).toBe("شكرا جدا جدا");
  });
});

describe("listening continues until «إيقاف الاستماع»", () => {
  it("starts listening with continuous Arabic recognition", () => {
    render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    expect(rec().lang).toBe("ar-EG");
    expect(rec().continuous).toBe(true);
    expect(rec().interimResults).toBe(true);
    expect(status()).toMatch(/يستمع الآن/);
    expect(screen.getByRole("button", { name: /إيقاف الاستماع/ })).toBeInTheDocument();
  });

  it("does not stop on silence: the same session goes on and all words are kept", () => {
    render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    act(() => rec().speak([["أهلا بيكم", true]]));

    for (const [i, phrase] of ["في الكلية", "النهارده عندنا محاضرة", "الساعة عشرة"].entries()) {
      act(() => rec().end()); // the browser closes the session after a few seconds of silence
      expect(status()).toMatch(/يستمع الآن/); // never shown as stopped
      expect(screen.queryByRole("button", { name: /ابدأ الاستماع|استكمال/ })).not.toBeInTheDocument();
      wait(300);
      expect(FakeRecognition.instances).toHaveLength(i + 2); // a new session was opened by itself
      expect(rec().running).toBe(true);
      act(() => rec().speak([[phrase, true]]));
    }
    expect(text()).toBe("أهلا بيكم في الكلية النهارده عندنا محاضرة الساعة عشرة");
  });

  it("keeps words that were still being recognised when the silence ended the session", () => {
    render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    act(() => rec().speak([["عايز أسأل", true], ["عن الجدول", false]]));
    expect(text()).toBe("عايز أسأل");
    expect(interim()).toBe("يُكتب الآن: عن الجدول");
    act(() => rec().onerror?.({ error: "no-speech" }));
    act(() => rec().end());
    wait(300);
    act(() => rec().speak([["الأسبوع الجاي", true]]));
    expect(text()).toBe("عايز أسأل عن الجدول الأسبوع الجاي");
  });

  it("keeps trying when the browser is not ready to listen again, and never loses text", () => {
    render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    act(() => rec().speak([["الجملة الأولى", true]]));
    FakeRecognition.plan = ["throw", "silent"];
    act(() => rec().end());
    wait(300); // restart throws
    wait(2600); // the check notices it never started and tries again (no onstart)
    wait(2600); // and again: this time it starts
    expect(rec().running).toBe(true);
    expect(status()).toMatch(/يستمع الآن/);
    act(() => rec().speak([["الجملة الثانية", true]]));
    expect(text()).toBe("الجملة الأولى الجملة الثانية");
  });

  it("retries an automatic restart the browser refuses, and only then asks to continue — text kept", () => {
    render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    act(() => rec().speak([["كلام مهم", true]]));
    FakeRecognition.plan = ["refuse"];
    act(() => rec().end());
    wait(300);
    wait(1100);
    expect(rec().running).toBe(true); // second try worked
    FakeRecognition.plan = ["refuse", "refuse", "refuse", "refuse"];
    act(() => rec().end());
    for (let i = 0; i < 6; i++) wait(1100);
    expect(status()).toMatch(/اضغط «متابعة الاستماع»/);
    expect(text()).toBe("كلام مهم");
  });

  it("waits for the person to allow the microphone on the first start (no restarts meanwhile)", () => {
    FakeRecognition.plan = ["silent"];
    render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    wait(10000);
    expect(FakeRecognition.instances).toHaveLength(1);
    expect(status()).toMatch(/جارٍ تشغيل الميكروفون/);
  });

  it("explains a blocked microphone on the first start", () => {
    FakeRecognition.plan = ["refuse"];
    render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    expect(status()).toMatch(/السماح للموقع باستخدام الميكروفون/);
    wait(5000);
    expect(FakeRecognition.instances).toHaveLength(1); // no retry loop
  });

  it("stops only when asked, keeps the text, and continues the same text afterwards", () => {
    render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    act(() => rec().speak([["قبل", true], ["الإيقاف", false]]));
    press(/إيقاف الاستماع/);
    wait(5000);
    expect(FakeRecognition.instances).toHaveLength(1); // no restart after stopping
    expect(status()).toMatch(/تم إيقاف الاستماع — النص محفوظ/);
    expect(text()).toBe("قبل الإيقاف");

    press(/استكمال الاستماع/);
    act(() => rec().speak([["بعد الاستكمال", true]]));
    expect(text()).toBe("قبل الإيقاف بعد الاستكمال");
  });

  it("saves the box (spoken and typed) for this tab, so a reload does not lose it; «مسح» clears it", () => {
    const first = render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    act(() => rec().speak([["نص محفوظ", true]]));
    fireEvent.change(box(), { target: { value: `${box().value}\nوكتبت هذا` } });
    expect(window.sessionStorage.getItem(TRANSCRIPT_STORAGE_KEY)).toBe("نص محفوظ\nوكتبت هذا");
    first.unmount();

    render(<LiveTranscriber />);
    expect(box().value).toBe("نص محفوظ\nوكتبت هذا");
    press(/مسح/);
    expect(box().value).toBe("");
    expect(window.sessionStorage.getItem(TRANSCRIPT_STORAGE_KEY)).toBeNull();
  });

  it("writes Android cumulative results only once", () => {
    render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    act(() => rec().speak([["النهارده", true]]));
    act(() => rec().speak([["النهارده", true], ["النهارده عندنا محاضرة", true]], 1));
    expect(text()).toBe("النهارده عندنا محاضرة");
  });

  it("explains when the browser has no speech recognition", () => {
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    render(<LiveTranscriber />);
    expect(screen.getByText(/تعمل على متصفح Chrome أو Edge أو Safari/)).toBeInTheDocument();
  });

  it("lets the person type while listening: spoken words are added, typed words are never replaced", () => {
    render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    act(() => rec().speak([["أهلا بيكم", true]]));
    // The person types a note while still being listened to.
    box().focus();
    fireEvent.change(box(), { target: { value: `${box().value}\nملاحظة مكتوبة باليد` } });
    box().setSelectionRange(3, 3); // typing in the middle of the text
    act(() => rec().speak([["أهلا بيكم", true], ["في الكلية", true]]));
    expect(box().value).toBe("أهلا بيكم\nملاحظة مكتوبة باليد\nفي الكلية");
    expect(box().selectionStart).toBe(3); // the cursor did not jump
    act(() => rec().speak([["أهلا بيكم", true], ["في الكلية", true], ["النهارده", true]]));
    expect(box().value).toBe("أهلا بيكم\nملاحظة مكتوبة باليد\nفي الكلية النهارده");
  });

  it("lets the person correct spoken text by hand without it coming back", () => {
    render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    act(() => rec().speak([["الامتحان يوم السبط", true]]));
    fireEvent.change(box(), { target: { value: "الامتحان يوم السبت" } });
    act(() => rec().end());
    wait(300);
    act(() => rec().speak([["الساعة تسعة", true]]));
    expect(box().value).toBe("الامتحان يوم السبت\nالساعة تسعة");
  });

  it("keeps long speech in full, in order", () => {
    render(<LiveTranscriber />);
    press(/ابدأ الاستماع/);
    const sentences = Array.from({ length: 30 }, (_, i) => `الجملة رقم ${i + 1}`);
    for (const sentence of sentences) {
      act(() => rec().speak([[sentence, true]]));
      act(() => rec().end());
      wait(300);
    }
    expect(text()).toBe(sentences.join(" "));
  });
});
