# Club Fund API

Spring Boot REST API for the Utsav club fund application.

## Stack

- Java 21 and Spring Boot 4.0.11
- Spring Security, JJWT, BCrypt strength 12
- Spring Data JPA and PostgreSQL
- Flyway migrations (`ddl-auto: validate`)
- OpenAPI UI at `/swagger-ui.html`

## Local setup

1. Start PostgreSQL 16 with the `club_fund` database.
2. Set the variables from `.env.example`, filling the blank values with unique credentials. The app loads optional `backend/.env` or `.env` files; keep these local files untracked. Generate `JWT_SECRET` with `openssl rand -base64 48`; it must contain at least 32 bytes. The application no longer supplies a default database password, JWT secret, or bootstrap account.
3. Run `mvn spring-boot:run`.

If the users table is empty, startup creates one active Super Admin from `APP_BOOTSTRAP_PHONE`, `APP_BOOTSTRAP_NAME`, and `APP_BOOTSTRAP_PASSWORD`. The password is required to change at first sign-in and is not logged. Bootstrap stops once any user exists.

## API base

All routes are under `/api/v1`. The initial slice includes `/auth`, `/membership/requests`, `/festivals`, `/donors`, festival commitments and donations, donation review, and `/admin/summary`.

Amounts are accepted only as decimal strings with up to two fractional digits. Mutating requests require the `X-XSRF-TOKEN` header and an `Idempotency-Key`. JWTs are kept in `HttpOnly`, `SameSite=Lax`, `Secure` cookies by default. Set `COOKIE_SECURE=false` only for local HTTP development on a non-loopback hostname or IP. The `production` Spring profile rejects startup if secure cookies are disabled; use HTTPS for production deployments.

## Optional Google sign-in

Set `GOOGLE_OAUTH_ENABLED=true`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET` to enable Google OAuth. Set `FRONTEND_URL` to the public frontend origin and `GOOGLE_OAUTH_REDIRECT_URI` to the exact callback registered in Google Cloud Console (for local development: `http://localhost:3000/api/v1/login/oauth2/code/google`). The frontend proxies this callback to the API. Keep the client secret in an untracked environment file or secret manager.

Google sign-in is available to existing users who link Google from their signed-in profile. New users can submit a Google-verified membership request; the account stays pending until the Committee approves it. Email matching never links accounts or bypasses membership approval. Phone/password registration and sign-in remain available.

This API does not yet implement the full v8 financial lifecycle. Treat it as a development foundation, not a release-ready collection system. Swagger/OpenAPI remains available for direct local development; the production Compose overlay disables it.

The Compose deployment uses `DB_PASSWORD` only for database initialization and one-shot Flyway migrations; the running API uses the separate, restricted `APP_DB_PASSWORD` role.
