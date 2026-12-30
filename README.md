# DUKAAMO

**Your Market. Your Choice.**

Somali multi-vendor wholesale, retail, and restaurant marketplace. Customers and sellers share one web app (`apps/marketplace-web`) and one Android/iOS app (`apps/mobile`). Super Admin uses an independent web-only portal (`apps/admin-web`).

---

## Status

**Phases 0–15 complete (code, tests, and builds; live Supabase deploy/seed applied for Phases 0–8)** — architecture, Emerald design system, NestJS/Prisma/Redis/BullMQ foundation, authentication/MFA/sessions, RBAC/CASL engine, User Profiles, Somalia Delivery Addresses & `SO`/`EN` Localization, Seller Registration & Verification, Shop & Restaurant Business Management, Cloudinary Media, Catalog (Categories/Brands/Products + Moderation), Wholesale & Retail Pricing Engine + RFQ, Search & Discovery, Server-Authoritative Wishlist & Cart, Checkout & Order Management (lifecycle + seller fulfillment), and Payment Gateway Integrations (WaafiPay rail + escrow + admin-only reconciliation/refunds).

Track progress in [`PHASE_PROGRESS.md`](./PHASE_PROGRESS.md).

## Local development

```bash
pnpm install
pnpm --filter @dukaamo/api prisma:generate
pnpm --filter @dukaamo/api prisma:migrate:deploy   # Requires Supabase or Postgres URI in .env
pnpm --filter @dukaamo/api prisma:seed
pnpm dev:api            # http://localhost:4000/api/v1/health (Swagger: /docs)
pnpm dev:web            # marketplace (customer + seller) http://localhost:3000
pnpm dev:admin          # Super Admin http://localhost:3002
pnpm dev:mobile         # Expo SDK 58 (customer + seller)
pnpm test
```

Copy `.env.example` to `.env`. For Supabase PostgreSQL, set pooled `DATABASE_URL` (port `6543`, `?pgbouncer=true&sslmode=require`) and direct `DIRECT_URL` (port `5432`, `?sslmode=require`). Do not commit secrets.

---

## Documentation

| Document | Description |
|---|---|
| [Product Requirements](./docs/PRODUCT_REQUIREMENTS.md) | Scope, business model, platforms |
| [Architecture](./docs/ARCHITECTURE.md) | Monorepo, stack, modules, deploy shape |
| [Database Schema](./docs/DATABASE_SCHEMA.md) | Prisma migrations (`0001`–`0013`) and tables |
| [API Documentation](./docs/API_DOCUMENTATION.md) | `/api/v1` endpoints, Swagger, error & pagination standards |
| [RBAC & Permissions](./docs/RBAC_PERMISSIONS.md) | System roles, CASL abilities, scope & least-privilege rules |
| [Security Implementation](./docs/SECURITY.md) | Argon2id, MFA, CSRF, refresh token rotation, guards |
| [Design System](./docs/DESIGN_SYSTEM.md) | Emerald Premium tokens, `@dukaamo/ui`, mobile primitives |
| [Environment Variables](./docs/ENVIRONMENT_VARIABLES.md) | API, Supabase, Redis, Auth, WaafiPay & Client env config |
| [Payment Integrations](./docs/PAYMENT_INTEGRATIONS.md) | WaafiPay rail, escrow semantics, webhooks & admin reconciliation |
| [Testing](./docs/TESTING.md) | Monorepo and API test coverage & commands |
| [Domain Model](./docs/DOMAIN_MODEL.md) | Bounded contexts and invariants |
| [User Journeys](./docs/USER_JOURNEYS.md) | Customer, seller, admin flows |
| [Security Architecture](./docs/SECURITY_ARCHITECTURE.md) | Trust boundaries and controls |
| [Development Roadmap](./docs/DEVELOPMENT_ROADMAP.md) | 32-phase plan |
| [Known Limitations](./docs/KNOWN_LIMITATIONS.md) | Current constraints |

UI/UX source of truth: [`assets/ui-references/`](./assets/ui-references/).

---

## Stack

- **API:** NestJS 11, TypeScript, PostgreSQL (Supabase-ready), Prisma 6, Redis (`ioredis`), BullMQ, CASL (`@casl/ability`), Argon2id, Swagger/OpenAPI
- **Marketplace web:** Next.js 15 — customers and sellers (`apps/marketplace-web`)
- **Super Admin web:** Next.js 15 — independent, web only (`apps/admin-web`)
- **Mobile:** React Native + Expo SDK 58 + Expo Router + NativeWind + `expo-secure-store` (`apps/mobile`)
- **Media:** Cloudinary (Phase 9)
- **Design:** Emerald Premium tokens + Inter; Somali + English

---

## Phase execution rule

Execute only the phase explicitly authorized by the project owner. Do not skip or auto-advance phases.

---

**DUKAAMO — Your Market. Your Choice.**
