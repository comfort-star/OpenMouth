# OpenMouth — Next.js + Supabase + Cloudflare Workers

## Architecture
- Next.js 15 / React 19 App Router
- Supabase Auth + PostgreSQL (existing project and schema)
- Cloudflare Workers hosting via the OpenNext Cloudflare adapter
- GitHub `main` branch connected to Cloudflare Workers Builds for automatic deployments

## Cloudflare deployment
The repository now includes `.github/workflows/deploy.yml`. GitHub Actions builds the Next.js app with OpenNext and deploys the Worker with Wrangler on pushes to `main` (or when manually started from the Actions tab).

### One-time GitHub setup
In GitHub, open **Settings → Secrets and variables → Actions** for `comfort-star/OpenMouth` and add:

**Repository variables** (Variables tab):
- `NEXT_PUBLIC_SUPABASE_URL` — `https://ccqidunwgsdpewjhlril.supabase.co`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — the Supabase `sb_publishable_` key from the project's API settings

**Repository secrets** (Secrets tab):
- `CLOUDFLARE_API_TOKEN` — a Cloudflare API token with the minimum required permissions to deploy Workers (Workers Scripts: Edit; account-level Workers permissions as required by Wrangler)
- `CLOUDFLARE_ACCOUNT_ID` — the Cloudflare account ID that owns the `openmouth` Worker

Do not paste either Cloudflare secret into chat or commit it to the repository. Never use a Supabase `service_role` or secret key; only the publishable key belongs in the public build variable.

### Avoiding duplicate deployments
The existing Cloudflare Git integration may still build and deploy this repository independently. After the first successful GitHub Actions deployment is confirmed, turn off automatic Git builds/deployments for this Worker in Cloudflare Dashboard, leaving the Worker and its runtime variables/secrets intact. Do not delete the Worker or its bindings.

The workflow installs dependencies with `npm install` because this repository currently has no `package-lock.json`. Committing a lockfile and pinning the OpenNext/Wrangler versions is a follow-up reliability improvement.

## Local development (optional)
Local Node.js is not required for Cloudflare's cloud build. If you later want to run the app locally:
1. Copy `.env.example` to `.env.local` and fill in the Supabase Project URL and publishable key.
2. Run `npm install`.
3. Run `npm run dev` and open http://localhost:3000.

## Supabase
The database schema is already initialized in the existing Supabase project. Do not rerun the initial migration against that production project.

Authentication → URL Configuration must include the deployed `workers.dev` URL (and later the custom domain) as allowed Site URL / Redirect URLs. Email provider must be enabled.

## Current scope / known next tasks
This is an early connected-app scaffold, not yet production-ready:
- Implement the searchable four-level scene picker on capture and review pages.
- Move review log + card schedule update into a single Postgres RPC transaction.
- Add server-side validation, rate limiting, password reset, account deletion/export, tests and production monitoring.
- Add AI candidate API; AI output remains preview-only until explicit user confirmation.
- Add due reminder workflow and later Web Push.
- Add robust CSV/JSON import with dry-run and commit.
