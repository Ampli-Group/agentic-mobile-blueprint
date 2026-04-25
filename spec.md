# Tech Stack Overview

Our stack is designed to **ship fast**, **scale cleanly**, and **stay production-ready** from day one.  
Each tool is chosen for a clear responsibility and long-term maintainability.

---

## Backend & Infrastructure

### Supabase
- **Auth** – User authentication and authorization
- **Database** – PostgreSQL as the primary relational database
- **Storage** – File uploads (images, documents, media)
- **Backend Logic** – Serverless Edge Functions for APIs and business logic

Supabase provides a full backend platform with minimal setup, enabling rapid development while staying robust and scalable.

### Supabase Vault
- **Secret management** inside Supabase (store sensitive values securely)
- Enables Edge Functions and backend services to access secrets without exposing them to clients
- Helpful for **API keys**, **service credentials**, and **secure configuration**

Vault improves security hygiene and makes it easier to manage secrets across environments.

---

## Background Jobs & Workflows

### Trigger.dev
- **Async / background jobs** for long-running or multi-step workflows
- Built-in **retries**, **scheduling**, **durable execution**, and **workflow orchestration**
- Ideal for tasks like:
  - LLM pipelines / agent workflows
  - file processing (PDFs, media)
  - data sync jobs
  - sending emails / notifications

Trigger.dev complements Supabase Edge Functions by handling work that should not block API requests or may exceed typical serverless time limits.

---

## Mobile Applications

### React Native (Expo)
- Single codebase for **iOS and Android**
- Fast development cycles with Expo tooling
- Easy access to native device features

### Tamagui
- High-performance UI components with native feel
- Built-in design tokens and theming system
- Optimizing compiler for better runtime performance
- Works across React Native and web (if needed)

---

## Web Application

### Next.js (App Router)
- React framework with server-side rendering and static generation
- File-based routing with App Router
- Optimized for performance with Turbopack
- Server Components for improved load times

### Tailwind CSS
- Utility-first CSS framework
- Zero runtime overhead
- Rapid UI development with consistent design

### State Management
- **Zustand** – Lightweight client state management
- **TanStack Query** – Server state, caching, and data fetching
- **React Hook Form + Zod** – Type-safe form handling and validation

---

## Hosting & Deployment

### Vercel
- Hosting for the Next.js web application
- Automatic deployments from Git
- Preview environments for every pull request
- Edge functions and serverless API routes

---

## Monitoring & Analytics

### Sentry
- Error tracking
- Crash reporting (mobile & web)
- Performance monitoring

Ensures we quickly detect, diagnose, and fix production issues.

### PostHog
- User behavior analytics
- Event tracking and funnels
- Feature usage insights

Helps us understand how users interact with the product and make data-driven decisions.

### Langfuse
- LLM request tracing via `@langfuse/tracing` SDK
- Agent and prompt monitoring
- Automatic token usage and cost tracking (built-in pricing for OpenAI, Anthropic, Google)
- Integrated with `multi-llm-ts` for unified provider abstraction

Provides visibility into AI behavior, performance, and cost.

### Vercel Analytics
- Core Web Vitals monitoring
- Real user performance metrics
- Speed insights

---

## AI & LLM Providers

### multi-llm-ts
- Unified TypeScript library for multiple LLM providers
- Single API for text generation, streaming, and image generation
- Simplifies provider switching and fallbacks

### OpenAI
- General-purpose LLMs (GPT-4, etc.)
- Image generation with `gpt-image-1`

### Anthropic
- Safety-focused and high-quality reasoning models (Claude)
- Strong for long-context and structured outputs

### Google (Gemini)
- Multimodal and reasoning capabilities
- Image generation with `gemini-3-pro-image`

Using multiple providers allows flexibility, cost optimization, and avoids vendor lock-in.

---

## Summary

This stack balances:
- ⚡ Speed of development
- 🧠 Observability and insight
- 🔒 Security and reliability
- 📈 Scalability as the product grows
