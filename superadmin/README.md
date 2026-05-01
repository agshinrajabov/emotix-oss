# Emotix Superadmin

Internal admin dashboard for managing the Emotix platform.

## Stack

- Next.js 14 (App Router) · React 18 · TypeScript 5.3
- Tailwind CSS · shadcn/ui · Radix UI
- Recharts (analytics)
- TanStack Query (data fetching)

## Setup

```bash
npm install
cp .env.example .env.local
# Fill in NEXT_PUBLIC_API_URL pointing at the backend
npm run dev
```

The dashboard runs at **http://localhost:3002**.

## First-time login

The superadmin dashboard requires a user with `isSuperAdmin = true` in the database. Create one by running the backend script:

```bash
cd ../backend
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=changeme123 \
  npx ts-node src/scripts/createSuperAdmin.ts
```

Then log in at `http://localhost:3002` with those credentials.

## Features

- **Dashboard** — system health, RPM, error rate, user activity
- **Users** — search, filter, edit plans/quotas, ban/unban
- **Sessions** — view all chat sessions and messages
- **Analytics** — cost breakdown by service, time-range filters
- **AI Config** — model routing, credit pricing, feature toggles
- **Blog CMS** — create/edit posts with SEO analysis
- **Promo Codes** — discount management with Stripe sync
- **Announcements** — broadcast messages to all users

See `SUPERADMIN_SETUP.md` for detailed feature documentation.
