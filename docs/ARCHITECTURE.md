# DUKAAMO — System Architecture

**Phase:** 0 — Product Discovery and Architecture  
**Status:** Baseline architecture (modular monolith)  
**Last updated:** 2026-03-16

---

## 1. Architectural principles

1. **Modular monolith first** — clear NestJS domain modules; no premature microservices.
2. **Backend authoritative** — prices, stock, commissions, balances, permissions computed/enforced server-side.
3. **Client boundaries** — customers and sellers share one web app and one mobile app. Super Admin is an independent web app only (no admin mobile).
4. **Shared contracts** — TypeScript types and API client packages prevent drift.
5. **Security by design** — CASL + RBAC on every protected mutation/query; audit sensitive actions.
6. **Financial integrity** — double-entry ledger, idempotent payments/withdrawals, compensating entries only.
7. **Design fidelity** — Emerald Premium system shared via design tokens across web and mobile.

---

## 2. Repository structure (target)

```text
dukaamov3/
├── apps/
│   ├── api/                 # NestJS + Prisma + Redis/BullMQ
│   ├── marketplace-web/     # Next.js — customers AND sellers (one web app)
│   ├── admin-web/           # Next.js Super Admin (independent, web only)
│   └── mobile/              # Expo — customers AND sellers (one mobile app)
├── packages/
│   ├── shared/              # shared utilities, constants
│   ├── design-tokens/       # colors, typography, spacing
│   ├── api-client/          # typed REST client
│   └── types/               # shared domain/DTO types
├── docs/                    # architecture & phase docs
├── assets/ui-references/    # approved UI/UX images
├── docker/                  # local infra compose overlays
├── PHASE_PROGRESS.md
└── README.md
```

Package manager: **pnpm workspaces** (recommended) with Turborepo or equivalent task orchestration in Phase 1.

---

## 3. Technology stack (fixed baseline)

| Layer | Choice |
|---|---|
| API runtime | Node.js LTS + TypeScript + NestJS |
| Database | PostgreSQL + Prisma ORM |
| Cache / queues | Redis + BullMQ |
| Realtime | WebSockets / Socket.IO |
| AuthZ | RBAC + CASL |
| API style | Versioned REST + OpenAPI/Swagger |
| Marketplace web (customer + seller) and Admin web | Next.js + React + TS + Tailwind + shadcn/ui |
| Data fetching (web) | TanStack Query |
| Forms | React Hook Form + Zod |
| Charts (admin/seller) | Recharts (or equivalent) |
| Mobile (customer + seller only) | React Native + Expo + Expo Router + NativeWind + Reanimated |
| Media | Cloudinary (signed uploads; private docs) |
| Local infra | Docker Compose (Postgres, Redis, API, optional mailhog) |

Stack changes require documented justification and owner approval.

---

## 4. Application boundaries

```text
┌──────────────────────────┐   ┌──────────────────────────┐   ┌────────────────┐
│ marketplace-web          │   │ mobile (Expo)            │   │ admin-web      │
│ customer + seller routes │   │ customer + seller routes │   │ Super Admin    │
│ port 3000                │   │ Android + iOS            │   │ web only :3002 │
└────────────┬─────────────┘   └────────────┬─────────────┘   └───────┬────────┘
             │                              │                         │
             └──────────────────────────────┼─────────────────────────┘
                                            │ HTTPS / WSS
                                    ┌───────▼────────┐
                                    │   apps/api     │
                                    │ Nest modular   │
                                    │ monolith       │
                                    └───────┬────────┘
                       ┌────────────────────┼────────────────────┐
                       │                    │                    │
                ┌──────▼──────┐      ┌──────▼──────┐      ┌──────▼──────┐
                │ PostgreSQL  │      │ Redis       │      │ Cloudinary  │
                └─────────────┘      │ + BullMQ    │      │ + providers │
                                     └─────────────┘      └─────────────┘
```

### Owner decision (2026-12-16)

Customers and sellers use **one** web application and **one** mobile application. Super Admin uses an **independent web application only**. There is no Super Admin mobile app and no separate Seller web or Seller mobile app.

Seller Center remains a distinct product experience (own navigation, protected routes, and workflows) inside the shared marketplace clients, not a separately deployed frontend.

### Boundary rules

- Admin UI talks only to admin-scoped API routes/permissions; no shared “god mode” cookies with marketplace sessions.
- Seller routes cannot call admin-only financial configuration endpoints.
- Marketplace web (`/seller`) and marketplace mobile (`/seller`) reuse the same seller APIs.
- Secrets never ship in client bundles.

---

## 5. Backend module map (domain boundaries)

| Module | Responsibility |
|---|---|
| `identity` | Users, auth, sessions, MFA, verification |
| `rbac` | Roles, permissions, CASL abilities |
| `business` | Seller applications, shops, restaurants, staff |
| `catalog` | Categories, brands, products, variants, inventory |
| `wholesale` | MOQ, tiers, RFQ, quotations |
| `commerce` | Cart, wishlist, checkout, orders, shipments |
| `payments` | Provider adapters, webhooks, reconciliation |
| `ledger` | Accounts, journal entries, escrow states, settlement |
| `commissions` | Rules, calculation, historical auditability |
| `wallet` | Seller balances, withdrawals, payouts |
| `delivery` | Zones, fees, tracking, confirmation |
| `messaging` | Conversations, Socket.IO, attachments |
| `reviews` | Ratings, moderation |
| `notifications` | Templates, channels, preferences, queues |
| `support` | Tickets, disputes, evidence |
| `ads` | Campaigns, placements, metrics |
| `promotions` | Coupons, deals |
| `media` | Cloudinary signed upload + ownership |
| `search` | Discovery queries, suggestions |
| `analytics` | Aggregations and reports |
| `audit` | Immutable operational audit log |
| `platform` | Settings, feature flags, health |

Modules communicate through Nest providers/services and transactional DB boundaries—not ad-hoc cross-DB shortcuts.

---

## 6. API architecture

- Base path: `/api/v1/...`
- Auth: Bearer access tokens + refresh rotation; httpOnly secure cookies where appropriate for web.
- Cross-cutting: validation pipes (Zod/class-validator), global exception filter, correlation ID middleware, rate limiting, structured logging.
- Pagination: cursor or page/limit with stable sort defaults.
- Errors: consistent problem shape (`code`, `message`, `details`, `correlationId`).
- Docs: Swagger/OpenAPI generated from Nest decorators; shared types published to `packages/types`.
- Realtime namespace: Socket.IO rooms scoped by conversation/order participant membership.

---

## 7. Data architecture overview

- **System of record:** PostgreSQL.
- **ORM:** Prisma migrations as source of schema truth.
- **Cache:** Redis for sessions/rate limits/hot public catalogs (never cross-user private cache keys).
- **Jobs:** BullMQ for emails/SMS/push, webhook retries, media cleanup, settlement eligibility sweeps, analytics rollups.
- **Media metadata:** Cloudinary public IDs + access mode stored in Postgres; binaries not stored in DB.

Detailed entities: see `DOMAIN_MODEL.md`.

---

## 8. Financial architecture overview

```text
Customer pays provider
        │
        ▼
Payment confirmed (webhook + signature + idempotency)
        │
        ▼
Ledger: clearing ↔ escrow liability (payment protection hold)
        │
Seller fulfills → delivery confirmed → dispute window
        │
        ▼
Eligible settlement
        │
        ├── Platform commission → commission revenue accounts
        └── Net → seller payable / wallet available
                │
                ▼
        Withdrawal reserve → payout → settled
```

Rules:

- All amounts recalculated server-side at checkout and settlement.
- Historical ledger rows immutable; corrections via compensating entries.
- Disputed funds remain on hold while valid dispute is active.
- Provider-specific settlement delays documented in `PAYMENT_INTEGRATIONS.md` (future phase).

---

## 9. Security architecture overview

- Authentication per app audience; admin MFA mandatory.
- Authorization via RBAC + CASL with ownership checks (seller isolation, customer isolation).
- Private media for KYC/docs; signed uploads with ownership validation.
- Webhook signature verification + replay protection.
- Security headers, CORS allowlists, CSRF strategy for cookie-based web auth.
- Full detail: `SECURITY_ARCHITECTURE.md`.

---

## 10. Deployment architecture (target)

### Local (Phase 1+)

Docker Compose: Postgres, Redis, API, optionally mail/SMS mocks. Frontends run via package scripts.

### Environments

| Env | Purpose |
|---|---|
| `local` | Developer machines |
| `staging` | Integration + QA + sandbox payments |
| `production` | Live traffic |

### Production shape (Phase 31)

- Managed Postgres with automated backups.
- Redis HA or managed Redis.
- API behind reverse proxy / load balancer with TLS.
- Separate deployments for marketplace-web (customer + seller) and admin-web.
- Mobile via Expo EAS → Play Store / App Store.
- CI/CD: lint, typecheck, tests, migrations (gated), deploy.
- Monitoring: logs, errors, health, queue depth, payment reconciliation alerts.

---

## 11. Data flows (high level)

### Browse → buy

1. Client requests published catalog/search.
2. API returns authorized public data (+ sponsored labels when applicable).
3. Cart mutations validate stock/MOQ/price server-side.
4. Checkout creates order(s) + payment intent.
5. Provider confirms → ledger + order Paid/Confirmed.
6. Seller notified → fulfillment → shipment updates.
7. Delivery confirmation → settlement eligibility timer → wallet credit.

### Seller onboarding

1. Seller registers → submits application + private documents.
2. Verification Admin reviews → approve/reject/request info (audited).
3. On approve, shop/restaurant may publish after product moderation rules.

### Advertising

1. Campaign created/submitted → Admin approval → schedule.
2. Placement engine serves creatives to selected surfaces.
3. Impression/click events recorded with anti-duplication controls.
4. Performance visible to Admin (and advertiser views where permitted).

---

## 12. Risks and mitigations (Phase 0)

| Risk | Mitigation |
|---|---|
| Premature microservices | Modular monolith + clear modules |
| Payment provider API variance | Adapter pattern; document real capabilities |
| Escrow wording / legal risk | Ledger-based payment protection language |
| UI drift from references | Design tokens + fidelity checklist per screen |
| AuthZ bugs / IDOR | CASL + automated authorization tests |
| Multi-seller checkout complexity | Seller-grouped orders + per-seller settlement |
| Media leakage of KYC docs | Private Cloudinary + role-gated delivery |
| Monorepo complexity | pnpm workspaces + shared packages from Phase 1 |

---

## 13. Acceptance for this document

- [x] Applications and deployable boundaries defined
- [x] Technology architecture defined
- [x] Domain module boundaries defined
- [x] Data, financial, and security overviews defined
- [x] Deployment target architecture defined
- [x] Major data flows and risks documented

---

**DUKAAMO — Your Market. Your Choice.**
