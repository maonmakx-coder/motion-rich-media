import { useEffect, useRef, useState, type ReactNode } from "react";
import { loadGoogleIdentity, makeNonce, type GoogleCredentialResponse } from "@/lib/google-sign-in";

type Props = {
  /** Google OAuth Client ID; empty shows `fallback` (the old redirect button). */
  clientId: string;
  /** Called with Google's ID token and the raw nonce whose hash Google put in it. */
  onCredential: (token: string, rawNonce: string) => void;
  /** Shown while Google's button loads, and instead of it when it cannot load. */
  fallback: ReactNode;
  /** Covers the button while another sign-in is running. */
  disabled?: boolean;
};

/**
 * Google's own «تسجيل الدخول باستخدام Google» button: its account chooser opens for this site, so
 * it shows the site's address instead of the Supabase project's.
 */
export function GoogleSignInButton({ clientId, onCredential, fallback, disabled = false }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  onCredentialRef.current = onCredential;
  const [state, setState] = useState<"loading" | "ready" | "failed">(clientId ? "loading" : "failed");

  useEffect(() => {
    if (!clientId) return;
    let live = true;
    let rawNonce = "";

    async function prepare() {
      const google = await loadGoogleIdentity();
      const nonce = await makeNonce();
      if (!live) return;
      rawNonce = nonce.raw;
      google.accounts.id.initialize({
        client_id: clientId,
        nonce: nonce.hashed,
        ux_mode: "popup",
        auto_select: false,
        itp_support: true,
        callback: (response: GoogleCredentialResponse) => {
          const used = rawNonce;
          // A nonce works once: the next press gets a new one.
          void prepare().catch(() => undefined);
          if (response.credential) onCredentialRef.current(response.credential, used);
        },
      });
      const box = boxRef.current;
      if (!box) return;
      box.replaceChildren();
      const width = Math.max(200, Math.min(400, Math.floor(wrapRef.current?.clientWidth || 320)));
      google.accounts.id.renderButton(box, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "signin_with",
        shape: "rectangular",
        logo_alignment: "center",
        locale: "ar",
        width,
      });
      setState("ready");
    }

    prepare().catch((error) => {
      console.error("Google sign-in button could not load", error);
      if (live) setState("failed");
    });
    return () => {
      live = false;
      window.google?.accounts.id.cancel();
    };
  }, [clientId]);

  return (
    <div ref={wrapRef} data-google-sign-in={state}>
      {state !== "ready" && fallback}
      <div className={state === "ready" ? "relative flex min-h-11 justify-center" : "hidden"}>
        <div ref={boxRef} className="flex w-full justify-center" />
        {disabled && <div aria-hidden="true" className="absolute inset-0 cursor-wait rounded-xl bg-background/60" />}
      </div>
    </div>
  );
}
