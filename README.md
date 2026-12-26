# Parent English Agent V2 — Next.js + Supabase

## What is included
- Next.js 15 / React 19 starter
- Supabase SSR client using cookie-based sessions
- Email/password sign-up and sign-in
- Authenticated overview
- Cloud card capture
- Due review list and simple interval scheduling
- Scene directory read page
- Server actions; browser never receives service-role credentials

## Setup
1. Create a Supabase project.
2. Run `supabase/migrations/001_initial_schema.sql` from the backend-foundation package in Supabase SQL Editor.
3. Copy `.env.example` to `.env.local` and fill in the Project URL and publishable/anon key.
4. `npm install`
5. `npm run dev`
6. Open http://localhost:3000

## Required Supabase settings
- Authentication > URL Configuration: set Site URL to your deployed URL (for local development use `http://localhost:3000`).
- Authentication > Providers: enable Email.
- If email confirmation is enabled, confirm the email before logging in.
- Never use or share the `service_role` key in the browser or chat.

## Current scope / known next tasks
This is the first connected-app scaffold, not a finished production system.
- Shared scene taxonomy includes a starter 4-level catalog; the reusable searchable cascading picker still needs implementation.
- Scene picker should become a reusable searchable tree on both capture and review.
- Review updates should be moved into a Postgres RPC transaction to atomically write review log + card schedule.
- Add input validation, rate limiting, password reset, account deletion/export, tests and production monitoring.
- Add AI candidate API route; AI output must remain preview-only until explicit user confirmation.
- Add scheduled reminder materialization and later Web Push.
- Add robust CSV parsing and import dry-run/commit endpoints.
