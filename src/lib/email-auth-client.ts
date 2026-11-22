// Student email sign-in, sign-up and password recovery from the browser: each one goes through the
// site's server with the Google reCAPTCHA token of the form (see student-email-auth.functions.ts).
import { supabase } from "@/integrations/supabase/client";
import { emailPasswordRecovery, emailPasswordSignIn, emailSignUp, type ServerAuthError } from "@/lib/student-email-auth.functions";

function asError(result: ServerAuthError) {
  return Object.assign(new Error(result.message), { code: result.code });
}

export async function signInWithEmail(email: string, password: string, captchaToken: string) {
  const result = await emailPasswordSignIn({ data: { email, password, captchaToken } });
  if (!result.ok) throw asError(result);
  const { error } = await supabase.auth.setSession(result.session);
  if (error) throw error;
}

export type EmailSignUp = { email: string; password: string; fullName: string; department?: string; studyYear?: string; redirectTo: string; captchaToken: string };

/** existing: the address already has an account; signedIn: no confirmation email was needed. */
export async function signUpWithEmail(input: EmailSignUp): Promise<{ existing: boolean; signedIn: boolean }> {
  const result = await emailSignUp({ data: input });
  if (!result.ok) throw asError(result);
  if (result.session) {
    const { error } = await supabase.auth.setSession(result.session);
    if (error) throw error;
  }
  return { existing: result.existing, signedIn: Boolean(result.session) };
}

export async function sendPasswordRecovery(email: string, redirectTo: string, captchaToken: string) {
  const result = await emailPasswordRecovery({ data: { email, redirectTo, captchaToken } });
  if (!result.ok) throw asError(result);
}
