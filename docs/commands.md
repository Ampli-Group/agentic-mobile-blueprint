# Available Commands

All commands are run via [mise](https://mise.jdx.dev/). See `.mise.toml` for the full configuration.

## Core Commands

| Command | Alias | Description |
| ------- | ----- | ----------- |
| `mise run install` | | Install all npm dependencies |
| `mise run configure` | | Configure environment variables with local Supabase credentials |
| `mise run setup:prod` | `mise run prod-setup` | **Interactive production setup wizard** |

## Running Services

| Command | Alias | Description |
| ------- | ----- | ----------- |
| `mise run supabase` | `mise run sb` | Start Supabase only (database, auth, storage) |
| `mise run supabase:function` | `mise run backend` | Start Supabase Edge Functions |
| `mise run supabase:stop` | | Stop Supabase |
| `mise run frontend` | `mise run f` | Start web app (dev server) |
| `mise run frontend:build` | | Build web app for production |
| `mise run frontend:start` | | Start web app production server |
| `mise run mobile` | `mise run m` | Start Expo app (Expo Go) |
| `mise run mobile:ios` | | Start Expo app on iOS simulator (Expo Go) |
| `mise run mobile:android` | | Start Expo app on Android emulator (Expo Go) |
| `mise run mobile:run` | | Run Expo dev server (Expo Go) |
| `mise run mobile:run:ios` | | Build and run native iOS app on device/simulator |
| `mise run mobile:run:android` | | Build and run native Android app on device |
| `mise run mobile:crun:ios` | | Clean prebuild then run native iOS (clears cache) |
| `mise run mobile:crun:android` | | Clean prebuild then run native Android (clears cache) |
| `mise run trigger` | `mise run t` | Start Trigger.dev dev server |

## Utilities

| Command | Description |
| ------- | ----------- |
| `mise run status` | Check Supabase status |
| `mise run outdated` | Check for outdated packages |
| `mise run update` | Update all packages |

## Tools Installed by mise

| Tool | Version | Purpose |
| ---- | ------- | ------- |
| Node.js | 22 | Frontend, mobile, trigger |
| Deno | latest | Supabase Edge Functions |
| Supabase CLI | latest | Local Supabase dev |
