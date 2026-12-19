// «تسجيل الدخول باستخدام Google» handled by the site's own page (Google Identity Services).
//
// The usual Supabase sign-in sends the student to Google with Supabase's address as the return
// address, so Google's account chooser says «المتابعة إلى <project>.supabase.co». Here Google's
// own button opens the account chooser for this site (it says «المتابعة إلى» + the site's address),
// returns a signed Google ID token to the page, and the page hands it to Supabase
// (signInWithIdToken). The student account, the checks after sign-in and the data are the same.
//
// The Client ID is public (it is in every Google sign-in page); it is the same OAuth client that is
// saved in Supabase → Authentication → Providers → Google. Until it is filled in, the page keeps the
// old redirect sign-in.

/** Google OAuth Client ID (public, ends in .apps.googleusercontent.com). Empty: old sign-in. */
export const GOOGLE_CLIENT_ID = "434896012436-p25rs6osf840d90au9etinvb6dqnslcp.apps.googleusercontent.com";

const SCRIPT_URL = "https://accounts.google.com/gsi/client";

export type GoogleCredentialResponse = { credential?: string };

type GoogleIdentity = {
  accounts: {
    id: {
      initialize(config: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
        nonce?: string;
        ux_mode?: "popup" | "redirect";
        auto_select?: boolean;
        itp_support?: boolean;
        use_fedcm_for_button?: boolean;
      }): void;
      renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
      cancel(): void;
    };
  };
};

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

let loading: Promise<GoogleIdentity> | null = null;

/** Loads Google's sign-in script once per page; fails after `timeoutMs`. */
export function loadGoogleIdentity(timeoutMs = 10000): Promise<GoogleIdentity> {
  if (typeof window === "undefined") return Promise.reject(new Error("NO_WINDOW"));
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (!loading) {
    loading = new Promise<GoogleIdentity>((resolve, reject) => {
      const timer = window.setTimeout(() => fail(new Error("GOOGLE_SCRIPT_TIMEOUT")), timeoutMs);
      function fail(error: Error) {
        window.clearTimeout(timer);
        loading = null;
        reject(error);
      }
      let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_URL}"]`);
      if (!script) {
        script = document.createElement("script");
        script.src = SCRIPT_URL;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", () => {
        window.clearTimeout(timer);
        if (window.google?.accounts?.id) resolve(window.google);
        else fail(new Error("GOOGLE_SCRIPT_EMPTY"));
      });
      script.addEventListener("error", () => fail(new Error("GOOGLE_SCRIPT_FAILED")));
    });
  }
  return loading;
}

/**
 * A fresh nonce pair: Google receives the SHA-256 (hex) and puts it in the ID token; Supabase
 * receives the raw value, hashes it and checks it matches, so a token can be used only once.
 */
export async function makeNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const raw = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { raw, hashed };
}

/** True when the accounts system refused the token because its CAPTCHA protection is on. */
export function isCaptchaRefusal(error: unknown) {
  const text = error instanceof Error ? error.message.toLowerCase() : String(error ?? "").toLowerCase();
  return text.includes("captcha");
}
