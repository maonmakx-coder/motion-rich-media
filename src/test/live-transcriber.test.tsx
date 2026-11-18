import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BrowserRecognition } from "@/hooks/use-live-transcription";
import { buildSessionTranscript, cleanSpeechText, mergeTranscript } from "@/lib/transcript";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));

import { LiveTranscriber } from "@/components/site/LiveTranscriber";

class FakeRecognition implements BrowserRecognition {
  static instances: FakeRecognition[] = [];
  lang = "";
  continuous = false;
  interimResults = false;
  maxAlternatives = 0;
  running = false;
  starts = 0;
  onstart: (() => void) | null = null;
  onresult: BrowserRecognition["onresult"] = null;
  onerror: BrowserRecognition["onerror"] = null;
  onend: (() => void) | null = null;
  constructor() {
    FakeRecognition.instances.push(this);
  }
  start() {
    if (this.running) throw new Error("already started");
    this.running = true;
    this.starts++;
    this.onstart?.();
  }
  stop() {
    this.end();
  }
  abort() {
    this.end();
  }
  end() {
    if (!this.running) return;
    this.running = false;
    this.onend?.();
  }
  /** Sends the session's full result list; each entry is [text, isFinal]. */
  speak(results: Array<[string, boolean]>, resultIndex = 0) {
    const list = results.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal }));
    this.onresult?.({ resultIndex, results: list });
  }
}

const rec = () => FakeRecognition.instances.at(-1)!;
const output = () => (document.querySelector("[aria-live='polite']")!.textContent ?? "").replace(/\s+/g, " ").trim();
const startListening = () => fireEvent.click(screen.getByRole("button", { name: /ابدأ الاستماع/ }));

beforeEach(() => {
  vi.useFakeTimers();
  FakeRecognition.instances = [];
  window.sessionStorage.clear();
  (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRecognition;
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
});

describe("transcript helpers", () => {
  it("cleans spacing and invisible marks without changing words", () => {
    expect(cleanSpeechText("  أهلا\u200f   بيكم  ")).toBe("أهلا بيكم");
  });

  it("collapses Android-style cumulative results into one copy", () => {
    const results = [
      Object.assign([{ transcript: "أهلا" }], { isFinal: true }),
      Object.assign([{ transcript: "أهلا بيكم" }], { isFinal: true }),
      Object.assign([{ transcript: "أهلا بيكم في الكلية" }], { isFinal: true }),
    ];
    expect(buildSessionTranscript(results)).toEqual({ final: "أهلا بيكم في الكلية", interim: "" });
  });

  it("drops a phrase delivered twice and a guess that repeats confirmed words", () => {
    const results = [
      Object.assign([{ transcript: "محاضرة اليوم" }], { isFinal: true }),
      Object.assign([{ transcript: "محاضرة اليوم" }], { isFinal: true }),
      Object.assign([{ transcript: "محاضرة اليوم الساعة عشرة" }], { isFinal: false }),
    ];
    expect(buildSessionTranscript(results)).toEqual({ final: "محاضرة اليوم", interim: "الساعة عشرة" });
  });

  it("keeps words people really repeat", () => {
    const results = [
      Object.assign([{ transcript: "لا" }], { isFinal: true }),
      Object.assign([{ transcript: "لا" }], { isFinal: true }),
    ];
    expect(buildSessionTranscript(results).final).toBe("لا لا");
    expect(mergeTranscript("شكرا جدا", "جدا")).toBe("شكرا جدا جدا");
  });

  it("removes overlap at a session boundary, ignoring spelling variants", () => {
    expect(mergeTranscript("رايح الكلية بكرة", "الكليه بكره الصبح")).toBe("رايح الكلية بكرة الصبح");
  });
});

describe("live speech-to-text", () => {
  it("uses continuous Egyptian Arabic recognition with live results", () => {
    render(<LiveTranscriber />);
    expect(rec().lang).toBe("ar-EG");
    expect(rec().continuous).toBe(true);
    expect(rec().interimResults).toBe(true);
  });

  it("shows words while they are spoken, keeps confirmed phrases and never glues words", () => {
    render(<LiveTranscriber />);
    startListening();
    expect(screen.getByRole("button", { name: /إيقاف مؤقت/ })).toBeInTheDocument();

    act(() => rec().speak([["أهلا", false]]));
    expect(output()).toBe("أهلا");

    act(() => rec().speak([["أهلا بيكم", true], ["في الكلية", false]]));
    expect(output()).toBe("أهلا بيكم في الكلية");
  });

  it("writes Android cumulative results only once", () => {
    render(<LiveTranscriber />);
    startListening();
    act(() => rec().speak([["النهارده", true]]));
    act(() => rec().speak([["النهارده", true], ["النهارده عندنا محاضرة", true]], 1));
    act(() => rec().speak([["النهارده", true], ["النهارده عندنا محاضرة", true], ["النهارده عندنا محاضرة مهمة", true]], 2));
    expect(output()).toBe("النهارده عندنا محاضرة مهمة");
  });

  it("restarts by itself, keeps confirmed words and adds no unconfirmed guesses", () => {
    render(<LiveTranscriber />);
    startListening();
    act(() => rec().speak([["الجملة الأولى", true], ["كلمة غير مؤكدة", false]]));

    act(() => rec().end()); // e.g. Chrome's silence / 60 s limit
    act(() => vi.advanceTimersByTime(100));
    expect(rec().starts).toBe(2);
    expect(rec().running).toBe(true);
    expect(output()).toBe("الجملة الأولى");

    act(() => rec().speak([["الجملة الثانية", true]]));
    expect(output()).toBe("الجملة الأولى الجملة الثانية");
  });

  it("pauses (keeping the last words spoken) and resumes", () => {
    render(<LiveTranscriber />);
    startListening();
    act(() => rec().speak([["قبل", true], ["الإيقاف", false]]));

    fireEvent.click(screen.getByRole("button", { name: /إيقاف مؤقت/ }));
    act(() => vi.advanceTimersByTime(200));
    expect(rec().running).toBe(false);
    expect(screen.getByText("متوقف مؤقتًا")).toBeInTheDocument();
    expect(output()).toBe("قبل الإيقاف");

    fireEvent.click(screen.getByRole("button", { name: /استكمال الاستماع/ }));
    act(() => rec().speak([["بعد الاستكمال", true]]));
    expect(output()).toBe("قبل الإيقاف بعد الاستكمال");

    fireEvent.click(screen.getByRole("button", { name: /إيقاف مؤقت/ }));
    fireEvent.click(screen.getByRole("button", { name: /مسح/ }));
    expect(output()).toBe("سيظهر النص هنا...");
  });

  it("stops and sends the text to the student portal message form", async () => {
    render(<LiveTranscriber />);
    startListening();
    act(() => rec().speak([["عايز أسأل عن", true], ["مواعيد الامتحانات", false]]));

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /إيقاف وإرسال النص/ }));
      await Promise.resolve();
    });
    expect(rec().running).toBe(false);
    expect(navigate).toHaveBeenCalledWith({ to: "/student" });
    const draft = JSON.parse(window.sessionStorage.getItem("edusp:message-draft") ?? "{}");
    expect(draft.text).toBe("عايز أسأل عن مواعيد الامتحانات");
  });

  it("switches to Modern Standard Arabic, but not while listening", () => {
    render(<LiveTranscriber />);
    fireEvent.click(screen.getByRole("radio", { name: "العربية الفصحى" }));
    expect(rec().lang).toBe("ar-SA");
    startListening();
    expect(screen.getByRole("radio", { name: "اللهجة المصرية" })).toBeDisabled();
  });

  it("explains a blocked microphone and stops retrying", () => {
    render(<LiveTranscriber />);
    startListening();
    act(() => {
      rec().onerror?.({ error: "not-allowed" });
      rec().end();
    });
    act(() => vi.advanceTimersByTime(200));
    expect(rec().starts).toBe(1);
    expect(screen.getByText(/السماح للموقع باستخدام الميكروفون/)).toBeInTheDocument();
  });

  it("explains when the browser has no speech recognition", () => {
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    render(<LiveTranscriber />);
    expect(screen.getByText(/تعمل على متصفح Chrome أو Edge أو Safari/)).toBeInTheDocument();
  });
});
