import { useEffect, useRef, useState } from "react";
import { getRecaptchaSiteKey } from "@/lib/student-email-auth.functions";

type Grecaptcha = {
  ready: (callback: () => void) => void;
  render: (element: HTMLElement, options: Record<string, unknown>) => number;
  reset: (widgetId?: number) => void;
};
declare global {
  interface Window {
    grecaptcha?: Grecaptcha;
  }
}

let siteKeyRequest: Promise<string | null> | null = null;
let scriptRequest: Promise<Grecaptcha> | null = null;

function loadSiteKey() {
  siteKeyRequest ??= getRecaptchaSiteKey()
    .then((result) => result.siteKey)
    .catch((error) => {
      console.error("reCAPTCHA key could not be read", error);
      siteKeyRequest = null;
      return null;
    });
  return siteKeyRequest;
}

function loadScript() {
  scriptRequest ??= new Promise<Grecaptcha>((resolve, reject) => {
    const done = () => window.grecaptcha?.ready(() => resolve(window.grecaptcha!));
    if (window.grecaptcha?.render) return done();
    const script = document.createElement("script");
    script.src = "https://www.google.com/recaptcha/api.js?render=explicit&hl=ar";
    script.async = true;
    script.defer = true;
    script.onload = done;
    script.onerror = () => {
      scriptRequest = null;
      reject(new Error("reCAPTCHA script could not be loaded"));
    };
    document.head.appendChild(script);
  });
  return scriptRequest;
}

type Props = {
  /** The token once «أنا لست روبوتًا» is checked; null when it expires or is reset. */
  onToken: (token: string | null) => void;
  /** Changing it clears the box (a token can be used once). */
  resetKey: number;
};

/** Google reCAPTCHA «أنا لست روبوتًا» for the student sign-in, sign-up and recovery forms. */
export function RecaptchaCheckbox({ onToken, resetKey }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<number | null>(null);
  const tokenCallback = useRef(onToken);
  tokenCallback.current = onToken;
  const [state, setState] = useState<"loading" | "ready" | "off" | "error">("loading");

  useEffect(() => {
    let live = true;
    loadSiteKey().then(async (siteKey) => {
      if (!live) return;
      if (!siteKey) return setState("off");
      try {
        const grecaptcha = await loadScript();
        if (!live || !container.current || widget.current !== null) return;
        widget.current = grecaptcha.render(container.current, {
          sitekey: siteKey,
          size: window.innerWidth < 360 ? "compact" : "normal",
          callback: (token: string) => tokenCallback.current(token),
          "expired-callback": () => tokenCallback.current(null),
          "error-callback": () => tokenCallback.current(null),
        });
        setState("ready");
      } catch (error) {
        console.error(error);
        if (live) setState("error");
      }
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (resetKey === 0 || widget.current === null) return;
    window.grecaptcha?.reset(widget.current);
    tokenCallback.current(null);
  }, [resetKey]);

  return (
    <div className="space-y-1" data-recaptcha={state}>
      <div ref={container} className={state === "off" || state === "error" ? "hidden" : "min-h-[78px] max-w-full overflow-hidden"} />
      {state === "loading" && <p className="text-xs text-muted-foreground">جارٍ تحميل التحقق «أنا لست روبوتًا»...</p>}
      {state === "error" && <p className="text-xs font-semibold text-destructive">تعذر تحميل التحقق «أنا لست روبوتًا». تحقق من الاتصال ثم حدّث الصفحة.</p>}
      {state === "off" && <p className="text-xs text-muted-foreground">التحقق «أنا لست روبوتًا» (reCAPTCHA) لم يُفعَّل بعد من إدارة الموقع.</p>}
    </div>
  );
}
