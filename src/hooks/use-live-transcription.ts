import { useCallback, useEffect, useRef, useState } from "react";
import { buildSessionTranscript, mergeTranscript, type RecognitionResultLike } from "@/lib/transcript";

// Minimal typing for the browser Web Speech API (Chrome, Edge, Safari).
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResultLike> };
type RecognitionErrorEvent = { error: string };
export type BrowserRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
};
type RecognitionConstructor = new () => BrowserRecognition;

export type TranscriberStatus = "idle" | "starting" | "listening" | "paused";

/** Egyptian Arabic by default; Modern Standard Arabic for lectures and formal speech. */
export const SPEECH_LANGUAGES = [
  { code: "ar-EG", label: "اللهجة المصرية" },
  { code: "ar-SA", label: "العربية الفصحى" },
] as const;
export type SpeechLanguage = (typeof SPEECH_LANGUAGES)[number]["code"];

function getRecognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Live speech-to-text with the browser's speech recognition:
 * - words appear while the person is speaking (interim results);
 * - each session's text is rebuilt from the browser's full result list and
 *   de-duplicated, so nothing is written twice;
 * - only words the browser confirmed are kept when it restarts by itself, so
 *   no unconfirmed guesses are added; when the user stops, the last words
 *   still being recognised are kept;
 * - recognition restarts automatically after silence, the ~60 s session limit
 *   or a network hiccup, so continuous speech is not lost.
 */
export function useLiveTranscription(lang: SpeechLanguage = "ar-EG") {
  const [supported, setSupported] = useState(true);
  const [status, setStatus] = useState<TranscriberStatus>("idle");
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [error, setError] = useState("");
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const wantListeningRef = useRef(false);
  const runningRef = useRef(false);
  const userStoppedRef = useRef(false);
  const committedRef = useRef(""); // text of finished sessions
  const sessionFinalRef = useRef(""); // confirmed text of the current session
  const sessionInterimRef = useRef(""); // live guess of the current session
  const lastErrorRef = useRef("");
  const restartTimerRef = useRef<number | null>(null);
  const stopWaitersRef = useRef<Array<(text: string) => void>>([]);

  const currentText = useCallback(() => mergeTranscript(committedRef.current, sessionFinalRef.current), []);

  const startRecognition = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    try {
      recognition.start();
    } catch {
      // "already started": the running session keeps going.
    }
  }, []);

  useEffect(() => {
    const Recognition = getRecognitionConstructor();
    if (!Recognition) {
      setSupported(false);
      return;
    }
    const recognition = new Recognition();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      runningRef.current = true;
      sessionFinalRef.current = "";
      sessionInterimRef.current = "";
      lastErrorRef.current = "";
      setStatus("listening");
      setError("");
    };

    recognition.onresult = (event) => {
      const { final, interim } = buildSessionTranscript(event.results);
      if (final !== sessionFinalRef.current) {
        sessionFinalRef.current = final;
        setFinalText(mergeTranscript(committedRef.current, final));
      }
      sessionInterimRef.current = interim;
      setInterimText(interim);
      if (lastErrorRef.current === "network") {
        lastErrorRef.current = "";
        setError("");
      }
    };

    recognition.onerror = (event) => {
      lastErrorRef.current = event.error;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        wantListeningRef.current = false;
        setError("يجب السماح للموقع باستخدام الميكروفون من إعدادات المتصفح.");
      } else if (event.error === "audio-capture") {
        wantListeningRef.current = false;
        setError("لم يتم العثور على ميكروفون متصل بالجهاز.");
      } else if (event.error === "network") {
        setError("الاتصال بالإنترنت ضعيف، جارٍ إعادة المحاولة...");
      } else if (event.error === "language-not-supported") {
        wantListeningRef.current = false;
        setError("المتصفح لا يدعم هذه اللغة. جرّب اختيارًا آخر أو متصفح Chrome.");
      }
      // "no-speech" and "aborted" are normal; onend restarts if needed.
    };

    recognition.onend = () => {
      runningRef.current = false;
      // Confirmed words are always kept. The live guess is kept only when the
      // user stopped on purpose (their last words); on an automatic restart
      // it is dropped so no unconfirmed word is added.
      let sessionText = sessionFinalRef.current;
      if (userStoppedRef.current && sessionInterimRef.current) {
        sessionText = mergeTranscript(sessionText, sessionInterimRef.current);
      }
      committedRef.current = mergeTranscript(committedRef.current, sessionText);
      sessionFinalRef.current = "";
      sessionInterimRef.current = "";
      setFinalText(committedRef.current);
      setInterimText("");

      if (wantListeningRef.current) {
        const delay = lastErrorRef.current === "network" ? 1000 : 50;
        restartTimerRef.current = window.setTimeout(() => {
          if (wantListeningRef.current) startRecognition();
        }, delay);
        return;
      }
      userStoppedRef.current = false;
      setStatus((current) => (current === "idle" ? "idle" : "paused"));
      const waiters = stopWaitersRef.current;
      stopWaitersRef.current = [];
      waiters.forEach((resolve) => resolve(committedRef.current));
    };

    recognitionRef.current = recognition;
    return () => {
      wantListeningRef.current = false;
      if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current);
      // Keep confirmed words if the recogniser is replaced (e.g. language change).
      committedRef.current = mergeTranscript(committedRef.current, sessionFinalRef.current);
      sessionFinalRef.current = "";
      sessionInterimRef.current = "";
      recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = null;
      try {
        recognition.abort();
      } catch {
        /* not running */
      }
      runningRef.current = false;
      recognitionRef.current = null;
    };
  }, [lang, startRecognition]);

  const start = useCallback(() => {
    if (!recognitionRef.current) return;
    wantListeningRef.current = true;
    userStoppedRef.current = false;
    setError("");
    setStatus("starting"); // instant feedback while the microphone opens
    startRecognition();
  }, [startRecognition]);

  const pause = useCallback(() => {
    wantListeningRef.current = false;
    userStoppedRef.current = true;
    if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current);
    setStatus("paused");
    try {
      recognitionRef.current?.stop(); // stop() still delivers the last words
    } catch {
      /* not running */
    }
  }, []);

  /** Stops listening and resolves with the complete text once the browser has delivered the last words. */
  const stopAndGetText = useCallback(() => {
    if (!runningRef.current) {
      wantListeningRef.current = false;
      if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current);
      setStatus((current) => (current === "idle" ? "idle" : "paused"));
      return Promise.resolve(currentText());
    }
    return new Promise<string>((resolve) => {
      const timer = window.setTimeout(() => resolve(mergeTranscript(currentText(), sessionInterimRef.current)), 2000);
      stopWaitersRef.current.push((text) => {
        window.clearTimeout(timer);
        resolve(text);
      });
      pause();
    });
  }, [currentText, pause]);

  const clear = useCallback(() => {
    committedRef.current = "";
    sessionFinalRef.current = "";
    sessionInterimRef.current = "";
    setFinalText("");
    setInterimText("");
  }, []);

  return { supported, status, finalText, interimText, error, start, pause, stopAndGetText, clear };
}
