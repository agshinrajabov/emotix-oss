# Emotix Backend

Express.js + TypeScript API server with multi-agent AI orchestration, 55 research tools, and real web search via SearXNG.

## Stack

- **Runtime:** Node.js 20+, TypeScript 5.3
- **HTTP:** Express.js 4
- **Realtime:** Socket.IO
- **DB:** PostgreSQL 15+ via TypeORM
- **Cache/Queue:** Redis 7 + Bull
- **Validation:** Zod
- **Auth:** Passport.js (JWT, Google OAuth)
- **AI:** Google Gemini · DeepSeek · OpenAI (multi-provider with failover)
- **Search:** SearXNG (self-hosted, see `docker-compose.yml`)
- **Payments:** Stripe (subscriptions + webhooks)
- **Email:** Resend (transactional + drip)
- **Observability:** Sentry · Winston

## Setup

```bash
# Install dependencies
npm install

# Copy and fill environment file
cp .env.example .env

# Run database migrations
npm run migration:run

# Start in development (auto-reload)
npm run dev

# Or start production build
npm run build && npm start
```

## Project layout

```
src/
├── routes/          60+ API endpoints (HTTP + WebSocket)
├── services/        Business logic, agent orchestration
├── models/          TypeORM entities
├── middleware/      Auth, rate limiting, validation
├── migrations/      DB schema migrations
├── schemas/         Zod request/response schemas
├── tools/           55 AI research tools
├── framework/       Multi-provider AI orchestra, error recovery
├── plugins/         Integration plugins (Google Analytics, Jira, Meta)
├── queue/           Bull queue workers
└── websocket/       Real-time chat handlers
```

## Available scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start with `ts-node-dev` (auto-reload) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled production build |
| `npm test` | Run Jest test suite |
| `npm run migration:run` | Apply pending migrations |
| `npm run migration:generate -- src/migrations/<Name>` | Generate a new migration |
| `npm run migration:revert` | Roll back the last migration |

## Key endpoints

- `GET /health` — health check (db + redis)
- `POST /api/auth/login` · `POST /api/auth/register`
- `GET /api/sessions/public/:shareToken` — public shared cards
- `POST /api/sessions/:id/messages` — send chat message (WebSocket streaming)
- `POST /api/billing/webhook` — Stripe webhook (raw body)
- `POST /api/webhooks/resend` — Resend email events

See `src/routes/` for the full list.

## AI provider routing

The backend routes AI calls through `framework/aiOrchestra/`:

1. **Gemini** (primary) — most tasks
2. **DeepSeek** (fallback) — when Gemini rate-limits
3. **OpenAI** (last resort) — only for tools requiring function-calling reliability

Models, costs, and routing rules are defined in `src/framework/aiOrchestra/ModelRegistry.ts`.

## Testing

Tests live in `tests/`. Currently limited coverage — running `npm test` runs what exists. Adding tests is the most welcome contribution.
