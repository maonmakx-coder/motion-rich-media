import { useCallback, useEffect, useRef, useState } from "react";

// Minimal typing for the browser Web Speech API (Chrome, Edge, Safari).
type RecognitionAlternative = { transcript: string };
type RecognitionResult = ArrayLike<RecognitionAlternative> & { isFinal: boolean };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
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

function getRecognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Live speech-to-text: words appear while the person is still speaking
 * (interim results), confirmed phrases are kept, and recognition restarts on
 * its own when the browser ends a session (silence, ~60 s limit, network
 * hiccup), so fast continuous speech is not lost.
 */
export function useLiveTranscription(lang = "ar-EG") {
  const [supported, setSupported] = useState(true);
  const [status, setStatus] = useState<TranscriberStatus>("idle");
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [error, setError] = useState("");
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const wantListeningRef = useRef(false);
  const finalRef = useRef("");
  const interimRef = useRef("");
  const restartTimerRef = useRef<number | null>(null);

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
      setStatus("listening");
      setError("");
    };

    recognition.onresult = (event) => {
      let interim = "";
      let addedFinal = "";
      // Only read results that changed since the last event.
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript ?? "";
        if (!transcript) continue;
        if (result?.isFinal) addedFinal += `${transcript.trim()} `;
        else interim += transcript;
      }
      if (addedFinal) {
        finalRef.current += addedFinal;
        setFinalText(finalRef.current);
      }
      interimRef.current = interim;
      setInterimText(interim);
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        wantListeningRef.current = false;
        setError("يجب السماح للموقع باستخدام الميكروفون من إعدادات المتصفح.");
      } else if (event.error === "audio-capture") {
        wantListeningRef.current = false;
        setError("لم يتم العثور على ميكروفون متصل بالجهاز.");
      } else if (event.error === "network") {
        setError("الاتصال بالإنترنت ضعيف، جارٍ إعادة المحاولة...");
      }
      // "no-speech" and "aborted" are normal; onend restarts if needed.
    };

    recognition.onend = () => {
      // Keep whatever was still being spoken when the session ended.
      const pending = interimRef.current.trim();
      if (pending) {
        finalRef.current += `${pending} `;
        setFinalText(finalRef.current);
      }
      interimRef.current = "";
      setInterimText("");
      if (wantListeningRef.current) {
        // Restart immediately so there is no gap in the transcript.
        restartTimerRef.current = window.setTimeout(() => {
          if (wantListeningRef.current) startRecognition();
        }, 50);
        return;
      }
      setStatus((current) => (current === "idle" ? "idle" : "paused"));
    };

    recognitionRef.current = recognition;
    return () => {
      wantListeningRef.current = false;
      if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current);
      recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = null;
      try {
        recognition.abort();
      } catch {
        /* not running */
      }
      recognitionRef.current = null;
    };
  }, [lang, startRecognition]);

  const start = useCallback(() => {
    if (!recognitionRef.current) return;
    wantListeningRef.current = true;
    setError("");
    setStatus("starting"); // instant feedback while the microphone opens
    startRecognition();
  }, [startRecognition]);

  const pause = useCallback(() => {
    wantListeningRef.current = false;
    if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current);
    setStatus("paused");
    try {
      recognitionRef.current?.stop(); // stop() still delivers the last words
    } catch {
      /* not running */
    }
  }, []);

  const clear = useCallback(() => {
    finalRef.current = "";
    interimRef.current = "";
    setFinalText("");
    setInterimText("");
  }, []);

  return { supported, status, finalText, interimText, error, start, pause, clear };
}
