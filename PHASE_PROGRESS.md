# DUKAAMO — Phase Progress

**Project:** DUKAAMO  
**Tagline:** Your Market. Your Choice.  
**Last updated:** 2026-12-27

---

## Current status

| Field | Value |
|---|---|
| Current phase | **16 — Escrow Accounting and Ledger** |
| Phase status | **COMPLETE** |
| Next authorized phase | Awaiting owner authorization for **Phase 17** |
| Codebase state | Supabase PostgreSQL migrations `0001`–`0014` in-repo (live deploy/seed requires project secrets), Redis-ready NestJS API (Auth, RBAC/CASL, Profiles/Addresses/SO-EN, Seller Verification, Shop/Restaurant Business Management, Cloudinary Media, Category/Brand/Product Catalog + Moderation, Wholesale/Retail Pricing Engine + RFQ/Quotations, Trigram Search + Discovery Facets + Sponsored Labeling Hooks, Server-Authoritative Cart + Wishlist, Checkout + Order Lifecycle with Seller Fulfillment + Admin Interventions, WaafiPay Payments + Escrow + Admin-Only Reconciliation/Refunds, and a Double-Entry Escrow Ledger + Settlement Eligibility), and Emerald Web + Mobile + Admin UIs |

---

## Phase checklist

| Phase | Name | Status |
|---|---|---|
| 0 | Product Discovery and Architecture | ✅ Complete |
| 1 | Project Initialization and Monorepo | ✅ Complete |
| 2 | Design System and Brand Implementation | ✅ Complete |
| 3 | Database, Backend Foundation, API Standards | ✅ Complete |
| 4 | Authentication and Identity | ✅ Complete |
| 5 | RBAC, CASL, and Permission Engine | ✅ Complete |
| 6 | User Profiles, Addresses and Localization | ✅ Complete |
| 7 | Seller Registration and Verification | ✅ Complete |
| 8 | Shop and Restaurant Business Management | ✅ Complete |
| 9 | Cloudinary Media Infrastructure | ✅ Complete |
| 10 | Category, Brand and Product Management | ✅ Complete |
| 11 | Wholesale and Retail Engine | ✅ Complete |
| 12 | Search and Discovery | ✅ Complete |
| 13 | Wishlist and Cart | ✅ Complete |
| 14 | Checkout and Order Management | ✅ Complete |
| 15 | Payment Gateway Integrations | ✅ Complete |
| 16 | Escrow and Financial Ledger | ✅ Complete |
| 17 | Commission Engine | ⏳ Not started |
| 18 | Seller Wallet and Withdrawals | ⏳ Not started |
| 19 | Delivery and Shipping | ⏳ Not started |
| 20 | Real-Time Chat and Messaging | ⏳ Not started |
| 21 | Ratings, Reviews and Reputation | ⏳ Not started |
| 22 | Advertising Management System | ⏳ Not started |
| 23 | Promotions, Coupons and Deals | ⏳ Not started |
| 24 | Notifications and Push Infrastructure | ⏳ Not started |
| 25 | Support and Disputes | ⏳ Not started |
| 26 | Analytics and Reporting | ⏳ Not started |
| 27 | Staff and Advanced Seller Management | ⏳ Not started |
| 28 | Independent Super Admin Completion | ⏳ Not started |
| 29 | Advanced Marketplace Features | ⏳ Not started |
| 30 | Full Security Audit and QA | ⏳ Not started |
| 31 | Production Deployment and Operations | ⏳ Not started |
| 32 | Final End-to-End Business Verification | ⏳ Not started |

---

## Phases 3–8 verification summary

| Check | Result |
|---|---|
| `pnpm typecheck` | Passed (`14/14` Turborepo tasks across all 9 packages/apps, including Expo typed routes) |
| `pnpm lint` | Passed (`14/14` Turborepo tasks; ESLint `--max-warnings=0` across `api`, `marketplace-web`, `admin-web`) |
| `pnpm test` | Passed across all 8 tested workspace packages (`apps/api`: `11` Jest suites, `30` tests; `marketplace-web`: `8`; `admin-web`: `6`; `mobile`: `9`; `api-client`: `9`; `shared`: `6`; `design-tokens`: `6`; `ui`: `6`) |
| `pnpm build` | Passed (`9/9` workspace packages/apps: NestJS API, `marketplace-web` 17 routes incl. `/shops`, `/shops/[slug]`, `/restaurants`, `/restaurants/[slug]`, `/seller/shop`, `admin-web` 8 routes incl. `/sellers`, shared libraries) |
| Live Supabase + Redis runtime | `npx prisma migrate status` up to date (`0001`–`0006`); live seed applied (`10` roles, `27` permissions, `4` feature flags, `2` settings); `/api/v1/health` & `/api/v1/health/ready` returned `200` (`postgres: up`, `redis: up`); `/api/v1/platform/flags` returned `200` (`4` items) |
| Live HTTP verification | `API_PUBLIC_SHOPS=200`, `API_PUBLIC_RESTAURANTS=200`, `API_SELLER_BUSINESSES=401`, `API_ADMIN_BUSINESSES=401`, OpenAPI `/docs-json=200` (contains `/api/v1/businesses/shops`, `/api/v1/seller/businesses`, `/api/v1/admin/businesses`), HTTP `200` on `marketplace-web` (`/shops`, `/restaurants`, `/seller/shop`) and `admin-web` (`/sellers`) |

---

## Phases 9–10 verification summary

| Check | Result |
|---|---|
| `pnpm --filter @dukaamo/api test` | Passed (`13` Jest suites, `32` tests — including `catalog.integration.spec.ts` and `media.integration.spec.ts`) |
| `pnpm --filter @dukaamo/marketplace-web test` | Passed (`10` Node smoke tests incl. `phase10.test.mjs`) |
| `pnpm --filter @dukaamo/marketplace-web typecheck` | Passed (`tsc --noEmit`) |
| `pnpm --filter @dukaamo/admin-web test` | Passed (`8` Node smoke tests incl. `phase10.test.mjs`) |
| `pnpm --filter @dukaamo/admin-web typecheck` | Passed (`tsc --noEmit`) |
| `pnpm --filter @dukaamo/mobile test` | Passed (`11` Node smoke tests incl. `phase10.test.mjs`) |
| `pnpm --filter @dukaamo/mobile typecheck` | Passed (`tsc --noEmit`; expo-router typed routes regenerated to include `/categories`, `/products`, `/products/[slug]`) |
| Migrations | `0007_cloudinary_media` and `0008_catalog` present in `apps/api/prisma/migrations` |

---

## Phase 11 verification summary

| Check | Result |
|---|---|
| `pnpm --filter @dukaamo/api exec jest wholesale.integration` | Passed (`1` Jest suite / `1` test — server-authoritative pricing, MOQ enforcement, RFQ/quotation lifecycle, CASL business-scope isolation, audit logging) |
| `pnpm --filter @dukaamo/api test` | Passed (`14` Jest suites / `33` tests) |
| `pnpm --filter @dukaamo/api lint` | Passed (`eslint --max-warnings=0`) |
| `pnpm --filter @dukaamo/api typecheck` | Passed (`tsc --noEmit`) |
| `pnpm --filter @dukaamo/marketplace-web test` | Passed (`11` Node smoke tests incl. `phase11.test.mjs`) |
| `pnpm --filter @dukaamo/marketplace-web typecheck` | Passed (`tsc --noEmit`) |
| `pnpm --filter @dukaamo/marketplace-web lint` | Passed (`next lint` — no ESLint warnings or errors) |
| `pnpm --filter @dukaamo/mobile test` | Passed (`12` Node smoke tests incl. `phase11.test.mjs`) |
| `pnpm --filter @dukaamo/mobile typecheck` | Passed (`tsc --noEmit`; expo-router typed routes updated with `/wholesale`, `/wholesale/[slug]`, `/account/rfqs`) |
| `pnpm typecheck` | Passed (`14/14` Turborepo tasks across all packages/apps) |
| `pnpm lint` | Passed (`14/14` Turborepo tasks) |
| `pnpm test` | Passed (`14/14` Turborepo tasks) |
| Migration | `0009_wholesale_engine` present in `apps/api/prisma/migrations` (`rfq_requests`, `rfq_quotations`) |
| UI routes shipped | Web: `/wholesale`, `/wholesale/[slug]`, `/seller/rfqs`, `/account/rfqs` · Mobile: `/wholesale`, `/wholesale/[slug]`, `/account/rfqs` |

---

## Phase 12 verification summary

| Check | Result |
|---|---|
| `pnpm --filter @dukaamo/api exec jest catalog.integration` | Passed (`1` Jest suite / `1` test — public gating (`PUBLISHED` + `APPROVED` + `isPubliclyActive`), discovery facets counts, sponsored labeling hook returns no fabricated placements, suggestion `limit` honored) |
| `pnpm --filter @dukaamo/api test` | `14` suites / `33` tests — `32` passed; the Phase 7 `seller-verification.integration.spec.ts` test hit Jest's `5000 ms` per-test timeout **only under full parallel load** and passes in isolation (`4288 ms`) — pre-existing environmental flakiness (argon2 CPU contention), unrelated to Phase 12 |
| `pnpm --filter @dukaamo/api typecheck` / `lint` | Passed (`tsc --noEmit`; `eslint --max-warnings=0`) |
| `pnpm --filter @dukaamo/marketplace-web test` | Passed (`12` Node smoke tests incl. `phase12.test.mjs`) |
| `pnpm --filter @dukaamo/marketplace-web typecheck` / `lint` | Passed (`tsc --noEmit`; `next lint` — no warnings/errors) |
| `pnpm --filter @dukaamo/mobile test` | Passed (`13` Node smoke tests incl. `phase12.test.mjs`) |
| `pnpm --filter @dukaamo/mobile typecheck` | Passed (`tsc --noEmit`; expo-router typed routes regenerated to include `/search`) |
| `pnpm --filter @dukaamo/shared test` | Passed (`7` tests incl. Phase 12 bilingual SO/EN label assertions) |
| `pnpm --filter @dukaamo/api-client test` | Passed (`10` tests incl. discovery facets + extended product filters) |
| `pnpm typecheck` | Passed (`14/14` Turborepo tasks across all packages/apps) |
| `pnpm lint` | Passed (`14/14` Turborepo tasks) |
| `pnpm test` | `13/14` Turborepo tasks (only `@dukaamo/api` reported the flaky Phase 7 timeout above) |
| Migration | `0010_search_discovery` present in `apps/api/prisma/migrations` (`CREATE EXTENSION pg_trgm` + GIN trigram indexes on `products.name`/`short_description`, `categories.name_en`/`name_so`, `brands.name`, plus `products(status, rating_avg)`) |
| Live deploy/seed | Not re-run in this session — no project `.env`/secrets present; `prisma migrate status` and live HTTP checks require `DATABASE_URL`/`DIRECT_URL`. Apply `prisma migrate deploy` + seed with project secrets to activate the trigram indexes |
| Security | Public listing/facets/suggestions stay unauthenticated by design but are hard-gated to verified, published, publicly-active businesses; sponsored placements never fabricated (default provider returns `[]`); DTO validation bounds `minRating` `0–5` and suggestion `limit` `1–20` |
| UI routes shipped | Web: `/search` · Mobile: `/search` |

---

## Phase 13 verification summary

| Check | Result |
|---|---|
| `pnpm --filter @dukaamo/api exec jest cart.integration` | Passed (`1` Jest suite / `1` test — server-authoritative line pricing + wholesale MOQ tier application, `MOQ_NOT_MET` / `CHANNEL_NOT_SUPPORTED` / `PRODUCT_UNAVAILABLE` issue reporting + cart-level `hasIssues`, per-seller grouping, update/remove/clear, wishlist add/remove idempotency with published-product gating, CASL owner isolation, unauth `401` on both `/cart` and `/wishlist`) |
| `pnpm --filter @dukaamo/api test` | Passed (`15` Jest suites / `35` tests — includes `cart.integration.spec.ts`) |
| `pnpm --filter @dukaamo/api typecheck` / `lint` | Passed (`tsc --noEmit`; `eslint --max-warnings=0`) |
| `pnpm --filter @dukaamo/marketplace-web test` | Passed (`13` Node smoke tests incl. `phase13.test.mjs`) |
| `pnpm --filter @dukaamo/marketplace-web typecheck` / `lint` | Passed (`tsc --noEmit`; `next lint` — no warnings/errors) |
| `pnpm --filter @dukaamo/mobile test` | Passed (`14` Node smoke tests incl. `phase13.test.mjs`) |
| `pnpm --filter @dukaamo/mobile typecheck` | Passed (`tsc --noEmit`; expo-router typed routes regenerated to include `/cart`, `/wishlist`) |
| `pnpm --filter @dukaamo/shared test` | Passed (`8` tests incl. Phase 13 bilingual SO/EN label assertions) |
| `pnpm --filter @dukaamo/api-client test` | Passed (`11` tests incl. authenticated cart + wishlist endpoint assertions) |
| `pnpm typecheck` | Passed (`14/14` Turborepo tasks across all packages/apps) |
| `pnpm lint` | Passed (`14/14` Turborepo tasks; no ESLint warnings/errors) |
| Migration | `0011_cart_wishlist` present in `apps/api/prisma/migrations` (`carts`, `cart_items`, `wishlists`, `wishlist_items`, unique `(cart_id, product_id, variant_id)` / `(wishlist_id, product_id, variant_id)` constraints) |
| Live deploy/seed | Not re-run in this session — no project `.env`/secrets present; `prisma migrate status` and live HTTP checks require `DATABASE_URL`/`DIRECT_URL`. Apply `prisma migrate deploy` + seed with project secrets to activate the cart/wishlist tables |
| Security | Cart & wishlist routes are authenticated and CASL owner-scoped (`cart.manage` / `wishlist.manage`) — a user can only read or mutate their own rows; no client-supplied totals, unit prices, or bulk discounts are trusted (`PricingEngine.buildQuote()` recomputes every line server-side and surfaces unresolved issues) |
| UI routes shipped | Web: `/cart`, `/wishlist` (+ Add-to-Cart / Wishlist buttons on `/products/[slug]`) · Mobile: `/cart`, `/wishlist` (+ action buttons on `/products/[slug]`) |

---

## Phase 14 verification summary

| Check | Result |
|---|---|
| `pnpm --filter @dukaamo/api test` | Passed (`16` Jest suites / `37` tests — includes `orders.integration.spec.ts`: seller-grouped checkout with server-authoritative totals + snapshots, and seller fulfillment scoping / allowed transitions / admin intervention + audit logging) |
| `pnpm --filter @dukaamo/api typecheck` / `lint` | Passed (`tsc --noEmit`; `eslint --max-warnings=0`) |
| `pnpm --filter @dukaamo/marketplace-web test` | Passed (`14` Node smoke tests incl. `phase14.test.mjs`) |
| `pnpm --filter @dukaamo/marketplace-web typecheck` / `lint` | Passed (`tsc --noEmit`; `next lint` — no warnings/errors) |
| `pnpm --filter @dukaamo/admin-web test` | Passed (`9` Node smoke tests incl. `phase14.test.mjs`) |
| `pnpm --filter @dukaamo/admin-web typecheck` / `lint` | Passed (`tsc --noEmit`; `next lint` — no warnings/errors) |
| `pnpm --filter @dukaamo/mobile test` | Passed (`15` Node smoke tests incl. `phase14.test.mjs`) |
| `pnpm --filter @dukaamo/mobile typecheck` | Passed (`tsc --noEmit`; expo-router typed routes include `/orders`, `/orders/[id]`, `/checkout`) |
| `pnpm --filter @dukaamo/shared test` | Passed (`9` tests incl. Phase 14 bilingual SO/EN label assertions) |
| `pnpm --filter @dukaamo/api-client test` | Passed (`12` tests incl. buyer/seller/admin checkout & order endpoint assertions) |
| `pnpm typecheck` | Passed (`14/14` Turborepo tasks across all packages/apps) |
| `pnpm lint` | Passed (`14/14` Turborepo tasks; no ESLint warnings/errors) |
| `pnpm test` | Passed (`14/14` Turborepo tasks; `apps/api` `16` suites / `37` tests, `marketplace-web` `14`, `admin-web` `9`, `mobile` `15`, `api-client` `12`, `shared` `9`, `design-tokens` `6`, `ui` `6`) |
| Migration | `0012_orders` present in `apps/api/prisma/migrations` (`orders`, `order_items`, `order_events`, `OrderStatus` enum) |
| Live deploy/seed | Not re-run in this session — no project `.env`/secrets present; `prisma migrate status` and live HTTP checks require `DATABASE_URL`/`DIRECT_URL`. Apply `prisma migrate deploy` + seed with project secrets to activate the order tables |
| Security | Checkout re-prices every line server-side (`PricingEngine.buildQuote()`), blocks `CART_HAS_ISSUES` and never trusts client-supplied prices/discounts/totals; order reads/writes are CASL-scoped — buyers act on their own `buyerId`, sellers only on orders for businesses in their `businessScopes`, admins require `orders.manage_all`; status transitions are validated against `allowedTransitions` and every admin/seller transition writes an `AuditLog` (`ORDER_STATUS_CHANGED`) with actor, IP and correlation id |
| UI routes shipped | Web: `/checkout`, `/orders`, `/orders/[id]`, `/seller/orders` · Mobile: `/checkout`, `/orders`, `/orders/[id]` · Admin: `/orders` |

---

## Phase 16 verification summary

| Check | Result |
|---|---|
| `pnpm --filter @dukaamo/api exec jest ledger.integration` | Passed (`1` Jest suite / `6` tests — balanced journal posting, `LEDGER_JOURNAL_TOO_SMALL`, `LEDGER_UNBALANCED`, idempotent replay, journal immutability, capture→settle postings, settled-escrow refund, dispute blocks release + `ESCROW_DISPUTE_FLAGGED` audit, `markEligibleForOrder` `HELD→ELIGIBLE` + `evaluateEligibility`, and the finance-admin-only HTTP authorization matrix) |
| `pnpm --filter @dukaamo/api test` | Passed (`18` Jest suites / `45` tests — all green, including `ledger.integration.spec.ts`). A pre-existing `catalog.integration.spec.ts` failure (its in-memory Prisma double lacked `mediaAsset.findMany`, called by `resolvePublicMediaUrls`) was fixed by adding the missing `findMany` to the double; it was unrelated to Phase 16 but left the suite red |
| `pnpm --filter @dukaamo/api typecheck` / `lint` | Passed (`tsc --noEmit`; `eslint --max-warnings=0`) |
| `pnpm --filter @dukaamo/shared test` | Passed (`11` tests incl. Phase 16 bilingual SO/EN ledger & escrow label assertions) |
| `pnpm --filter @dukaamo/api-client test` | Passed (`14` tests incl. admin-only ledger accounts/journals/escrow/eligibility/dispute endpoint assertions) |
| `pnpm --filter @dukaamo/admin-web test` | Passed (`11` Node smoke tests incl. `phase16.test.mjs` — ledger console, `ledger.read`/`payments.manage` gating, `/ledger` sidebar link) |
| `pnpm --filter @dukaamo/admin-web typecheck` | Passed (`tsc --noEmit`) |
| `pnpm --filter @dukaamo/{types,shared,api-client} build` | Passed (`tsc -p tsconfig.json` — Prisma client + `@dukaamo/types` regenerated for the new ledger/escrow models) |
| Migration | `0014_escrow_ledger` present in `apps/api/prisma/migrations` (`ledger_accounts`, `ledger_transactions`, `ledger_entries`, `escrow_records` + `LedgerAccountType` / `LedgerEntryDirection` / `LedgerReferenceType` / `EscrowRecordStatus` enums) |
| Live deploy/seed | Not re-run in this session — no project `.env`/secrets present; `prisma migrate status` and live HTTP checks require `DATABASE_URL`/`DIRECT_URL`. Apply `prisma migrate deploy` + seed with project secrets to activate the ledger tables |
| Security | Every money movement is a balanced, append-only journal (Σ debits = Σ credits; journals never updated/deleted); replays are idempotent no-ops via unique `idempotencyKey`. The whole surface is Admin-Portal-scoped (`ledger.read` to inspect, `payments.manage` to dispute) with `@PortalScope('admin')` rejecting marketplace tokens; seller payable accounts are derived server-side (no client-supplied ids); disputed escrow can never be released (`ESCROW_DISPUTED`); dispute + settlement changes are audited |
| UI routes shipped | Admin: `/ledger` (double-entry accounts, journals with debit/credit lines, escrow settlement + eligibility + dispute action) |
| Docs | `docs/ESCROW_AND_LEDGER.md` added; `docs/KNOWN_LIMITATIONS.md` extended with the Phase 16 section |

---

## Owner decision — client applications

Recorded 2026-12-16:

- Customers and sellers share **one web app** (`apps/marketplace-web`) and **one mobile app** (`apps/mobile`).
- Super Admin uses **`apps/admin-web` only**. No Super Admin mobile app.
- There is no separate seller web or seller mobile application. Seller Center is a protected area inside the shared clients.

---

**DUKAAMO — Your Market. Your Choice.**
