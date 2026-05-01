# Security Policy

## Reporting a vulnerability

If you find a security vulnerability in this codebase, please **do not open a public issue**.

Instead, email: **security@emotix.co**

I'll acknowledge receipt within 72 hours and work on a fix as time allows. Please note that this repository is provided **as-is** and is not actively maintained — but I will respond to credible security reports.

## Scope

This project is open-sourced for educational and reuse purposes. No production deployment is currently maintained. If you are running this code in production, **you are responsible** for:

- Rotating all default secrets immediately
- Configuring proper authentication for your `.env` values
- Keeping dependencies up to date (Dependabot is configured)
- Setting up rate limiting and abuse prevention appropriate to your traffic
- Following [OWASP Top 10](https://owasp.org/www-project-top-ten/) best practices

## Known security considerations

### Secrets management

- Never commit `.env` files. Only `.env.example` should be in version control.
- Pre-commit hook (`.pre-commit-config.yaml`) and CI workflow (`.github/workflows/secret-scan.yml`) protect against leaks.
- Gitleaks runs on every push and pull request.

### Dependencies

- Dependabot opens weekly PRs for outdated dependencies.
- Run `npm audit` before deploying to production.

### OAuth tokens

- Encrypted at rest in PostgreSQL using `ENCRYPTION_KEY` (AES-256).
- If `ENCRYPTION_KEY` is rotated, all stored tokens become unreadable.

### Database

- Production deployments should use a strong `DB_PASSWORD` and limit network access.
- Run migrations as a separate user with elevated privileges; runtime user should have only `INSERT`/`UPDATE`/`SELECT`/`DELETE`.

### Rate limiting

- API rate limiting is configured globally (1000 req/hour/IP) and per-endpoint.
- Stripe and Resend webhook endpoints are exempt — make sure you verify webhook signatures (`STRIPE_WEBHOOK_SECRET`).

## Disclosure timeline

- T+0: vulnerability reported
- T+72h: acknowledgement
- T+30d: fix released (or public disclosure if unable to fix)

I appreciate responsible disclosure.
