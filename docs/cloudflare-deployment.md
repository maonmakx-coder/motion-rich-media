# Cloudflare Workers deployment

This project can be deployed to Cloudflare Workers with the official Cloudflare Vite plugin. The current Lovable-hosted site remains unchanged until a Cloudflare deployment has been tested and the domain is intentionally switched.

## 1. Install and validate

Use Node.js 22.12 or later, then run:

```sh
pnpm install
pnpm run build
pnpm exec wrangler deploy --dry-run
```

The dry run validates the generated Worker bundle without publishing it. Do not add `--config wrangler.jsonc` to the dry-run/deploy command: the Cloudflare Vite plugin generates a deployment config and Wrangler must use that generated config.

To publish after completing the account setup:

```sh
pnpm run deploy
```

Authenticate Wrangler first with `pnpm exec wrangler login`, or connect this GitHub repository to Cloudflare Workers Builds.

## 2. Configure build-time public variables

In the Cloudflare build environment, configure these public values when the build does not already receive them from the repository's local Vite environment:

- `VITE_SUPABASE_URL`: the existing Supabase project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: the existing Supabase publishable key.

These values are embedded in browser code and are not secrets. Never use a Supabase service-role key as a `VITE_*` variable.

## 3. Add Worker runtime variables and secrets

In Cloudflare Dashboard → Workers & Pages → `motion-rich-media` → Settings → Variables and Secrets, add:

| Name | Type | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | Variable | Existing Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Variable | Existing Supabase publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Server-only Supabase administration and private storage |
| `ADMIN_PASSCODES` | Secret | Existing comma-separated admin passcodes |
| `ADMIN_ACCOUNT_PASSWORD` | Secret | Password for the reserved admin auth account |

`SUPABASE_ANON_KEY` is only an optional fallback for older Supabase anon keys if `SUPABASE_PUBLISHABLE_KEY` is not configured.

Do not put secret values in GitHub, source files, `.env` files committed to the repository, or this deployment guide. The existing Supabase service-role key and admin credentials must be copied directly from the trusted secret store into Cloudflare's Secret fields.

The Worker uses `process.env` for its server-side configuration. The Wrangler compatibility date is intentionally current so Cloudflare's default Node.js compatibility and environment population are enabled.

For local Worker development, keep secrets in an untracked `.dev.vars` file (already ignored by Git):

```dotenv
SUPABASE_URL=...
SUPABASE_PUBLISHABLE_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
ADMIN_PASSCODES=...
ADMIN_ACCOUNT_PASSWORD=...
```

## 4. Supabase Auth redirect allowlist

After the first Cloudflare deployment gives you its real `workers.dev` URL, add that exact origin and any final custom domain to Supabase Dashboard → Authentication → URL Configuration → Redirect URLs. Set the production Site URL to the final chosen domain only when you are ready to switch.

Keep the Google and Microsoft provider callback URI pointed at the existing Supabase callback:

`https://qlmtzfazxtrayeukireu.supabase.co/auth/v1/callback`

The OAuth provider callback is still Supabase; only the app's post-login redirect origin changes. Do not disable existing redirect URLs until sign-in has been tested on the new host.

## 5. Verify before changing the live domain

Test the Cloudflare URL first:

- Public home page, all department pages, news, gallery, library and schedule pages.
- Student email/password sign-in, registration, email confirmation, Google and Microsoft OAuth, and the student profile.
- Admin sign-in, admin-only functions, student account listing and deletion controls.
- Sign-language videos, thumbnails, uploads and private media routes.
- PDF schedule/file viewing and downloads.
- Mobile layout and browser console/network errors.

Only after these tests pass should the custom domain be pointed to Cloudflare. The old `*.lovable.app` site remains available until then. This migration does not create, delete, or modify any Supabase tables, users, records, buckets, or stored files.
