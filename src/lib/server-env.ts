// Server-side Supabase settings. Lovable's hosting provides SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY
// at runtime; other hosts (e.g. Vercel) may not, so the public values from the project's .env are
// baked in at build time as a fallback. Both are public (they are also in the browser bundle);
// secret keys (SUPABASE_SERVICE_ROLE_KEY) are never baked in and must be set on the host.
const BUILD_URL = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
const BUILD_PUBLISHABLE_KEY = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;

export function supabaseUrl() {
  return process.env["SUPABASE_URL"] || BUILD_URL || "";
}

export function supabasePublishableKey() {
  return process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["SUPABASE_ANON_KEY"] || BUILD_PUBLISHABLE_KEY || "";
}
