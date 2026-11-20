import { useCallback, useEffect, useRef, useState } from "react";
import { buildSessionTranscript, cleanSpeechText, mergeTranscript, type RecognitionResultLike } from "@/lib/transcript";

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

/** Text of the current listening session, kept for this browser tab (survives a reload). */
export const TRANSCRIPT_STORAGE_KEY = "edusp:live-transcript";

/** Delay before opening the microphone again after the browser ends a recognition session. */
const RESTART_DELAY_MS = 250;
/** If a restart has not started after this long, try again. */
const START_TIMEOUT_MS = 2500;
/** A refused automatic restart is retried this many times before asking the person to tap again. */
const MAX_REFUSED_RESTARTS = 3;

function getRecognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function readSaved() {
  try {
    return window.sessionStorage.getItem(TRANSCRIPT_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function save(text: string) {
  try {
    if (text) window.sessionStorage.setItem(TRANSCRIPT_STORAGE_KEY, text);
    else window.sessionStorage.removeItem(TRANSCRIPT_STORAGE_KEY);
  } catch {
    /* storage unavailable: the text stays on screen */
  }
}

/**
 * Live speech-to-text that keeps listening until the person presses «إيقاف الاستماع».
 *
 * Browsers end a recognition session by themselves after a few seconds of silence (and after
 * about a minute on Chrome). A short silence is not the end of listening: the words recognised so
 * far are kept, and a new session is opened right away — retried until it really starts — while
 * the screen keeps showing that it is listening. Nothing already written is cleared or rewritten.
 */
export function useLiveTranscription(lang = "ar-EG") {
  const [supported, setSupported] = useState(true);
  const [status, setStatus] = useState<TranscriberStatus>("idle");
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [error, setError] = useState("");

  const listeningRef = useRef(false); // the person wants to listen (between start and stop)
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const committedRef = useRef(""); // text of finished sessions
  const sessionRef = useRef({ final: "", interim: "" }); // text of the running session
  const timersRef = useRef<number[]>([]);
  const refusedRef = useRef(0);
  const startedOnceRef = useRef(false);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((other) => other !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  };

  /** Everything recognised so far: finished sessions + confirmed words of this session. */
  const publish = useCallback(() => {
    const confirmed = mergeTranscript(committedRef.current, sessionRef.current.final);
    setFinalText(confirmed);
    setInterimText(sessionRef.current.interim);
    save(mergeTranscript(confirmed, sessionRef.current.interim));
  }, []);

  /** Keeps the running session's words (including words still being guessed) before it closes. */
  const commitSession = useCallback(() => {
    const { final, interim } = sessionRef.current;
    committedRef.current = mergeTranscript(mergeTranscript(committedRef.current, final), interim);
    sessionRef.current = { final: "", interim: "" };
    publish();
  }, [publish]);

  const openSession = useCallback(() => {
    const Recognition = getRecognitionConstructor();
    if (!Recognition || !listeningRef.current) return;
    // A fresh recogniser for every session: reusing one after it ended is unreliable on phones.
    const old = recognitionRef.current;
    if (old) {
      old.onstart = old.onresult = old.onerror = old.onend = null;
      try {
        old.abort();
      } catch {
        /* already closed */
      }
    }
    const recognition = new Recognition();
    recognitionRef.current = recognition;
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    let started = false;

    recognition.onstart = () => {
      started = true;
      startedOnceRef.current = true;
      refusedRef.current = 0;
      setStatus("listening");
      setError("");
    };

    recognition.onresult = (event) => {
      sessionRef.current = buildSessionTranscript(event.results);
      publish();
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        // Refused when first pressing «ابدأ الاستماع»: the microphone is blocked.
        if (!startedOnceRef.current || ++refusedRef.current > MAX_REFUSED_RESTARTS) {
          listeningRef.current = false;
          clearTimers();
          setStatus(startedOnceRef.current ? "paused" : "idle");
          setError(
            startedOnceRef.current
              ? "توقف المتصفح عن السماح بالاستماع. اضغط «متابعة الاستماع» للاستمرار؛ النص محفوظ."
              : "يجب السماح للموقع باستخدام الميكروفون من إعدادات المتصفح.",
          );
        }
      } else if (event.error === "audio-capture") {
        listeningRef.current = false;
        clearTimers();
        setStatus("paused");
        setError("لم يتم العثور على ميكروفون متصل بالجهاز.");
      } else if (event.error === "network") {
        setError("الاتصال بالإنترنت ضعيف، جارٍ متابعة الاستماع...");
      }
      // "no-speech" (silence) and "aborted" are normal: listening simply continues.
    };

    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return; // an older session
      commitSession();
      if (listeningRef.current) {
        // Silence, time limit or a network hiccup ended the session: open a new one.
        later(openSession, started ? RESTART_DELAY_MS : RESTART_DELAY_MS * 4);
        return;
      }
      setStatus("paused");
    };

    try {
      recognition.start();
    } catch {
      // Not ready yet (the previous session is still closing): the check below tries again.
    }
    // An automatic restart that does not start is tried again. Not the first start: the browser
    // may be waiting for the person to allow the microphone.
    if (startedOnceRef.current) {
      later(() => {
        if (listeningRef.current && recognitionRef.current === recognition && !started) openSession();
      }, START_TIMEOUT_MS);
    }
  }, [lang, publish, commitSession]);

  useEffect(() => {
    if (!getRecognitionConstructor()) {
      setSupported(false);
      return;
    }
    const saved = readSaved();
    if (saved) {
      committedRef.current = cleanSpeechText(saved);
      setFinalText(committedRef.current);
      setStatus("paused");
    }
    // Browsers stop recognising in a hidden tab; carry on when the page is visible again.
    const onVisible = () => {
      if (document.visibilityState === "visible" && listeningRef.current) {
        clearTimers();
        later(openSession, RESTART_DELAY_MS);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      listeningRef.current = false;
      clearTimers();
      const recognition = recognitionRef.current;
      if (recognition) {
        recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = null;
        try {
          recognition.abort();
        } catch {
          /* not running */
        }
      }
      recognitionRef.current = null;
    };
    // openSession is stable for a given language.
  }, [openSession]);

  const start = useCallback(() => {
    if (!getRecognitionConstructor()) return;
    listeningRef.current = true;
    startedOnceRef.current = false;
    refusedRef.current = 0;
    clearTimers();
    setError("");
    setStatus("starting"); // instant feedback while the microphone opens
    openSession();
  }, [openSession]);

  /** Ends listening (only when the person asks); everything recognised so far is kept. */
  const stop = useCallback(() => {
    listeningRef.current = false;
    clearTimers();
    setStatus("paused");
    const recognition = recognitionRef.current;
    try {
      recognition?.stop(); // still delivers the last words, then onend keeps them
    } catch {
      /* not running */
    }
    if (recognition) {
      // If the browser never reports the end, keep the words anyway.
      later(() => {
        if (recognitionRef.current === recognition && !listeningRef.current) {
          recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = null;
          commitSession();
        }
      }, 1500);
    }
  }, [commitSession]);

  const clear = useCallback(() => {
    committedRef.current = "";
    sessionRef.current = { final: "", interim: "" };
    setFinalText("");
    setInterimText("");
    save("");
  }, []);

  return { supported, status, finalText, interimText, error, start, stop, pause: stop, clear };
}
