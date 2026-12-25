# Utsav Club Fund

Two separate projects for the Club Festival Fund Management System in `Club-Fund-v8.md`:

- [`frontend/`](./frontend/README.md) — Next.js App Router + TypeScript phone-first interface.
- [`backend/`](./backend/README.md) — Java 21 + Spring Boot REST API, PostgreSQL, Flyway and database-backed permissions.

The supplied HTML designs informed the warm cream and burgundy palette, rounded cards, desktop side navigation and phone bottom navigation.

## Current implementation

This repository contains an initial implementation and collection vertical slice. It includes first-run Super Admin bootstrap, phone/password authentication, HttpOnly JWT cookies, CSRF protection, permission checks loaded from PostgreSQL on each request, membership registration/review, festivals, donors, commitments, donation collection, donation approval, dashboard totals, and append-only audit records.

The v8 specification is broader than this first slice. Handover allocation and reconciliation, expense/vendor workflows, refunds/reversals, complete fund/account tracking, full Admin user/role management, exports, backup recovery, and the remaining release acceptance criteria still need implementation before live collection. The current dashboard shows approved donation totals; it does not claim to show the full fund balance.

## Run with Docker Compose

1. Copy `.env.example` to `.env`, set the blank values, and use unique secrets. Generate `JWT_SECRET` and `APP_DB_PASSWORD` with `openssl rand -base64 48`; `JWT_SECRET` must be at least 32 bytes. `DB_PASSWORD` is reserved for database setup and migrations; the running API uses the separate non-superuser `APP_DB_PASSWORD`. `APP_BOOTSTRAP_PASSWORD` is a one-time credential for the first Super Admin; change it at first sign-in.
2. Start the stack with `docker compose up --build`.
3. Open `http://localhost:8088` and sign in with the bootstrap phone and password.

For production, point the domain at this host, set `APP_DOMAIN`, `ACME_EMAIL`, `HTTP_PORT=80`, and `HTTPS_PORT=443` in `.env`, then start with `docker compose -f compose.yaml -f compose.production.yaml up --build -d`. The production overlay enables Caddy-managed HTTPS, secure auth cookies, security headers, and disables API docs. It also activates a production profile that prevents startup if secure cookies are disabled. Keep `.env` out of source control and use unique production secrets. Set `COOKIE_SECURE=false` only for local HTTP development on a non-loopback hostname or IP; never use that setting for a remotely accessible deployment.

Compose initializes the restricted API database role idempotently and runs Flyway in a one-shot migration container using the owner account. This setup does not delete database volumes or application data.

## Local development

- API: run PostgreSQL, set the variables in [`backend/.env.example`](./backend/.env.example), then run `mvn spring-boot:run` from `backend/`. The Compose deployment uses a separate restricted role for the running API.
- Web: set `API_ORIGIN=http://localhost:8080` from [`frontend/.env.example`](./frontend/.env.example), install the frontend dependencies, then run `npm run dev` from `frontend/`.
- The Next.js rewrite proxies `/api/**` to Spring Boot so browser requests remain same-origin during local development.

