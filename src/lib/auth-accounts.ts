/** An account of the sign-in system (Supabase Auth), as shown to the site administrator. No passwords or secrets. */
export type AuthAccount = { id: string; email: string; full_name: string; created_at: string; last_sign_in_at: string | null };
