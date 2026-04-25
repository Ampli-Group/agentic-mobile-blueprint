# Environment Variables

Each app in the monorepo has its own `.env.local` file with environment-specific variables. Run `mise run configure` to auto-generate these from your local Supabase instance.

## Env Files

| Folder | File | Purpose |
|--------|------|---------|
| `supabase/functions/` | `.env.local` | Edge Functions (AI keys, Langfuse, Sentry) |
| `frontend/` | `.env.local` | Supabase URL, Sentry, PostHog |
| `mobile/` | `.env.local` | Supabase URL, Sentry, PostHog |
| `trigger/` | `.env.local` | Trigger.dev key, Supabase service key |

Each folder also has a `.env.example` showing all available variables.

## Naming Conventions

Different platforms require different prefixes for public (client-side) variables:

| Platform | Prefix | Scope |
|----------|--------|-------|
| Next.js (frontend) | `NEXT_PUBLIC_` | Exposed to browser |
| Expo (mobile) | `EXPO_PUBLIC_` | Bundled into the app |
| Supabase Functions | No prefix | Server-only |
| Trigger.dev | No prefix | Server-only |

Variables without a public prefix are server-only and never exposed to the client.

## Local Development Ports

| Service | Port | URL |
|---------|------|-----|
| Frontend | 3000 | [http://localhost:3000](http://localhost:3000) |
| Supabase API | 54321 | [http://127.0.0.1:54321](http://127.0.0.1:54321) |
| Supabase Studio | 54323 | [http://127.0.0.1:54323](http://127.0.0.1:54323) |
| Supabase DB | 54322 | postgresql://localhost:54322 |
| Inbucket (email) | 54324 | [http://127.0.0.1:54324](http://127.0.0.1:54324) |

## Common Issues

**Mobile simulator can't connect to Supabase:** The mobile simulator can't use `localhost` — it needs your machine's local IP address (e.g., `192.168.1.100`). Run `mise run configure` to auto-detect the correct IP, or update the Supabase URL in `mobile/.env.local` manually.

**Env vars out of date after Supabase restart:** If Supabase restarts or your IP changes, run `mise run configure` again to regenerate all env files.

**Production env vars:** Run `mise run setup:prod` for the interactive production setup wizard, which generates env files for all services. See [dev-to-prod.md](../dev-to-prod.md) for details.
