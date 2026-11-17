import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LiveTranscriber } from "@/components/site/LiveTranscriber";
import type { BrowserRecognition } from "@/hooks/use-live-transcription";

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
  /** Sends results; each entry is [text, isFinal]. */
  speak(resultIndex: number, results: Array<[string, boolean]>) {
    const list = results.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal }));
    this.onresult?.({ resultIndex, results: list });
  }
}

const rec = () => FakeRecognition.instances.at(-1)!;
const output = () => document.querySelector("[aria-live='polite']")!.textContent ?? "";

beforeEach(() => {
  vi.useFakeTimers();
  FakeRecognition.instances = [];
  (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRecognition;
});

afterEach(() => {
  vi.useRealTimers();
  delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
});

describe("live speech-to-text", () => {
  it("uses continuous Egyptian Arabic recognition with interim results", () => {
    render(<LiveTranscriber />);
    expect(rec().lang).toBe("ar-EG");
    expect(rec().continuous).toBe(true);
    expect(rec().interimResults).toBe(true);
  });

  it("shows words while they are spoken and keeps confirmed phrases", () => {
    render(<LiveTranscriber />);
    fireEvent.click(screen.getByRole("button", { name: /ابدأ الاستماع/ }));
    expect(screen.getByRole("button", { name: /إيقاف مؤقت/ })).toBeInTheDocument();

    act(() => rec().speak(0, [["أهلا", false]]));
    expect(output()).toContain("أهلا"); // appears before the phrase is final

    act(() => rec().speak(0, [["أهلا بيكم", true]]));
    act(() => rec().speak(1, [["أهلا بيكم", true], ["في الكلية", false]]));
    expect(output()).toContain("أهلا بيكم في الكلية");
  });

  it("restarts by itself when the browser ends the session, without losing words", () => {
    render(<LiveTranscriber />);
    fireEvent.click(screen.getByRole("button", { name: /ابدأ الاستماع/ }));
    act(() => rec().speak(0, [["الجملة الأولى", true], ["نص لم يكتمل", false]]));

    act(() => rec().end()); // e.g. Chrome's silence / 60 s limit
    act(() => vi.advanceTimersByTime(100));
    expect(rec().starts).toBe(2);
    expect(rec().running).toBe(true);
    expect(output()).toContain("الجملة الأولى");
    expect(output()).toContain("نص لم يكتمل");

    act(() => rec().speak(0, [["الجملة الثانية", true]]));
    expect(output()).toContain("الجملة الأولى نص لم يكتمل الجملة الثانية");
  });

  it("pauses and resumes while keeping the text", () => {
    render(<LiveTranscriber />);
    fireEvent.click(screen.getByRole("button", { name: /ابدأ الاستماع/ }));
    act(() => rec().speak(0, [["قبل الإيقاف", true]]));

    fireEvent.click(screen.getByRole("button", { name: /إيقاف مؤقت/ }));
    act(() => vi.advanceTimersByTime(200));
    expect(rec().running).toBe(false);
    expect(screen.getByText("متوقف مؤقتًا")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /استكمال الاستماع/ }));
    act(() => rec().speak(0, [["بعد الاستكمال", true]]));
    expect(output()).toContain("قبل الإيقاف بعد الاستكمال");

    fireEvent.click(screen.getByRole("button", { name: /إيقاف مؤقت/ }));
    fireEvent.click(screen.getByRole("button", { name: /مسح/ }));
    expect(output()).toContain("سيظهر النص هنا");
  });

  it("explains a blocked microphone and stops retrying", () => {
    render(<LiveTranscriber />);
    fireEvent.click(screen.getByRole("button", { name: /ابدأ الاستماع/ }));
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
