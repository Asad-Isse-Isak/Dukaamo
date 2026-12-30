# DUKAAMO — Environment Variables

Copy `.env.example` to `.env` for local development. **Never commit secrets.**

## Core API (`apps/api`)

| Variable | Required | Default / Example | Notes |
|---|---|---|---|
| `NODE_ENV` | Yes | `development` | `development`, `test`, or `production` |
| `LOG_LEVEL` | No | `info` | `error`, `warn`, `info`, `debug` |
| `API_PORT` | No | `4000` | HTTP listen port |
| `API_HOST` | No | `0.0.0.0` | Listen interface |
| `CORS_ORIGINS` | Yes | `http://localhost:3000,http://localhost:3002` | Comma-separated allowed browser origins |
| `RATE_LIMIT_TTL_MS` | No | `60000` | Throttler window in ms |
| `RATE_LIMIT_MAX` | No | `120` | Requests per window per IP |

## PostgreSQL / Supabase (`apps/api`)

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | Yes | Pooled PostgreSQL URI (`postgresql://...`). For Supabase PgBouncer port `6543`, include `?pgbouncer=true&sslmode=require`. |
| `DIRECT_URL` | Recommended | Direct session PostgreSQL URI (`postgresql://...`) on port `5432` with `?sslmode=require` used by Prisma migrations. |

## Redis & BullMQ (`apps/api`)

| Variable | Required | Notes |
|---|---|---|
| `REDIS_URL` | Yes | `redis://localhost:6379` locally or `rediss://...` TLS URI for managed Redis |

## Client Applications

| Variable | App | Example |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `marketplace-web`, `admin-web` | `http://localhost:4000/api/v1` |
| `EXPO_PUBLIC_API_URL` | `mobile` | `http://localhost:4000/api/v1` |

## Authentication, MFA & Bootstrap (`apps/api`)

| Variable | Required | Default / Notes |
|---|---|---|
| `JWT_ACCESS_SECRET` | Yes (prod >= 32 chars) | Non-default secret required when `NODE_ENV=production` |
| `JWT_REFRESH_SECRET` | Yes (prod >= 32 chars) | Non-default secret required when `NODE_ENV=production` |
| `JWT_ACCESS_TTL_SECONDS` | No | `900` (15 minutes) |
| `JWT_REFRESH_TTL_SECONDS` | No | `2592000` (30 days) |
| `MFA_ENCRYPTION_KEY` | Yes (prod >= 32 chars) | AES-256-GCM key for encrypting TOTP secrets |
| `AUTH_DEBUG_OTP` | No | `false` (forbidden as `true` in production; emits OTP preview in local tests/dev only) |
| `ADMIN_BOOTSTRAP_EMAIL` | Optional (seed) | Optional email for initial Super Admin creation via `prisma:seed` |
| `ADMIN_BOOTSTRAP_PASSWORD` | Optional (seed) | Optional >= 12-char password for initial Super Admin creation via `prisma:seed` |

## Payments — WaafiPay & Escrow (`apps/api`)

Wired to the WaafiPay rail in Phase 15 (see [`PAYMENT_INTEGRATIONS.md`](./PAYMENT_INTEGRATIONS.md)). When the credentials below are absent, the adapter reports `PROVIDER_NOT_CONFIGURED` and never fabricates a successful charge.

| Variable | Required | Default | Notes |
|---|---|---|---|
| `PAYMENT_ESCROW_ENABLED` | No | `true` | Escrow hold (`HELD`) engaged on settlement unless set to `'false'` |
| `WAAFIPAY_ENV` | No | `sandbox` | `sandbox` or `production` |
| `WAAFIPAY_BASE_URL` | No | `https://api.waafipay.net` | WaafiPay API endpoint |
| `WAAFIPAY_MERCHANT_UID` | Yes (live charges) | `''` | WaafiPay merchant UID |
| `WAAFIPAY_API_USER_ID` | Yes (live charges) | `''` | WaafiPay API user id |
| `WAAFIPAY_API_KEY` | Yes (live charges) | `''` | WaafiPay API key |
| `WAAFIPAY_WEBHOOK_SECRET` | Yes (webhook verification) | `''` | HMAC-SHA256 secret used to verify inbound provider webhook signatures |
