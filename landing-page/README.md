# Emotix Landing Page

Static marketing site with SEO-optimized blog. Deployed via Cloudflare Pages.

## Stack

- Next.js 14 (App Router with `output: 'export'`)
- React 18 · TypeScript 5.3
- Framer Motion · GSAP
- Tailwind CSS

## Setup

```bash
npm install
npm run dev
```

Runs at **http://localhost:3003**.

## Production build

```bash
npm run build
# Static export written to out/
```

## SEO

- Article, FAQ, and HowTo schema markup baked into pages
- OG images and Twitter cards
- `llms.txt` for AI crawler discoverability
- Sitemap and robots.txt generated at build time

## Deployment

The site is built with `output: 'export'` for Cloudflare Pages. After `npm run build`:

```bash
npx wrangler pages deploy out --project-name=emotix
```

You'll need a Cloudflare account and the Wrangler CLI authenticated.

## Project layout

```
src/
├── app/                Next.js App Router pages
│   ├── (marketing)/    Home, pricing, features
│   ├── blog/           Blog index + post pages
│   └── ...
├── components/         Reusable UI
├── content/            Static content (landing copy, blog posts)
└── styles/             Design tokens + animations
```
