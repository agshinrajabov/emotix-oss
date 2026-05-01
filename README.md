# Emotix

> An open-source AI market research platform. Ask any question about your market, get evidence-backed answers with real source URLs.

Think Perplexity, but purpose-built for startup founders, product teams, and consultants who need market sizing, competitor analysis, user personas, and pricing strategy backed by real internet evidence — not AI hallucinations.

**Status:** Open-sourced after 6 months of full-time development. Did not find product-market fit. Hopefully useful to someone else — fork it, ship it, learn from it.

---

## What's inside

This monorepo contains four apps:

| App | Stack | Purpose |
|-----|-------|---------|
| `backend/` | TypeScript, Express, Socket.IO, TypeORM, PostgreSQL, Redis | API server + multi-agent AI pipeline + 55 research tools |
| `frontend/` | Next.js 14, React 18, Zustand, Tailwind, Framer Motion | User-facing app with real-time chat and research cards |
| `superadmin/` | Next.js 14, React 18, Tailwind | Admin dashboard for users, content, AI config |
| `landing-page/` | Next.js 14 (static export) | Marketing site + blog (deployed on Cloudflare Pages) |

### Highlights

- **55 AI research tools** — competitor analysis, market sizing, user personas, SWOT, GTM strategy, pricing, wireframes, and more
- **Multi-agent pipeline** — agents collaborate to research, analyze, and synthesize
- **Real web search via SearXNG** — Google, Brave, DuckDuckGo, Bing, Qwant aggregated, self-hosted
- **Smart intent classification** — routes user questions to the right research tools automatically
- **Card validation pipeline** — normalizer, schema validation, quality scoring, deduplication
- **Real-time chat** — WebSocket streaming with live agent progress
- **Stripe subscriptions** — Starter / Pro tiers with credit system
- **Email automation** — 5-email onboarding drip via Resend
- **Auth** — JWT, Google OAuth, magic links

---

## Quick start

### 1. Prerequisites

- **Node.js 20+** and **npm**
- **Docker** (for PostgreSQL, Redis, SearXNG)
- API keys for Google Gemini, DeepSeek, OpenAI, Resend (free tiers work)

### 2. Clone and install

```bash
git clone https://github.com/yourusername/emotix.git
cd emotix

# Install dependencies in each app
cd backend && npm install && cd ..
cd frontend && npm install && cd ..
cd superadmin && npm install && cd ..
cd landing-page && npm install && cd ..
```

### 3. Start infrastructure

```bash
docker compose up -d
```

This starts PostgreSQL (port 5432), Redis (port 6379), and SearXNG (port 8888).

### 4. Configure environment

```bash
cp backend/.env.example backend/.env
# Edit backend/.env and fill in your API keys
```

Minimum required keys:
- `JWT_SECRET` — generate with `openssl rand -base64 32`
- `GOOGLE_AI_API_KEY` — [Google AI Studio](https://aistudio.google.com/apikey)
- `DEEPSEEK_API_KEY` — [DeepSeek Platform](https://platform.deepseek.com/api_keys)
- `OPENAI_API_KEY` — [OpenAI](https://platform.openai.com/api-keys)
- `RESEND_API_KEY` — [Resend](https://resend.com/api-keys)

### 5. Run database migrations

```bash
cd backend
npm run migration:run
```

### 6. Start the apps

In separate terminals:

```bash
# Backend (port 3001)
cd backend && npm run dev

# Frontend (port 3000)
cd frontend && npm run dev

# Superadmin (port 3002)
cd superadmin && npm run dev

# Landing page (port 3003) — optional
cd landing-page && npm run dev
```

Open http://localhost:3000 — sign up and start chatting with the AI agents.

---

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Frontend   │     │ Superadmin  │     │   Landing   │
│  Next.js 14 │     │  Next.js 14 │     │   Next.js   │
│   :3000     │     │   :3002     │     │   :3003     │
└──────┬──────┘     └──────┬──────┘     └─────────────┘
       │                   │
       │  HTTP + WebSocket │
       └─────────┬─────────┘
                 │
        ┌────────▼────────┐
        │     Backend     │
        │  Express.js     │
        │   :3001         │
        └─┬───┬───┬───┬───┘
          │   │   │   │
    ┌─────▼┐ ┌▼─┐ ┌▼─┐ ┌▼──────┐
    │ PG   │ │R │ │SX│ │AI APIs│
    │ :5432│ │6 │ │88│ │Gemini │
    │      │ │3 │ │88│ │DeepSk │
    │      │ │7 │ │  │ │OpenAI │
    │      │ │9 │ │  │ │       │
    └──────┘ └──┘ └──┘ └───────┘
```

### Multi-agent pipeline (high level)

1. **Intent classifier** receives user message → categorizes (market_validation, competitor_analysis, etc.)
2. **Tool selector** chooses 1-3 research tools from the 55 available
3. **Agents execute in parallel** — each calls SearXNG for real web data + AI for synthesis
4. **Card normalizer** validates output against Zod schemas, scores quality, deduplicates
5. **WebSocket streams** results to frontend as cards render

See `backend/src/services/` for the agent orchestration logic.

---

## Tech stack

**Backend**
- TypeScript 5, Node.js 20+, Express.js, Socket.IO
- TypeORM (PostgreSQL 15+), Bull (Redis), Zod
- Passport.js (JWT, Google OAuth)
- AI SDKs: `@google/generative-ai`, OpenAI, DeepSeek
- Stripe SDK, Resend SDK
- Sentry, Winston

**Frontend & Superadmin**
- Next.js 14 (App Router), React 18, TypeScript
- Tailwind CSS, shadcn/ui, Radix UI, Framer Motion
- Zustand (state), TanStack Query (data fetching)
- Socket.IO client, react-markdown

**Infrastructure**
- PostgreSQL 15, Redis 7, SearXNG (Docker)
- Sentry (error tracking), Winston (logging)
- PM2 (process management), Nginx (reverse proxy)
- Cloudflare Pages (static landing page)

---

## What works, what doesn't

### ✅ What's solid
- Production-tested, deployed for 6 months on a Hetzner VPS
- 425 real users signed up over the lifetime
- Stripe billing fully integrated and tested
- 55 research tools tested in production
- WebSocket streaming, card rendering, all polished
- Comprehensive admin panel

### ⚠️ Known issues / things to fix
- Gemini occasionally returns `MALFORMED_FUNCTION_CALL` — there's a retry mechanism but it's not perfect
- Rate limiting on free tier is loose
- No automated tests for most agent logic (manual QA only)
- Some legacy specs/tasks referenced in `specs/` directory are outdated

### 💔 What didn't work
- Honest answer: **distribution.** The product itself works. But the AI research space is brutally competitive (Perplexity, ChatGPT with web search, Gemini Pro). 425 signups, $0 MRR, ~0% email engagement after 6 months.
- If you're forking this, **start with distribution, not features.**

---

## Use cases for forking

- **Reposition for B2B** — sell as research API to other SaaS products
- **Vertical focus** — pick one industry (real estate, healthcare, finance) and add proprietary data
- **White-label for accelerators / consultants**
- **Strip out the multi-agent engine** and use it for a different AI product
- **Educational** — read the code to learn how multi-agent AI pipelines work in production

---

## Project structure

```
emotix/
├── README.md                    # this file
├── LICENSE                      # MIT
├── docker-compose.yml           # PostgreSQL + Redis + SearXNG
├── .gitignore
│
├── backend/                     # Express API + AI agents
│   ├── src/
│   │   ├── routes/              # 60+ API endpoints
│   │   ├── services/            # Agent orchestration, tool registry
│   │   ├── entities/            # TypeORM models
│   │   ├── middleware/          # Auth, rate limiting, validation
│   │   ├── migrations/          # Database migrations
│   │   └── framework/aiOrchestra/  # Multi-provider AI routing
│   ├── tests/
│   └── .env.example
│
├── frontend/                    # User-facing Next.js app
│   ├── app/
│   ├── components/
│   ├── lib/
│   └── stores/                  # Zustand stores
│
├── superadmin/                  # Admin dashboard
│   ├── app/
│   └── components/
│
└── landing-page/                # Marketing site + blog
    ├── app/
    └── components/
```

---

## Contributing

This project is provided as-is. Pull requests welcome but not actively maintained. Fork freely.

If you build something cool with this codebase, I'd love to hear about it — open an issue.

---

## License

MIT — see [LICENSE](./LICENSE).

You can do anything with this code: use it commercially, modify it, redistribute it. No attribution required (but appreciated).

---

## Credits

Built by [Agshin Rajabov](https://github.com/agshinrajabov) over 6 months of full-time work.

Thanks to the open-source projects this stands on: Next.js, Express, TypeORM, SearXNG, and the AI providers (Google Gemini, DeepSeek, OpenAI).

---

## Why is this open-source?

Honest version: I built it, couldn't find product-market fit, decided to release it instead of letting the code rot on a shelf. If even one person learns something from it or builds something successful on top of it, that's a win.

The lesson I'm taking forward: **building is the easy part. Distribution is everything.**
