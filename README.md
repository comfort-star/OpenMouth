# OpenMouth — Next.js + Supabase + Cloudflare Workers

## Architecture
- Next.js 15 / React 19 App Router
- Supabase Auth + PostgreSQL (existing project and schema)
- Cloudflare Workers hosting via the OpenNext Cloudflare adapter
- GitHub `main` branch connected to Cloudflare Workers Builds for automatic deployments

## Cloudflare deployment
This repository is configured for Cloudflare Workers with:
- `@opennextjs/cloudflare`
- `open-next.config.ts`
- `wrangler.jsonc` (Worker name: `openmouth`)
- `npm run deploy` (builds with OpenNext and deploys with Wrangler)

In Cloudflare Dashboard:
1. Open **Workers & Pages** → **Create application** → **Connect to Git**.
2. Connect GitHub repository `comfort-star/OpenMouth`, production branch `main`.
3. The Worker name must be `openmouth` to match `wrangler.jsonc`.
4. Set the **Deploy command** to `npm run deploy`. Leave the separate Build command empty because the deploy script already runs the OpenNext build.
5. Add these build variables under **Settings → Build → Build variables and secrets**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
6. Add the same two values under **Settings → Variables and Secrets** for the Worker runtime if the server runtime needs them.
7. Save and deploy. Cloudflare will build and publish the Worker on pushes to `main`.

Use the Supabase Project URL and the `sb_publishable_` key. Never add a Supabase `service_role` or secret key to GitHub, client code, or build variables.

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
