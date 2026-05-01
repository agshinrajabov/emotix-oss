# Emotix Frontend

User-facing Next.js 14 app with real-time chat, research card rendering, and dashboard.

## Stack

- **Framework:** Next.js 14 (App Router)
- **UI:** React 18, TypeScript 5.3
- **Styling:** Tailwind CSS, shadcn/ui, Radix UI
- **State:** Zustand, TanStack Query
- **Realtime:** Socket.IO Client
- **Animation:** Framer Motion
- **Markdown:** react-markdown + remark-gfm

## Setup

```bash
npm install
cp .env.example .env.local
# Fill in NEXT_PUBLIC_API_URL pointing at the backend
npm run dev
```

The app runs at **http://localhost:3000**.

## Environment

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_API_URL` | Backend API base URL (e.g. `http://localhost:3001`) |
| `NEXT_PUBLIC_WS_URL` | WebSocket URL (e.g. `ws://localhost:3001`) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe publishable key (optional) |

## Project layout

```
src/
├── app/                Next.js App Router pages
│   ├── (dashboard)/    Authenticated dashboard
│   ├── (auth)/         Login, register, verify
│   ├── share/          Public shared card view
│   └── ...
├── components/         Reusable UI components
│   ├── chat/           Chat interface + 15+ card types
│   ├── billing/        Pricing, checkout, subscription
│   └── projects/       Project management UI
├── lib/                API clients, utilities
├── stores/             Zustand state stores
└── hooks/              Custom React hooks
```

## Card types

The chat renders 15+ research card types defined in `components/chat/cards/`:
`MarketDataCard`, `CompetitorCard`, `PersonaCard`, `SwotCard`, `StrategyCard`, `WireframeCard`, `MonetizationCard`, `ChartCard`, `ComparisonMatrixCard`, `ValidationReportCard`, `IntentCard`, `GenericResultCard`, and more.

## Available scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Production build |
| `npm start` | Run production build |
| `npm run lint` | ESLint check |
