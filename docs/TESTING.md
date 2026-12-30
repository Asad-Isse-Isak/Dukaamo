# DUKAAMO — Testing Strategy & Commands

## Monorepo Commands

```bash
pnpm test       # Unit & integration tests across all 9 packages/apps
pnpm typecheck  # TypeScript strict checks across all packages/apps
pnpm lint       # ESLint across API and Next.js web apps
pnpm build      # Build shared libraries, API, and Next.js production bundles
```

## API & Database Tests (`apps/api`)

```bash
pnpm --filter @dukaamo/api test         # Jest unit + Supertest integration/security tests
pnpm --filter @dukaamo/api prisma:generate
pnpm --filter @dukaamo/api prisma:migrate:deploy
pnpm --filter @dukaamo/api prisma:seed
```

### Coverage in Phases 3–8
- **Phase 3 (API Standards & Jobs):** Environment Zod validation, CRLF/header-safe Correlation IDs, Prisma error mapping & 500 stack stripping, `ValidationPipe` (`forbidNonWhitelisted`), `helmet`, `@nestjs/throttler` (`429`), health/readiness (`200`/`503`), BullMQ retry/backoff (`system-tasks`).
- **Phase 4 (Auth & Security):** Argon2id hashing, AES-256-GCM TOTP encryption & RFC 6238 verification, Somalia phone normalization, public `ADMIN` signup blocking, 5-attempt lockout (`429 ACCOUNT_LOCKED`), session IDOR protection, refresh rotation + family revocation on token reuse (`TOKEN_REUSE_DETECTED`), Admin Portal isolation + mandatory MFA, double-submit CSRF enforcement, password reset session revocation, `expo-secure-store` mobile persistence.
- **Phase 5 (RBAC & CASL):** `CaslAbilityFactory` ownership (`buyerId`, `businessId`, self-withdrawal approval block) and least-privilege checks (`FINANCE_ADMIN` vs `MARKETING_ADMIN` vs `SUPER_ADMIN`), `PoliciesGuard` `403` enforcement, blocked privilege escalation (`ROLE_SCOPE_MISMATCH`), business-scoped seller staff assignments, self-revocation block on `SUPER_ADMIN`, permission-aware `marketplace-web` `/seller`, `admin-web` `/roles`, and `mobile` `/seller` UI checks.
- **Phase 6 (Profiles, Addresses & Localization):** Public Somalia region/city catalog, persistent `SO`/`EN` preference updates, atomic default delivery address promotion and fallback promotion on deletion, phone normalization (`+252`), strict cross-user address IDOR rejection (`404`), and web/mobile `/account/profile` integration checks.
- **Phase 7 (Seller Registration & Verification):** Seller application draft/resubmit/submit lifecycle (`seller-verification.integration.spec.ts`), KYC private asset key validation (rejecting public URLs), cross-applicant IDOR blocking, Admin Portal isolation & `sellers.verify` enforcement (`MARKETING_ADMIN` blocked `403`), `MORE_INFO_REQUIRED` -> resubmit -> `APPROVE` (creating active `Business` + `SELLER_OWNER` business scope), `SUSPEND` deactivation, audit log recording, plus `marketplace-web` (`/seller/onboarding`), `admin-web` (`/sellers`), and `mobile` (`/seller/onboarding`) tests.
- **Phase 8 (Shop & Restaurant Business Management):** Public eligibility gating (`APPROVED` + `isPubliclyActive` required before publishing or listing in `/api/v1/businesses/shops` or `/restaurants`), unpublished storefront hiding (`404`), CASL business-scope & cross-seller IDOR (`403`), `SELLER_MANAGER` least-privilege rejection (`403`), business-type mismatch blocking (`RETAIL_SHOP` cannot enable wholesale, `RESTAURANT` cannot create shop), admin `MARKETING_ADMIN` block (`403`) & `OPS_ADMIN` visibility revocation auto-unpublishing + `AuditLog` (`businesses.integration.spec.ts`), plus `marketplace-web` (`/shops`, `/shops/[slug]`, `/restaurants`, `/restaurants/[slug]`, `/seller/shop`), `admin-web` (`/sellers`), and `mobile` (`/shops`, `/seller/shop`) UI tests.
- **Phase 9 (Cloudinary Media Infrastructure):** Signed direct-upload signature + confirm lifecycle, `PUBLIC` vs `AUTHENTICATED` access modes (KYC-only private), ownership enforcement on `GET /media/:assetId/access-url` and `DELETE /media/:assetId`, `PRODUCT_IMAGE` public-asset key validation (`dukaamo/` prefix, `READY`+`PUBLIC`, ownership), MIME/size policy (`media.integration.spec.ts`), plus `marketplace-web`/`mobile` signed-upload helper and private-KYC UI tests.
- **Phase 10 (Category, Brand & Product Management):** Category hierarchy cycle prevention and delete guards (no children/products), brand deletion guard (no referencing products), seller product CRUD on business-scoped ownership (CASL `403` IDOR blocking), `SELLER_TRANSITIONS` status workflow (submit → moderate → publish/pause/archive), inventory adjustments with reserved-quantity safeguards, admin moderation approve/reject + forced status with `AuditLog`, public published-only product visibility (`catalog.integration.spec.ts`), plus `marketplace-web` (`/seller/products`, `/products`, `/products/[slug]`, `/categories`), `admin-web` (`/catalog` — moderation, categories, brands), and `mobile` (`/products`, `/products/[slug]`, `/categories`) UI tests.
- **Phase 11 (Wholesale & Retail Engine):** Server-authoritative quoting (channel + quantity → `unitPrice`, `subtotal`, `bulkDiscountPercent`, `minOrderQty`, `availableQty`, `inStock`, `tierTable`) with MOQ enforcement, buyer RFQ lifecycle (create → quote → accept/decline) and seller quotation lifecycle (respond → withdraw), buyer/supplier business-scope CASL isolation (`403` IDOR blocking), audit logging on RFQ/quotation transitions (`wholesale.integration.spec.ts`), plus `marketplace-web` (`/wholesale`, `/wholesale/[slug]`, `/seller/rfqs`, `/account/rfqs`) and `mobile` (`/wholesale`, `/wholesale/[slug]`, `/account/rfqs`) UI tests.

## Monorepo test snapshot (Phases 9–10)

| Package | Test command | Result |
|---|---|---|
| `@dukaamo/api` | `pnpm --filter @dukaamo/api test` | `13` Jest suites / `32` tests passed |
| `@dukaamo/marketplace-web` | `pnpm --filter @dukaamo/marketplace-web test` | `10` Node smoke tests passed |
| `@dukaamo/admin-web` | `pnpm --filter @dukaamo/admin-web test` | `8` Node smoke tests passed |
| `@dukaamo/mobile` | `pnpm --filter @dukaamo/mobile test` | `11` Node smoke tests passed |

## Monorepo test snapshot (Phase 11)

| Package | Test command | Result |
|---|---|---|
| `@dukaamo/api` | `pnpm --filter @dukaamo/api test` | `14` Jest suites / `33` tests passed (incl. `wholesale.integration.spec.ts`) |
| `@dukaamo/api` | `pnpm --filter @dukaamo/api exec jest wholesale.integration` | `1` suite / `1` test passed |
| `@dukaamo/marketplace-web` | `pnpm --filter @dukaamo/marketplace-web test` | `11` Node smoke tests passed (incl. `phase11.test.mjs`) |
| `@dukaamo/admin-web` | `pnpm --filter @dukaamo/admin-web test` | `8` Node smoke tests passed |
| `@dukaamo/mobile` | `pnpm --filter @dukaamo/mobile test` | `12` Node smoke tests passed (incl. `phase11.test.mjs`) |

Full-repo verification: `pnpm typecheck` (`14/14` turbo tasks), `pnpm lint` (`14/14` turbo tasks), and `pnpm test` (`14/14` turbo tasks) all exited `0`.
