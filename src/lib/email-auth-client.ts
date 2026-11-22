// Student email sign-in, sign-up and password recovery from the browser. With Google reCAPTCHA keys
// set, each one goes through the site's server with the form's reCAPTCHA token (see
// student-email-auth.functions.ts); without them (token NO_RECAPTCHA) it goes to Supabase Auth directly.
import { supabase } from "@/integrations/supabase/client";
import { NO_RECAPTCHA } from "@/components/site/RecaptchaCheckbox";
import { emailPasswordRecovery, emailPasswordSignIn, emailSignUp, type ServerAuthError } from "@/lib/student-email-auth.functions";

function asError(result: ServerAuthError) {
  return Object.assign(new Error(result.message), { code: result.code });
}

export async function signInWithEmail(email: string, password: string, captchaToken: string) {
  if (captchaToken === NO_RECAPTCHA) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return;
  }
  const result = await emailPasswordSignIn({ data: { email, password, captchaToken } });
  if (!result.ok) throw asError(result);
  const { error } = await supabase.auth.setSession(result.session);
  if (error) throw error;
}

export type EmailSignUp = { email: string; password: string; fullName: string; department?: string; studyYear?: string; redirectTo: string; captchaToken: string };

/** existing: the address already has an account; signedIn: no confirmation email was needed. */
export async function signUpWithEmail(input: EmailSignUp): Promise<{ existing: boolean; signedIn: boolean }> {
  if (input.captchaToken === NO_RECAPTCHA) {
    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        emailRedirectTo: input.redirectTo,
        data: { full_name: input.fullName, ...(input.department ? { department: input.department } : {}), ...(input.studyYear ? { study_year: input.studyYear } : {}) },
      },
    });
    if (error) throw error;
    const identities = data.user?.identities;
    return { existing: Array.isArray(identities) && identities.length === 0, signedIn: Boolean(data.session) };
  }
  const result = await emailSignUp({ data: input });
  if (!result.ok) throw asError(result);
  if (result.session) {
    const { error } = await supabase.auth.setSession(result.session);
    if (error) throw error;
  }
  return { existing: result.existing, signedIn: Boolean(result.session) };
}

export async function sendPasswordRecovery(email: string, redirectTo: string, captchaToken: string) {
  if (captchaToken === NO_RECAPTCHA) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
    return;
  }
  const result = await emailPasswordRecovery({ data: { email, redirectTo, captchaToken } });
  if (!result.ok) throw asError(result);
}
