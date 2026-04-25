# Contributing to ampli-bootstrap

Thank you for your interest in contributing! This guide will help you get started.

## Code of Conduct

By participating in this project, you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md).

## Getting Started

### Prerequisites

See the [README](README.md) for prerequisites (mise, Docker, and optionally Xcode / Android Studio for mobile development).

### Setup

1. Fork and clone the repository
2. Follow the [Quick Start](README.md#quick-start) instructions
3. Create a feature branch from `main`

```bash
git checkout -b feat/your-feature-name
```

## Development Workflow

1. **Make changes** in your feature branch
2. **Test locally** — run the relevant apps with `mise run` commands and verify your changes work
3. **Commit** using conventional commit messages (see below)
4. **Push** your branch and open a Pull Request

## Commit Messages

We use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add user profile page
fix: resolve auth redirect loop
docs: update deployment guide
refactor: extract shared validation logic
chore: update dependencies
```

- `feat:` — a new feature
- `fix:` — a bug fix
- `docs:` — documentation only
- `refactor:` — code change that neither fixes a bug nor adds a feature
- `chore:` — build process, dependency updates, etc.
- `test:` — adding or updating tests

## Code Style

- **TypeScript** throughout — strict mode, no `any` unless absolutely necessary
- **Frontend (Next.js)**: Tailwind CSS for styling, App Router conventions
- **Mobile (Expo)**: Tamagui for components and theming
- **Edge Functions (Supabase)**: Deno runtime, follow the patterns in `supabase/functions/_shared/`
- **Background Jobs (Trigger.dev)**: Standard Node.js/TypeScript

Run the linter before submitting:

```bash
cd frontend && npm run lint
```

## Opening Issues

- **Bug reports**: Use the bug report template. Include steps to reproduce, expected behavior, and your environment details.
- **Feature requests**: Use the feature request template. Explain the problem you're solving and your proposed approach.
- **Security vulnerabilities**: Do NOT open a public issue. See [SECURITY.md](SECURITY.md) for responsible disclosure.

## Pull Requests

- Keep PRs focused — one feature or fix per PR
- Reference any related issues (e.g., `Closes #42`)
- Ensure CI checks pass before requesting review
- Update documentation if your change affects setup, configuration, or usage

## Project Structure

```
├── frontend/     # Next.js web app
├── mobile/       # React Native (Expo) mobile app
├── supabase/     # Database, auth, edge functions
├── trigger/      # Background jobs
├── scripts/      # Setup and configuration scripts
└── skills/       # Agent skills for AI-assisted development
```

Each directory has its own conventions — look at existing code for patterns before adding new files.

## Questions?

If something isn't clear, open an issue with the "question" label and we'll help you out.
