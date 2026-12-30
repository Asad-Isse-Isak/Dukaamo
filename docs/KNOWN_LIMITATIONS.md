# DUKAAMO — Known Limitations

**Last updated:** 2026-12-27 (Phases 3–16)

---

## Phase 16 limitations

1. **`0014_escrow_ledger` must be deployed** — like earlier phases the migration is in-repo but not deployed here (no project `.env`/secrets); run `prisma migrate deploy` with project secrets to activate `ledger_accounts`, `ledger_transactions`, `ledger_entries` and `escrow_records`. `ledger.integration.spec.ts` exercises the engine against in-memory Prisma doubles.
2. **Commission and fee postings are reserved, not yet produced** — `PLATFORM_COMMISSIONS` and `PLATFORM_FEES` accounts exist in the chart of accounts, but no journal writes to them yet; commission/fee splits land in Phase 17 (Commission Engine).
3. **Seller withdrawals are reserved, not yet produced** — `PLATFORM_WITHDRAWALS` and `SELLER_PAYABLE:<businessId>` balances are tracked, but payouts / withdrawal requests arrive in Phase 18 (Seller Wallet and Withdrawals).
4. **Escrow release stays a manual, audited admin action** — delivery confirmation (order `COMPLETED`) promotes a `HELD` escrow to `ELIGIBLE`, but the actual release (escrow liability → seller payable) is still an explicit admin action behind `payments.manage`; fully-automatic settlement is a later policy decision.
5. **Balances are maintained incrementally, with no periodic recompute** — each posting applies a signed delta to `ledger_accounts.balance`; there is no scheduled job that re-derives balances from entries to detect drift (a candidate for the reporting phase).
6. **Phase 15 limitation #3 is now resolved** — the escrow hold is no longer just a status flag: captures, releases and refunds now post balanced double-entry journals (`journal:escrow_hold|release|refund:<paymentId>`), and the `escrow_records` row is authoritative for settlement state.

## Phase 15 limitations

1. **WaafiPay credentials are not configured in this environment** — the `WaafipayAdapter` is credential-driven; with `WAAFIPAY_MERCHANT_UID`/`WAAFIPAY_API_USER_ID`/`WAAFIPAY_API_KEY` absent it reports `PROVIDER_NOT_CONFIGURED` and returns a `PENDING` (never a fabricated `SUCCEEDED`) charge. Live settlements require real credentials plus `WAAFIPAY_WEBHOOK_SECRET` for signature verification.
2. **Only WaafiPay is wired** — `SUPPORTED_PROVIDERS = ['WAAFIPAY']`; `EVC_PLUS`, `ZAAD`, `SAHAL` and `BANK_TRANSFER` exist in the `PaymentProvider` enum but are rejected with `PROVIDER_NOT_SUPPORTED` until adapters are added.
3. **Escrow is a hold flag, not yet a ledger movement** — Phase 15 stamps `escrowStatus` (`NOT_HELD → HELD → RELEASED|REFUNDED`) on settlement/release/refund, but the double-entry ledger, balances and automatic release on delivery are owned by Phase 16 (Escrow & Financial Ledger). Escrow release in this phase is a manual, audited admin action.
4. **`0013_payments` migration must be deployed** — as with earlier phases, the migration is in-repo but not deployed here (no project `.env`/secrets); run `prisma migrate deploy` with project secrets to activate `payments`, `payment_attempts` and `payment_webhook_events`. Jest integration suites exercise the flows against in-memory Prisma doubles.
5. **Provider webhooks are not end-to-end tested against the live rail** — idempotency, signature verification and amount-mismatch handling are covered by `payments.integration.spec.ts` against deterministic doubles; a live WaafiPay sandbox callback round-trip remains verification polish.

## Phases 11–12 limitations

1. **Trigram search requires the `pg_trgm` extension and migration `0010_search_discovery` to be deployed** — Discovery search (`/catalog/products`, `/catalog/search/suggestions`) uses case-insensitive `contains`/`ILIKE` matching executed inside the Prisma query builder, accelerated by GIN trigram indexes created in `0010_search_discovery` (`CREATE EXTENSION IF NOT EXISTS pg_trgm`). Until `prisma migrate deploy` is run with project secrets, search still works but falls back to sequential scans. Jest integration suites exercise the query shape against in-memory Prisma doubles.
2. **Sponsored placements are a labeling hook only** — `SponsoredPlacementProvider` (DI token `SPONSORED_PLACEMENT_PROVIDER`) returns `[]` by default, so the marketplace never fabricates sponsored results; every product summary carries a `sponsored` flag and Web/Mobile render a bilingual `Sponsored` / `Xayeysiis` badge. Real campaign-backed placements are owned by Phase 22 (Advertising Management System).
3. **Facet counts are computed on demand** — `/catalog/search/facets` derives category/brand/channel/availability/price-range counts via live `count`/`groupBy`/`aggregate` over the publicly-eligible filter set (no caching layer yet); a cache/materialized view can be layered in later performance phases.

## Phases 3–10 limitations

1. **Integration tests use in-memory Prisma/Redis test doubles while live Supabase + Redis run in dev/smoke checks** — Live Supabase PostgreSQL (`0001_init_foundation` through `0008_catalog`) and `prisma/seed.ts` are deployed and verified against the configured `.env` Supabase cluster and live Redis (`pong`), while Jest integration suites (`api.integration.spec.ts`, `auth.integration.spec.ts`, `rbac.integration.spec.ts`, `profile.integration.spec.ts`, `seller-verification.integration.spec.ts`, `businesses.integration.spec.ts`, `media.integration.spec.ts`, `catalog.integration.spec.ts`) run against fast deterministic in-memory test doubles so `pnpm test` remains isolated from shared database state.
2. **Real SMS/Email OTP transport & QR code image rendering pending provider wiring** — OTP verification challenges (`EMAIL_VERIFY`, `PHONE_VERIFY`, `PASSWORD_RESET`) hash codes securely in Postgres; in non-production with `AUTH_DEBUG_OTP=true`, `devOtpPreview` is returned for testing while live email/SMS gateway delivery arrives in Phase 24 (`Notifications`). Admin/user TOTP MFA currently provides `otpauthUri` and `manualSecret`; visual QR SVG rendering can be layered in later polish.
3. **Product/storefront image delivery & visual screenshots** — Phase 9 implements Cloudinary signed uploads (`media_assets`, `PUBLIC`/`AUTHENTICATED` access modes), and Phases 8–10 persist storefront/product `assetKey` metadata (`logoAssetKey`, `bannerAssetKey`, `product_images.asset_key`). Web/mobile screens render these references via the signed asset-key flow; live CDN image delivery and interactive authenticated Playwright visual captures remain verification polish rather than blocking phase scope.
4. **Local test doubles for file uploads** — Cloudinary signing/confirmation is validated in `media.integration.spec.ts` against deterministic doubles; live Cloudinary account credentials are not configured in this environment.

## Phase 2 limitations

1. **No live orders/ledger data yet** — Catalog categories, brands, products, variants and pricing tiers exist in Phase 10 (`categories`, `brands`, `products`, `product_variants`, `product_pricingTiers`), and Phase 11 adds the server-authoritative wholesale/retail engine (MOQ, tier pricing, bulk discounts) plus the RFQ/quotation lifecycle (`rfq_requests`, `rfq_quotations`); carts, checkout, orders, and ledger reporting arrive in Phases 13–18.
2. **Expo SDK 58 peer warnings in pnpm monorepo** — `apps/mobile` targets Expo SDK `58.1.3` (`react@19.3.0`, `react-native@0.88.2`, `react-native-reanimated@4.7.1`); pnpm prints non-blocking peer warnings for `react-dom@19.3.1` vs `react@19.3.0`.

## Phase 0–1 limitations

1. **No live payment provider credentials or Cloudinary account yet** — the Phase 15 WaafiPay adapter is implemented and credential-driven (see above); real WaafiPay credentials and the Cloudinary account remain to be provisioned in operations.

---

**DUKAAMO — Your Market. Your Choice.**
