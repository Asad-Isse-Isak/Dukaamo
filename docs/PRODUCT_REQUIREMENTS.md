# DUKAAMO — Product Requirements Document

**Phase:** 0 — Product Discovery and Architecture  
**Status:** Approved baseline for implementation  
**Last updated:** 2026-03-16  
**Tagline:** Your Market. Your Choice.

---

## 1. Product identity

| Attribute | Definition |
|---|---|
| Name | DUKAAMO |
| Type | Multi-vendor B2C + B2B wholesale and retail marketplace |
| Primary market | Somalia |
| Expansion | East Africa, then international |
| Languages | Somali (SO) + English (EN) |
| Currency (initial) | USD ($) |
| Platforms | One marketplace web (customer + seller), one mobile app (customer + seller), Super Admin web only |

DUKAAMO is a commercial marketplace platform connecting customers, retail sellers, wholesalers/suppliers, restaurants/food businesses, and platform administrators under one secure infrastructure.

---

## 2. Mission and success criteria

### Mission

Enable trustworthy wholesale and retail commerce across Somalia with premium bilingual UX, local payment rails, payment-protection accounting, and independent operational control for platform administrators.

### Product success criteria (launch)

- Customers can discover, purchase (retail/wholesale/food), pay via supported providers, track orders, review, and receive support.
- Verified sellers/restaurants can onboard, publish catalogs/menus, fulfill orders, view earnings, and request withdrawals.
- Super Admins can verify businesses, moderate catalog, manage money flows, advertising, disputes, roles, and platform settings from an **independent** admin application.
- No critical/high security findings remain unresolved before production.
- UI matches approved Emerald Premium references across web and mobile.

---

## 3. Business model

### Commerce modes

1. **Retail marketplace** — consumer shopping from multi-vendor shops.
2. **Wholesale marketplace** — MOQ, tier pricing, bulk cart, RFQ/quotations.
3. **Restaurant / food marketplace** — menus, availability, food orders.
4. **Sponsored discovery** — admin-controlled advertising for shops, products, restaurants, banners, search placements.

### Revenue streams

- Marketplace commissions (global, category, seller, channel-specific).
- Advertising fees / campaign budgets.
- Platform promotions and optional future subscription products (Phase 29 evaluation only).

### Financial posture (non-negotiable wording)

- DUKAAMO implements **payment protection via an internal double-entry ledger and settlement workflow**.
- Do **not** market the system as regulated legal escrow unless custody + provider + legal arrangements actually support that claim.
- Provider adapters must reflect real capabilities; never fabricate payment success or balances.

---

## 4. Application ecosystem

| Application | Audience | Deployable boundary |
|---|---|---|
| `apps/marketplace-web` | Customers and sellers (including restaurants and seller staff) | One Next.js app. Seller Center is a route area (`/seller`) with its own navigation |
| `apps/mobile` | Customers and sellers | One Expo app (Android + iOS). Seller Center is a route area. No admin screens |
| `apps/admin-web` | Super/Platform/Finance/Support/etc. admins | Independent Super Admin web portal only |
| `apps/api` | All clients | NestJS modular monolith |

Shared packages: `packages/shared`, `packages/design-tokens`, `packages/api-client`, `packages/types`.

**Hard rule:** Super Admin is never embedded inside the marketplace web or mobile apps, and has no mobile client. No public admin registration. Seller and customer experiences share the marketplace clients but stay permission-isolated on the API.

---

## 5. Personas and roles

### External personas

- **Customer** — browse, buy retail/wholesale/food, track, review, chat, support.
- **Seller / Shop owner** — verify business, manage shop, catalog, orders, wallet.
- **Wholesaler / Supplier** — tier pricing, MOQ, RFQ responses, bulk fulfillment.
- **Restaurant / Food business** — menu, hours, food orders, promotions.
- **Seller staff** — limited permissions granted by seller owner.

### Internal personas (admin RBAC)

- Super Admin
- Platform Admin
- Finance Admin
- Support Admin
- Verification Admin
- Marketing Admin
- Product Moderator

Custom roles are allowed; permissions are action/resource based and enforced with CASL on the backend.

---

## 6. Functional requirements (summary)

### 6.1 Identity & access

- Customer/seller registration; admin provisioning only.
- Login/logout, phone/email verification, password reset/change.
- Refresh token rotation, session revocation, MFA (enforced for admins).
- Login attempt protection, suspension, recovery, security notifications.
- Argon2id (or equivalently secure) password hashing.

### 6.2 Seller onboarding & verification

Statuses: Draft → Submitted → Under Review → More Information Required → Approved | Rejected | Suspended.

Only approved sellers publish public shops/products. Document access is private and role-restricted. All verification actions are audited.

### 6.3 Catalog & inventory

Products, variants, SKUs, categories, brands, attributes, images, retail/wholesale pricing, MOQ, tiers, stock reservations, moderation statuses, bulk CSV import/export where appropriate.

### 6.4 Commerce

Cart (incl. multi-seller), wishlist, checkout with server-side recalculation, order state machine, partial fulfillment, cancellations, returns, refunds, disputes.

### 6.5 Payments

Provider-agnostic adapters prioritizing: WaafiPay, EVC Plus, ZAAD, Sahal, bank transfer. Webhooks, idempotency, reconciliation. Orders become paid only after verified server-side confirmation.

### 6.6 Ledger, commissions, wallets

Double-entry ledger; commission rules with effective dates; seller wallet; withdrawal approval workflow; no historical mutation (compensating entries only).

### 6.7 Delivery

Zones, fees, methods, shipment records, tracking numbers, confirmation, failed delivery, return-to-seller. No fake carrier real-time tracking claims.

### 6.8 Communication & trust

Realtime chat (Socket.IO), notifications (in-app/push/email/SMS where configured), reviews with verified-purchase rules, support tickets and disputes.

### 6.9 Advertising & promotions

Admin advertising platform (campaigns, placements, creatives, budgets, impressions/clicks, sponsored labels including “Sponsored” / “Xayeysiis”). Coupons and deals with backend validation.

### 6.10 Media

Cloudinary for public creatives and product media; **private** access for identity/verification documents.

### 6.11 Localization & discovery

Bilingual UI and search; PostgreSQL full-text initially; sponsored results clearly labeled.

---

## 7. Non-functional requirements

| Area | Requirement |
|---|---|
| Security | OWASP; backend-authoritative authZ; no client-trusted prices/balances/roles |
| Performance | Indexed queries, pagination, caching (Redis), image optimization, code splitting |
| Reliability | Background jobs (BullMQ), health checks, structured logging, backups |
| Observability | Correlation IDs, error monitoring, queue monitoring |
| Accessibility | Sufficient contrast, keyboard/focus patterns on web, clear mobile targets |
| Quality | Tests required per phase; no fabricated pass results |
| Documentation | Living docs updated every phase |

---

## 8. UI/UX requirements (source of truth)

Approved references live in `assets/ui-references/`.

### Brand tokens (initial)

| Token | Hex |
|---|---|
| Primary Emerald | `#064E3B` |
| Accent Green | `#10B981` |
| Soft Mint | `#F0FDF4` |
| Dark Navy | `#0F172A` |
| Neutral Gray | `#CBD5E1` |
| White | `#FFFFFF` |
| Background | `#F8FAFC` |

Typography: **Inter** (display, headings, body, captions, labels, financial numerals).

### Mandatory UX surfaces from references

- Customer web: logo + search + location + wishlist/cart/profile; emerald secondary nav; hero with Somali/English tagline; trust bar; category circles; product cards with Retail/Wholesale badges, discount %, ratings, add-to-cart.
- Mobile: splash/onboarding; bottom nav Home / Categories / Cart / Orders / Profile; product detail; cart; checkout with local payments.
- Seller Center: emerald sidebar, KPI cards, sales chart, top products.
- Admin: independent dashboard with platform KPIs, analytics, activity feed.

Design system components are specified in Phase 2; Phase 0 locks identity and fidelity rules only.

---

## 9. Out of scope for Phase 0

- No application code, database migrations, or runnable services in this phase.
- No payment provider live credentials.
- No production deployment.
- Advanced Phase 29 features remain deferred until core stability exists.

---

## 10. Acceptance for this document

- [x] Product scope defined
- [x] Business model defined
- [x] Applications and boundaries defined
- [x] Roles and major capabilities listed
- [x] Financial wording constraints documented
- [x] UI/UX brand baseline locked to references

---

**DUKAAMO — Your Market. Your Choice.**
