<div align="center">

<img src="./.github/assets/hero.svg" alt="Emotix — Your AI Research Team. Open Source." width="100%" />

<br />
<br />

[![License: MIT](https://img.shields.io/badge/License-MIT-6172f3.svg?style=flat-square&labelColor=0a0a0b)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-6172f3.svg?style=flat-square&labelColor=0a0a0b)](https://www.typescriptlang.org/)
[![Node](https://img.shields.io/badge/Node-20+-6172f3.svg?style=flat-square&labelColor=0a0a0b)](https://nodejs.org/)
[![Next.js](https://img.shields.io/badge/Next.js-14-6172f3.svg?style=flat-square&labelColor=0a0a0b)](https://nextjs.org/)
[![Status](https://img.shields.io/badge/Status-Released-6172f3.svg?style=flat-square&labelColor=0a0a0b)](#)

<br />

[**Quick Start**](#-quick-start) ·
[**Architecture**](#-architecture) ·
[**Tech Stack**](#-tech-stack) ·
[**Why Open Source**](#-why-open-source) ·
[**License**](#-license)

</div>

<br />

---

<br />

## What is Emotix

> Think Perplexity, but purpose-built for **founders**, **product teams**, and **consultants** who need market sizing, competitor analysis, user personas, and pricing strategy backed by **real internet evidence** — not AI hallucinations.

Built over **6 months** of full-time engineering. Released to the world after not finding product-market fit. The product works. Distribution didn't.

If you can give it a home, take it.

<br />

<div align="center">

<img src="./.github/assets/pipeline.svg" alt="Emotix research pipeline" width="100%" />

</div>

<br />

---

<br />

## What's Inside

A **monorepo** with four production-ready apps:

<table>
<tr>
<td width="50%" valign="top">

### `backend/`
**Express + TypeScript**

Multi-agent AI orchestration, 55 research tools, real web search via SearXNG, Stripe billing, WebSocket streaming, JWT + Google OAuth.

</td>
<td width="50%" valign="top">

### `frontend/`
**Next.js 14 + React 18**

User-facing chat interface, real-time card rendering, 15+ research card types, Zustand state, Tailwind, Framer Motion.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### `superadmin/`
**Next.js 14 + Tailwind**

Full admin dashboard. User management, system health, AI model config, blog CMS, promo codes, announcements.

</td>
<td width="50%" valign="top">

### `landing-page/`
**Next.js (Static Export)**

Marketing site with SEO-optimized blog. Built for Cloudflare Pages. Article schemas, OG tags, FAQ schemas.

</td>
</tr>
</table>

<br />

---

<br />

## ⚡ Highlights

<table>
<tr>
<td>

**🧠 55 Research Tools**
Competitor analysis, market sizing, personas, SWOT, GTM strategy, pricing analysis, wireframes, and more.

</td>
<td>

**🤖 Multi-Agent Pipeline**
Agents collaborate in parallel — research, validate, synthesize, normalize — all in one request.

</td>
</tr>
<tr>
<td>

**🔍 Real Web Search**
SearXNG aggregates Google, Brave, DuckDuckGo, Bing, Qwant. Self-hosted. Zero hallucinations.

</td>
<td>

**🎯 Smart Routing**
Intent classifier routes user questions to the right tools automatically. No prompt engineering required.

</td>
</tr>
<tr>
<td>

**💳 Stripe Billing**
Full subscription system with credit packs, top-ups, and webhook handling — already integrated.

</td>
<td>

**📨 Email Automation**
5-email onboarding drip via Resend. Tracking webhook for opens/clicks. All built-in.

</td>
</tr>
</table>

<br />

---

<br />

## 🚀 Quick Start

### Prerequisites

- **Node.js 20+** and **npm**
- **Docker** (for PostgreSQL, Redis, SearXNG)
- API keys: Google Gemini, DeepSeek, OpenAI, Resend

### One-shot setup

```bash
# 1. Clone
git clone https://github.com/agshinrajabov/emotix-oss.git
cd emotix-oss

# 2. Start infrastructure (Postgres + Redis + SearXNG)
docker compose up -d

# 3. Configure backend
cp backend/.env.example backend/.env
# → Edit backend/.env and fill in your API keys

# 4. Install everything
npm install --workspaces

# 5. Run migrations
cd backend && npm run migration:run && cd ..
```

### Run the apps

In separate terminals:

```bash
npm run dev:backend     # → http://localhost:3001
npm run dev:frontend    # → http://localhost:3000
npm run dev:superadmin  # → http://localhost:3002
npm run dev:landing     # → http://localhost:3003 (optional)
```

Open **http://localhost:3000** and sign up. You're researching markets.

<br />

### Required API Keys

| Service | Why | Get it |
|---------|-----|--------|
| **Google Gemini** | Primary AI model | [aistudio.google.com](https://aistudio.google.com/apikey) |
| **DeepSeek** | Fallback AI model | [platform.deepseek.com](https://platform.deepseek.com/api_keys) |
| **OpenAI** | Web search tool calls | [platform.openai.com](https://platform.openai.com/api-keys) |
| **Resend** | Transactional email | [resend.com](https://resend.com/api-keys) |
| **Stripe** | Payments (optional) | [dashboard.stripe.com](https://dashboard.stripe.com/apikeys) |

<br />

---

<br />

## 🏗 Architecture

```mermaid
graph TB
    subgraph Clients
        F[Frontend<br/>Next.js :3000]
        S[Superadmin<br/>Next.js :3002]
        L[Landing<br/>Static]
    end

    subgraph Backend
        B[Express + Socket.IO<br/>:3001]
        IC[Intent Classifier]
        TS[Tool Selector]
        AG[Agent Orchestra]
        CN[Card Normalizer]
    end

    subgraph Infrastructure
        PG[(PostgreSQL<br/>:5432)]
        RD[(Redis<br/>:6379)]
        SX[SearXNG<br/>:8888]
    end

    subgraph AI
        GM[Gemini]
        DS[DeepSeek]
        OA[OpenAI]
    end

    F -.HTTP/WS.-> B
    S -.HTTP.-> B
    B --> IC --> TS --> AG --> CN
    AG --> SX
    AG --> GM
    AG --> DS
    AG --> OA
    B --> PG
    B --> RD

    style F fill:#6172f3,stroke:#0a0a0b,color:#fff
    style S fill:#6172f3,stroke:#0a0a0b,color:#fff
    style B fill:#0a0a0b,stroke:#6172f3,color:#fff
    style AG fill:#0a0a0b,stroke:#6172f3,color:#fff
```

<br />

---

<br />

## 🛠 Tech Stack

<table>
<tr>
<td valign="top" width="33%">

**Backend**
- TypeScript 5
- Node.js 20+
- Express.js
- Socket.IO
- TypeORM
- PostgreSQL 15+
- Redis 7
- Bull (queues)
- Zod
- Passport.js

</td>
<td valign="top" width="33%">

**Frontend**
- Next.js 14 (App Router)
- React 18
- TypeScript
- Tailwind CSS
- shadcn/ui
- Radix UI
- Framer Motion
- Zustand
- TanStack Query
- Socket.IO Client

</td>
<td valign="top" width="33%">

**Infrastructure**
- SearXNG (self-hosted)
- Stripe (subscriptions)
- Resend (email)
- Sentry (errors)
- Winston (logs)
- PM2 (process)
- Nginx (proxy)
- Cloudflare Pages
- Docker

</td>
</tr>
</table>

**AI Providers** — `Google Gemini` (primary) → `DeepSeek` (fallback) → `OpenAI` (web search)

<br />

---

<br />

## ✅ What Works · ⚠️ What Doesn't

<table>
<tr>
<td valign="top" width="50%">

### ✅ What's Solid

- Production-tested for 6 months on Hetzner VPS
- 425 real users signed up over the lifetime
- Full Stripe billing integration, tested
- 55 research tools tested in production
- WebSocket streaming, card rendering polished
- Comprehensive admin panel
- Email onboarding drip system
- Multi-provider AI failover

</td>
<td valign="top" width="50%">

### ⚠️ Known Issues

- Gemini occasionally returns `MALFORMED_FUNCTION_CALL`
- Free tier rate limiting is loose
- Limited automated tests for agent logic
- Some `specs/` docs are outdated
- No automatic schema migration in CI

</td>
</tr>
</table>

<br />

### 💔 What didn't work

> The product works. **Distribution didn't.**
>
> The AI research space is competitive (Perplexity, ChatGPT, Gemini Pro). 425 signups, $0 MRR, near-zero email engagement after 6 months.
>
> If you fork this, **start with distribution, not features.**

<br />

---

<br />

## 📓 Code Quality Caveats

This codebase shipped from a real production environment built solo over 6 months. Honest disclosure of what you'll find:

**Architectural debt (the real reason this isn't a reference implementation):**
- A few very large service files (`SessionService.ts` ~5.4k lines, `DeliverableService.ts` ~5.3k lines, `AgentOrchestrator.ts` ~3.7k lines). They work, but they're prime refactoring targets.
- One large React page (`office/[productId]/page.tsx` ~3.4k lines) with many overlapping useState concerns. Splitting it into sub-routes / smaller components is the obvious next step.

**TypeScript hygiene:**
- Heavy `any` typing in some hot paths — particularly agent orchestration, tool execution, and dynamic AI responses where shapes vary by provider.
- Two `@ts-ignore` directives, both with explanatory comments.

**Tests:**
- Limited automated coverage. Manual QA on production was the primary feedback loop. Adding tests is the most welcome contribution.

**Logging:**
- Backend uses Winston (`logger.info`, `logger.error`) consistently in services and routes.
- Most `console.log` calls live in CLI scripts and one-off migrations, which is appropriate for those contexts.

**What was already cleaned for the open-source release:**
- All Turkish/Azerbaijani comments translated to English (verified via statistical language detection across ~19k comments).
- Stream-of-consciousness comments and embarrassing test fixtures removed.
- Dead code folders, internal status docs, and one-off ops scripts deleted.
- Debug `console.log` calls removed from frontend production paths.
- Magic timeout numbers extracted to named constants in OAuth callbacks.
- React `setInterval` cleanups verified across all components.

These are real artifacts of building a product alone under pressure. They're not hidden, and they would be the first cleanup priorities for anyone forking this seriously.

<br />

---

<br />

## 🎯 Use Cases for Forking

<table>
<tr>
<td>

**🔌 B2B API**
Sell research as a service to other SaaS products. The pipeline is the moat.

</td>
<td>

**🎯 Vertical Focus**
Pick one industry (fintech, healthtech, real estate). Add proprietary data.

</td>
</tr>
<tr>
<td>

**🤝 White-Label**
Resell to accelerators and consulting firms doing portfolio research.

</td>
<td>

**🧬 Engine Extract**
Strip out the multi-agent pipeline. Use it for a different AI product.

</td>
</tr>
<tr>
<td>

**📚 Educational**
Read the code. Learn how multi-agent AI pipelines work in production.

</td>
<td>

**🚀 Restart**
Take it, rebrand it, find the audience I couldn't.

</td>
</tr>
</table>

<br />

---

<br />

## 📁 Project Structure

```
emotix-oss/
├── README.md
├── LICENSE                       MIT
├── docker-compose.yml            Postgres + Redis + SearXNG
├── package.json                  npm workspaces
│
├── backend/                      Express API + AI agents
│   ├── src/
│   │   ├── routes/               60+ API endpoints
│   │   ├── services/             Agent orchestration, tool registry
│   │   ├── entities/             TypeORM models
│   │   ├── middleware/           Auth, rate limiting, validation
│   │   ├── migrations/           DB migrations
│   │   └── framework/aiOrchestra/  Multi-provider AI routing
│   ├── tests/
│   └── .env.example
│
├── frontend/                     User-facing app
│   ├── app/                      Next.js routes
│   ├── components/               UI components
│   ├── lib/                      API clients, utilities
│   └── stores/                   Zustand stores
│
├── superadmin/                   Admin dashboard
│   ├── app/
│   └── components/
│
└── landing-page/                 Marketing site
    ├── app/
    └── components/
```

<br />

---

<br />

## 🌍 Why Open Source

<div align="center">

> **The hardest part of being a founder isn't building.**
> **It's knowing when to stop.**

</div>

<br />

I built Emotix for 6 months. It's an impressive product. It does not have product-market fit.

I'm releasing the code instead of letting it rot. **MIT license** — do whatever you want with it.

If even one person learns something from this codebase, or builds something successful on top of it, that's a win for me.

The lesson I'm taking forward: **building is the easy part. Distribution is everything.**

<br />

---

<br />

## 🤝 Contributing

This project is provided **as-is**. Pull requests welcome but not actively maintained.

If you build something cool with this codebase, [open an issue](https://github.com/agshinrajabov/emotix-oss/issues) and tell me about it. Genuinely curious what people will do with it.

<br />

---

<br />

## 🔒 Security & Maintenance Status

> **This repository is archived and unmaintained.**

This was the production codebase of a real SaaS that was shut down. It's released as a learning resource and starting point, **not a security-audited library**.

Known issues you should review before deploying anything based on this code:

- **CodeQL flagged ~11 errors and ~19 warnings** on the final commit, including reflected XSS in a couple of routes, path-injection risks in upload/deploy services, missing CSRF middleware, and clear-text logging of sensitive values. These are unpatched.
- **All API keys, database credentials, and OAuth secrets** referenced in `.env.example` files were rotated before this repository was published. The production environment those secrets pointed to no longer exists. Treat any string that looks like a key in this repo as a placeholder.
- **Dependencies are pinned to versions current as of May 2026** and will go out of date. Run `npm audit` and update before using in production.

If you fork this and put it in front of real users, **you are responsible for fixing the above**. I will not be patching them.

<br />

---

<br />

## 📜 License

**MIT** — see [LICENSE](./LICENSE)

You can do anything with this code. Use it commercially, modify it, sell it, fork it. No attribution required (but appreciated).

<br />

---

<br />

## 👤 Credits

Built by **[Agshin Rajabov](https://github.com/agshinrajabov)** over 6 months of full-time work.

Thanks to the open-source projects this stands on:

`Next.js` · `Express` · `TypeORM` · `SearXNG` · `Tailwind CSS` · `shadcn/ui` · `Framer Motion` · `Stripe` · `Resend`

And the AI providers: `Google Gemini` · `DeepSeek` · `OpenAI`

<br />

<div align="center">

<sub>If this helps you, star the repo. ⭐</sub>

<br /><br />

<sub>Made in Tallinn, Estonia · 🇪🇪</sub>

</div>
