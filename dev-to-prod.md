# Development to Production Guide

Quick guide to deploy your app to production using automated workflows.

---

## Overview

| Component | Development | Production | Deployment |
|-----------|-------------|------------|------------|
| **Frontend** | `localhost:3000` | Vercel | GitHub Actions (tag push) |
| **Mobile** | Expo Go / Simulator | App Store / Play Store | GitHub Actions (tag push) |
| **Database** | Local Supabase | Supabase Cloud | GitHub Actions (tag push) |
| **Background Jobs** | Trigger.dev dev | Trigger.dev Cloud | Manual |

**Deployment Philosophy:**
- ✅ Tag-based deployments (no staging environments)
- ✅ Context-aware (only changed services deploy)
- ✅ Automated via GitHub Actions

---

## Setup Process

### 1. Prerequisites

Create accounts for services you need:

| Service | URL | Required |
|---------|-----|----------|
| [Supabase](https://supabase.com) | Database, Auth, Edge Functions | ✅ Yes |
| [Vercel](https://vercel.com) | Frontend hosting | If deploying frontend |
| [Expo/EAS](https://expo.dev) | Mobile builds | If deploying mobile |
| [Trigger.dev](https://trigger.dev) | Background jobs | Optional |
| [Sentry](https://sentry.io) | Error tracking | Optional |
| [PostHog](https://posthog.com) | Analytics | Optional |

### 2. Run Setup Script

```bash
mise run setup:prod
```

**The script will:**
1. Ask which services you're using
2. Guide you to collect credentials from each service
3. Generate `.env` files for all components
4. Create GitHub Actions secrets template

**Generated files:**
- `frontend/.env` - Frontend config
- `mobile/.env` - Mobile config  
- `supabase/functions/.env` - Edge Functions
- `trigger/.env` - Background jobs
- `.github/workflows/.env` - GitHub secrets template

### 3. Manual First Deployments

Test each service manually before enabling automation:

#### Supabase
```bash
# Set access token (from script output)
export SUPABASE_ACCESS_TOKEN="sbp_..."

# Link and deploy
supabase link --project-ref your-project-id
supabase db push
supabase functions deploy
```

#### Vercel
1. Create project at [vercel.com](https://vercel.com/new)
2. **CRITICAL: Set Root Directory to `frontend`** in project settings → Build & Deployment → Root Directory
   - Without this, Vercel tries to build from the repo root and fails
   - Settings URL: `https://vercel.com/[org]/[project]/settings/build-and-deployment`
3. Add environment variables from `frontend/.env`
4. Get your token at [vercel.com/account/settings/tokens](https://vercel.com/account/settings/tokens)
5. Deploy once:
```bash
cd frontend
npx vercel --prod
```

#### Mobile (Expo)
```bash
cd mobile

# Configure EAS (creates eas.json)
npx eas-cli login
npx eas-cli build:configure

# Build (credentials configured interactively)
npx eas-cli build --platform ios --profile production
npx eas-cli build --platform android --profile production

# Wait for builds (~15-30 min)
npx eas-cli build:list

# Submit manually
npx eas-cli submit --platform ios --latest
npx eas-cli submit --platform android --latest
```

### 4. Enable GitHub Actions

**Add secrets to GitHub:**
1. Go to repo → Settings → Secrets and variables → Actions
2. Add each secret from `.github/workflows/.env`

**Or via CLI:**
```bash
gh auth login
gh secret set SUPABASE_ACCESS_TOKEN --body "sbp_..."
# ... repeat for each secret
```

**Add secrets to other services:**
- **Supabase Functions**: `supabase secrets set --env-file supabase/functions/.env`
- **Vercel**: Add from `frontend/.env` in project settings → Environment Variables
- **Trigger.dev**: Add from `trigger/.env` in project dashboard

---

## Deploying

### Create a Release

```bash
git tag v1.0.0 -m "Release notes"
git push origin v1.0.0
```

### What Happens

GitHub Actions automatically:
1. Checks which files changed since last tag
2. Deploys only changed services:
   - `frontend/**` changed → Deploy to Vercel
   - `supabase/**` changed → Deploy migrations & functions
   - `mobile/**` changed → Build iOS/Android apps

### Examples

**Frontend hotfix:**
```bash
git tag v1.0.1
git push origin v1.0.1

✅ Frontend deploys
⏭️  Supabase skips (no changes)
⏭️  Mobile skips (saves EAS build quota!)
```

**Full release:**
```bash
git tag v1.1.0
git push origin v1.1.0

✅ Frontend deploys
✅ Supabase deploys
✅ Mobile builds
```

### Mobile Submissions

Builds queue automatically, but submissions are manual:

**Via GitHub Actions:**
```bash
# After build completes
gh workflow run submit-mobile.yml -f platform=all
```

**Via CLI:**
```bash
cd mobile
npx eas-cli submit --platform ios --latest
npx eas-cli submit --platform android --latest
```

---

## Workflows Reference

| Workflow | Trigger | Purpose |
|----------|---------|---------|
| `deploy-frontend.yml` | Tag push / Manual | Deploy frontend to Vercel |
| `deploy-supabase.yml` | Tag push / Manual | Deploy DB + Edge Functions |
| `build-mobile.yml` | Tag push / Manual | Build iOS/Android apps |
| `submit-mobile.yml` | Manual only | Submit apps to stores |

**All workflows are context-aware** - they skip if no relevant files changed.

---

## Versioning

### Mobile Apps

Git commit count is used for build numbers:

```bash
Tag: v1.2.0
Commits: 247

Result:
- iOS: 1.2.0 (build 247)
- Android: 1.2.0 (versionCode 247)
```

### Semantic Versioning

- `v1.0.0` - Major (breaking changes)
- `v1.1.0` - Minor (new features)
- `v1.1.1` - Patch (bug fixes)

---

## Monitoring

### Check Status

- **GitHub Actions**: `https://github.com/[org]/[repo]/actions`
- **Vercel**: [vercel.com/dashboard](https://vercel.com/dashboard)
- **Supabase**: [supabase.com/dashboard](https://supabase.com/dashboard)
- **Expo/EAS**: [expo.dev](https://expo.dev)
- **Trigger.dev**: [trigger.dev](https://trigger.dev)


---


## Quick Reference

### Commands

```bash
# Setup
mise run setup:prod              # Interactive setup

# Deploy
git tag v1.0.0 -m "Release"
git push origin v1.0.0           # Auto-deploys changed services

```

---

**Ready to deploy?**

```bash
mise run setup:prod
```
