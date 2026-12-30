# DUKAAMO — API Documentation

**Base URL:** `http://localhost:4000/api/v1`  
**OpenAPI / Swagger UI:** `http://localhost:4000/docs` (JSON spec at `/docs-json`)

---

## Cross-Cutting API Standards

1. **Versioning:** Global `/api/v1` prefix.
2. **Correlation IDs:** Requests accept a safe `X-Correlation-Id` (`^[a-zA-Z0-9._-]{8,64}$`) or receive a generated UUID v4 returned in the `X-Correlation-Id` response header.
3. **Validation:** Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`). Unknown payload or query fields return `400 Bad Request`.
4. **Standard Error Envelope (`ApiErrorBody`):**
   ```json
   {
     "code": "BAD_REQUEST",
     "message": "Validation failed",
     "details": ["property isAdmin should not exist"],
     "correlationId": "..."
   }
   ```
5. **Security Middleware:** `helmet`, `cookie-parser`, CORS allowlist (`CORS_ORIGINS`), CSRF double-submit check (`X-CSRF-Token`) for cookie-authenticated mutations, and `@nestjs/throttler` rate limiting.
6. **Pagination:** `page` (`>= 1`, default `1`), `limit` (`1..100`, default `20`), `sortOrder` (`asc | desc`, default `desc`), returning `{ items, meta: { page, limit, total, totalPages } }`.

---

## Phase 3 Endpoints — Health & Platform

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/health` | Liveness + PostgreSQL (`SELECT 1`) & Redis (`PING`) status (`ok` / `degraded`) |
| `GET` | `/api/v1/health/ready` | Readiness check; returns `200` when Postgres + Redis are `up`, `503` otherwise |
| `GET` | `/api/v1/platform/info` | Public platform metadata, supported locales (`en`, `so`), currency (`USD`), feature flags |
| `GET` | `/api/v1/platform/flags` | Paginated public feature flags |

## Phase 4 Endpoints — Authentication & Identity

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | Register `CUSTOMER` or `SELLER` (blocks `ADMIN` creation) |
| `POST` | `/api/v1/auth/login` | Public | Marketplace sign-in (email/phone + password + optional TOTP; blocks `ADMIN`) |
| `POST` | `/api/v1/auth/admin/login` | Public | Isolated Admin Portal step 1 (enforces `ADMIN` + MFA challenge) |
| `POST` | `/api/v1/auth/admin/mfa/verify` | Public | Admin Portal step 2 TOTP/backup verification issuing `ADMIN` session |
| `POST` | `/api/v1/auth/refresh` | Token/Cookie | Rotating refresh token exchange with family-wide reuse revocation |
| `POST` | `/api/v1/auth/logout` | Optional | Revoke current session and clear auth cookies |
| `GET` | `/api/v1/auth/me` | `AuthGuard` | Return authenticated user profile and active `sessionId` |
| `GET` | `/api/v1/auth/sessions` | `AuthGuard` | List active sessions for authenticated user |
| `DELETE` | `/api/v1/auth/sessions/:sessionId` | `AuthGuard` | Revoke own session by UUID (IDOR-protected) |
| `DELETE` | `/api/v1/auth/sessions` | `AuthGuard` | Revoke all other sessions |
| `POST` | `/api/v1/auth/verification/request` | Public | Request 6-digit OTP for email or phone |
| `POST` | `/api/v1/auth/verification/verify` | Public | Verify 6-digit OTP and activate channel/account |
| `POST` | `/api/v1/auth/password/forgot` | Public | Anti-enumeration password reset request |
| `POST` | `/api/v1/auth/password/reset` | Public | Reset password and revoke all active sessions |
| `POST` | `/api/v1/auth/mfa/setup` | `AuthGuard` | Generate encrypted TOTP secret and 8 backup codes |
| `POST` | `/api/v1/auth/mfa/enable` | `AuthGuard` | Confirm TOTP code and enable 2FA |
| `POST` | `/api/v1/auth/mfa/disable` | `AuthGuard` | Disable 2FA (blocked for `ADMIN`) |

## Phase 5 Endpoints — RBAC & CASL Authorization

| Method | Path | Guard / Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/rbac/me` | `AuthGuard` + `PoliciesGuard` | Current user's resolved roles, permissions, `businessScopes`, and portal flags |
| `GET` | `/api/v1/rbac/roles` | `@PortalScope('admin')` + `admin_portal.access` | List roles and assigned permission codes |
| `GET` | `/api/v1/rbac/permissions` | `@PortalScope('admin')` + `roles.manage` | List all permission definitions |
| `POST` | `/api/v1/rbac/roles` | `@PortalScope('admin')` + `roles.manage` | Create custom role (audited) |
| `PUT` | `/api/v1/rbac/roles/:roleId/permissions` | `@PortalScope('admin')` + `roles.manage` | Replace role permissions (`SUPER_ADMIN` locked, audited) |
| `POST` | `/api/v1/rbac/users/:userId/roles` | `@PortalScope('admin')` + `roles.manage` | Assign global or business-scoped role (blocks platform role escalation to non-admins) |
| `DELETE` | `/api/v1/rbac/users/:userId/roles/:roleId` | `@PortalScope('admin')` + `roles.manage` | Revoke role assignment (blocks self-revoking `SUPER_ADMIN`) |
| `GET` | `/api/v1/rbac/users/:userId/access` | `@PortalScope('admin')` + `roles.manage` | Inspect resolved access summary for a target user |

## Phase 6 Endpoints — Profiles, Addresses & Localization

| Method | Path | Guard / Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/profile/localization` | Public | Supported locales (`en`, `so`), currency (`USD`), Somalia regions & cities catalog |
| `GET` | `/api/v1/profile` | `AuthGuard` + `profile.read` | Authenticated user profile & persisted preferences |
| `PATCH` | `/api/v1/profile` | `AuthGuard` + `profile.update` | Update full name, `locale` (`en`/`so`), region/city, and notification opt-ins (audited) |
| `GET` | `/api/v1/profile/addresses` | `AuthGuard` + `profile.read` | List caller's own Somalia delivery addresses (default first) |
| `POST` | `/api/v1/profile/addresses` | `AuthGuard` + `profile.update` | Create delivery address with normalized phone & atomic default switching |
| `PATCH` | `/api/v1/profile/addresses/:addressId` | `AuthGuard` + `profile.update` | Update owned address (cross-user access returns `404`) |
| `POST` | `/api/v1/profile/addresses/:addressId/default` | `AuthGuard` + `profile.update` | Atomically promote owned address as default |
| `DELETE` | `/api/v1/profile/addresses/:addressId` | `AuthGuard` + `profile.update` | Delete owned address and auto-promote fallback default if needed |

## Phase 7 Endpoints — Seller Registration & Verification

| Method | Path | Guard / Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/sellers/applications` | `@PortalScope('marketplace')` + `AuthGuard` + `PoliciesGuard` | List seller onboarding applications owned by authenticated user |
| `POST` | `/api/v1/sellers/applications` | `@PortalScope('marketplace')` + `AuthGuard` + `PoliciesGuard` | Create draft seller verification application |
| `PATCH` | `/api/v1/sellers/applications/:applicationId` | `@PortalScope('marketplace')` + `AuthGuard` + `PoliciesGuard` | Update own `DRAFT` or `MORE_INFO_REQUIRED` application |
| `POST` | `/api/v1/sellers/applications/:applicationId/documents` | `@PortalScope('marketplace')` + `AuthGuard` + `PoliciesGuard` | Attach private KYC document metadata (`privateAssetKey` key pattern; blocks public URLs) |
| `DELETE` | `/api/v1/sellers/applications/:applicationId/documents/:documentId` | `@PortalScope('marketplace')` + `AuthGuard` + `PoliciesGuard` | Remove KYC document from own draft/more-info application |
| `POST` | `/api/v1/sellers/applications/:applicationId/submit` | `@PortalScope('marketplace')` + `AuthGuard` + `PoliciesGuard` | Submit application with ≥1 KYC document for admin verification |
| `GET` | `/api/v1/admin/seller-applications` | `@PortalScope('admin')` + `sellers.verify` | List paginated admin seller verification queue (`status` filter supported) |
| `GET` | `/api/v1/admin/seller-applications/:applicationId` | `@PortalScope('admin')` + `sellers.verify` | Inspect seller application details, KYC metadata & verification history |
| `POST` | `/api/v1/admin/seller-applications/:applicationId/review` | `@PortalScope('admin')` + `sellers.verify` | Execute audited decision (`START_REVIEW`, `REQUEST_MORE_INFO`, `APPROVE`, `REJECT`, `SUSPEND`, `REINSTATE`); `APPROVE` activates `Business` and assigns business-scoped `SELLER_OWNER` role |

## Phase 8 Endpoints — Shops & Restaurants Business Management

| Method | Path | Guard / Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/businesses/shops` | Public | List verified (`APPROVED` + `isPubliclyActive`) and published retail/wholesale shops (`city`, `region`, `supportsWholesale`, `search`) |
| `GET` | `/api/v1/businesses/shops/:slug` | Public | Fetch a single verified and published shop storefront by slug (`404` if unpublished or ineligible) |
| `GET` | `/api/v1/businesses/restaurants` | Public | List verified and published restaurants (`city`, `region`, `cuisineType`, `acceptingOrders`, `search`) |
| `GET` | `/api/v1/businesses/restaurants/:slug` | Public | Fetch a single verified and published restaurant storefront by slug (`404` if unpublished or ineligible) |
| `GET` | `/api/v1/seller/businesses` | `@PortalScope('marketplace')` + `shops.manage` | List businesses owned or business-scoped for the authenticated seller |
| `GET` | `/api/v1/seller/businesses/:businessId` | `@PortalScope('marketplace')` + `shops.manage` | Fetch owned business detail with `shopProfile` and `restaurantProfile` |
| `PUT` | `/api/v1/seller/businesses/:businessId/shop` | `@PortalScope('marketplace')` + `shops.manage` | Upsert Shop profile (`businessType` & verification eligibility enforced before `isPublished: true`) |
| `PUT` | `/api/v1/seller/businesses/:businessId/restaurant` | `@PortalScope('marketplace')` + `shops.manage` | Upsert Restaurant profile (`cuisineType`, prep time, channels, verification eligibility enforced) |
| `GET` | `/api/v1/admin/businesses` | `@PortalScope('admin')` + `sellers.verify` | List seller businesses and public visibility states (`verificationStatus`, `isPubliclyActive`, `search`) |
| `PATCH` | `/api/v1/admin/businesses/:businessId/visibility` | `@PortalScope('admin')` + `sellers.verify` | Toggle `isPubliclyActive` (automatically unpublishes `shopProfile`/`restaurantProfile` when disabled and records immutable `AuditLog`) |

## Phase 9 Endpoints — Cloudinary Media Infrastructure

| Method | Path | Guard / Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/media/config-status` | `AuthGuard` + `PoliciesGuard` | Cloudinary configuration readiness and per-purpose file-size limits |
| `POST` | `/api/v1/media/upload-signature` | `AuthGuard` + `PoliciesGuard` | Signed direct-upload payload with access-mode (`PUBLIC`/`AUTHENTICATED`), purpose and MIME policy |
| `POST` | `/api/v1/media/:assetId/confirm` | `AuthGuard` + `PoliciesGuard` | Verify Cloudinary upload signature and activate `MediaAsset` metadata (`PENDING` → `READY`) |
| `GET` | `/api/v1/media` | `AuthGuard` + `PoliciesGuard` | List media assets owned by the authenticated account |
| `GET` | `/api/v1/media/:assetId/access-url` | `AuthGuard` + `PoliciesGuard` | Public CDN URL or short-lived signed private URL (KYC/chat); ownership enforced |
| `DELETE` | `/api/v1/media/:assetId` | `AuthGuard` + `PoliciesGuard` | Soft-delete an unattached media asset and queue Cloudinary cleanup (`{ deleted, queuedCleanup }`) |

## Phase 10 Endpoints — Catalog (Categories, Brands & Products)

### Public catalog (buyer discovery)

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/catalog/categories` | Public | List active categories (`search`, `parentId`, `page`, `limit`) |
| `GET` | `/api/v1/catalog/categories/:slug` | Public | Fetch an active category with `parent` and `children` navigation |
| `GET` | `/api/v1/catalog/brands` | Public | List active brands (`search`, pagination) |
| `GET` | `/api/v1/catalog/products` | Public | Search and filter published products (`category`, `brand`, `search`, `channel`, `minPrice`, `maxPrice`, `featured`, `minRating`, `inStock`, `sponsored`, `sortBy`, `sortOrder`, pagination) |
| `GET` | `/api/v1/catalog/products/:slug` | Public | Fetch a single published product with variants, attributes, images and pricing tiers |
| `GET` | `/api/v1/catalog/search/suggestions` | Public | Typeahead suggestions across published products, categories and brands (`q`, `limit` 1–20, default 8) |

### Seller catalog (`@PortalScope('marketplace')` + `products.write`)

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/seller/products` | List products belonging to the authenticated seller's business scopes (`status`, `search`, `categoryId`, pagination) |
| `GET` | `/api/v1/seller/products/:productId` | Fetch a seller-owned product with variants, attributes, images and moderation state |
| `POST` | `/api/v1/seller/products` | Create a product draft for a seller-owned business (variants, attributes, images, pricing) |
| `PATCH` | `/api/v1/seller/products/:productId` | Update a seller-owned product draft or listing |
| `PATCH` | `/api/v1/seller/products/:productId/status` | Advance workflow status (`PENDING_REVIEW`, `PUBLISHED`, `PAUSED`, `ARCHIVED`) with transition guards |
| `PATCH` | `/api/v1/seller/products/:productId/inventory` | Adjust `stockQty` / `lowStockThreshold` with reservation safeguards |
| `DELETE` | `/api/v1/seller/products/:productId` | Delete an owned draft or archived product |

### Admin catalog (`@PortalScope('admin')`)

| Method | Path | Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/admin/catalog/products` | `products.moderate` | List all products with moderation filters |
| `GET` | `/api/v1/admin/catalog/products/:productId` | `products.moderate` | Fetch any product with full detail for moderation review |
| `PATCH` | `/api/v1/admin/catalog/products/:productId/moderate` | `products.moderate` | Approve or reject a submitted product with an audit trail |
| `PATCH` | `/api/v1/admin/catalog/products/:productId/status` | `products.moderate` | Force a product status (publish, pause, archive) with an audit trail |
| `GET` | `/api/v1/admin/catalog/categories` | `categories.manage` | List all categories including inactive ones |
| `POST` | `/api/v1/admin/catalog/categories` | `categories.manage` | Create a bilingual category (hierarchy cycle safeguards) |
| `PATCH` | `/api/v1/admin/catalog/categories/:categoryId` | `categories.manage` | Update a category (prevents hierarchy cycles) |
| `DELETE` | `/api/v1/admin/catalog/categories/:categoryId` | `categories.manage` | Delete an unused category (no children or products) |
| `GET` | `/api/v1/admin/catalog/brands` | `brands.manage` | List all brands including inactive ones |
| `POST` | `/api/v1/admin/catalog/brands` | `brands.manage` | Create a brand catalog entry |
| `PATCH` | `/api/v1/admin/catalog/brands/:brandId` | `brands.manage` | Update a brand catalog entry |
| `DELETE` | `/api/v1/admin/catalog/brands/:brandId` | `brands.manage` | Delete an unused brand (no referencing products) |

## Phase 11 Endpoints — Wholesale & Retail Engine

All prices, MOQ rules and bulk discounts are computed **server-side**; clients never send derived totals.

### Public wholesale (buyer discovery, no auth)

| Method | Path | Access | Description |
|---|---|---|---|
| `POST` | `/api/v1/wholesale/products/:productId/quote` | Public | Server-authoritative quote for a `channel` + `quantity`: `unitPrice`, `subtotal`, `bulkDiscountPercent`, `minOrderQty`, `availableQty`, `inStock` and the full `tierTable` |
| `GET` | `/api/v1/wholesale/suppliers` | Public | Browse verified suppliers (`channel`, `region`, `city`, `search`, pagination) |
| `GET` | `/api/v1/wholesale/suppliers/:slug` | Public | Fetch a verified supplier storefront profile (channel capabilities, contact) |
| `GET` | `/api/v1/wholesale/suppliers/:slug/products` | Public | List a supplier's published products (`channel`, pagination) |

### Buyer RFQ (`@PortalScope('marketplace')`)

| Method | Path | Permission | Description |
|---|---|---|---|
| `POST` | `/api/v1/buyer/rfqs` | `quotes.request` | Raise a bulk request for quotation with a supplier (product, quantity, optional `targetUnitPrice`, `message`, `expiresInDays`) |
| `GET` | `/api/v1/buyer/rfqs` | `quotes.read` | List the authenticated buyer's quotation requests (`status`, pagination) |
| `GET` | `/api/v1/buyer/rfqs/:rfqId` | `quotes.read` | Fetch a buyer RFQ with its supplier quotations (buyer-scoped, IDOR-safe) |
| `PATCH` | `/api/v1/buyer/rfqs/:rfqId/status` | `quotes.request` | Cancel or decline an owned RFQ |
| `PATCH` | `/api/v1/buyer/quotations/:quotationId/status` | `quotes.read` | Accept or decline a supplier quotation on an owned RFQ |

### Seller quotations (`@PortalScope('marketplace')`)

| Method | Path | Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/seller/rfqs` | `quotes.read` | List RFQs received by the authenticated seller's business scopes (`status`, pagination) |
| `GET` | `/api/v1/seller/rfqs/:rfqId` | `quotes.read` | Fetch a received RFQ (supplier view, business-scoped) |
| `POST` | `/api/v1/seller/rfqs/:rfqId/quotations` | `quotes.respond` | Respond to a received RFQ with a supplier quotation (price, quantity, validity) |
| `PATCH` | `/api/v1/seller/quotations/:quotationId/status` | `quotes.respond` | Withdraw a pending supplier quotation |

## Phase 12 Endpoints — Search and Discovery

Buyer-facing discovery stays **public** and is hard-gated to `status: PUBLISHED` products that belong to a business with `verificationStatus: APPROVED` and `isPubliclyActive: true`. Search uses PostgreSQL trigram (`pg_trgm`) GIN indexes with case-insensitive matching. Sponsored placements are injected through a provider hook and always return a `sponsored` flag on every product summary.

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/catalog/products` | Public | Extended discovery filters: `minRating` (0–5), `inStock` (boolean), `sponsored` (boolean) alongside `category`, `brand`, `search`, `channel`, `minPrice`, `maxPrice`, `featured`, `sortBy`, `sortOrder`, pagination. Every item carries `sponsored` |
| `GET` | `/api/v1/catalog/search/suggestions` | Public | Typeahead suggestions across published products, categories and brands (`q`, `limit` 1–20, default 8) |
| `GET` | `/api/v1/catalog/search/facets` | Public | Discovery facet counts for the applied, publicly-eligible filter set: `total`, `categories` (`slug`, `nameEn`, `nameSo`, `count`), `brands` (`slug`, `name`, `count`), `channels` (`retail`/`wholesale`), `availability` (`inStock`/`outOfStock`) and `priceRange` (`min`/`max`) |

### Sponsored labeling

- `SponsoredPlacementProvider` is an injectable, DI-token (`SPONSORED_PLACEMENT_PROVIDER`) hook that returns sponsored product ids for a query. The default implementation returns `[]`, so **no fabricated placements are ever injected**; real ad campaigns are owned by Phase 22.
- Results consumed from `/catalog/products` always expose a boolean `sponsored` field (and web/mobile render a bilingual `Sponsored` / `Xayeysiis` badge) so paid placement is clearly labeled, per PRD §6.9 and §6.11.

## Phase 13 Endpoints — Wishlist & Cart

Cart and wishlist are per-user, `@PortalScope('marketplace')` resources. Every route requires authentication and an owner-scoped permission (`cart.manage` / `wishlist.manage`) so a user can only read or mutate their own rows. **Pricing is server-authoritative**: the cart response recomputes unit price, MOQ, bulk tier discounts, availability and stock server-side via `PricingEngine.buildQuote()`; clients never send prices or totals.

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/cart` | `cart.manage` | Returns the caller's cart as `CartDto` — items grouped by seller (`groups[].items[]`) with server-computed `unitPrice`, `lineTotal`, `currency`, plus per-line `issues[]` (`PRODUCT_UNAVAILABLE`, `CHANNEL_NOT_SUPPORTED`, `MOQ_NOT_MET`, `INSUFFICIENT_STOCK`, `PRICE_NOT_AVAILABLE`) and a cart-level `hasIssues` flag |
| `POST` | `/api/v1/cart/items` | `cart.manage` | Add a product (optional `variantId`, `channel` `RETAIL`/`WHOLESALE`, `quantity`, default `1`). Idempotent per `(cart, product, variant, channel)`; returns the refreshed `CartDto` |
| `PATCH` | `/api/v1/cart/items/:itemId` | `cart.manage` | Update an owned line item's `quantity` (and/or `channel`); returns the refreshed `CartDto` |
| `DELETE` | `/api/v1/cart/items/:itemId` | `cart.manage` | Remove an owned line item; returns the refreshed `CartDto` |
| `DELETE` | `/api/v1/cart` | `cart.manage` | Clear the caller's entire cart; returns the empty `CartDto` |
| `GET` | `/api/v1/wishlist` | `wishlist.manage` | Returns the caller's wishlist as `WishlistDto` (items with product summary, variant, price, `inStock`) |
| `POST` | `/api/v1/wishlist/items` | `wishlist.manage` | Add a product (optional `variantId`) to the wishlist. Idempotent per `(wishlist, product, variant)`; returns the refreshed `WishlistDto` |
| `DELETE` | `/api/v1/wishlist/items/:itemId` | `wishlist.manage` | Remove an owned wishlist item (also used by the client "Move to Cart" flow after `POST /cart/items`); returns the refreshed `WishlistDto` |

## Phase 14 Endpoints — Checkout & Order Management

Checkout turns the caller's **server-authoritative cart** into one `Order` per seller (multi-seller carts produce seller-grouped orders). Order writes are CASL-scoped: buyers create/read/cancel their **own** orders (`buyerId`), sellers fulfil orders for businesses they **own** (`businessScopes`), and admins intervene on **any** order (`orders.manage_all`) with an `AuditLog` entry recorded for every transition. Totals are always recomputed server-side from `PricingEngine.buildQuote()` with immutable line/item snapshots — clients never send prices, discounts or totals.

Lifecycle: `PENDING_PAYMENT → PAYMENT_PROCESSING → PAID → CONFIRMED → PROCESSING → READY_FOR_DELIVERY → SHIPPED → DELIVERED → COMPLETED`, with `CANCELLATION_REQUESTED`, `CANCELLED`, `REFUND_PENDING`, `REFUNDED` and `DISPUTED` side states. Each order exposes its `allowedTransitions[]` so clients only ever offer legal next states.

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/orders/checkout` | `orders.create` | Create seller-grouped orders from the caller's cart (optional `deliveryAddressId`, `note`). Re-prices every line, blocks with `400 CART_HAS_ISSUES` on unresolved cart issues, snapshots items/address, writes an `OrderEvent` per order and empties the cart in one transaction. Returns `CheckoutResultDto` (`orders[]`) |
| `GET` | `/api/v1/orders` | `orders.read` | List the authenticated buyer's orders as `OrderSummaryDto` (`status`, `allowedTransitions`, totals, `itemCount`); filter by `status`, paginate |
| `GET` | `/api/v1/orders/:orderId` | `orders.read` | Fetch an owned `OrderDto` with line items, delivery-address snapshot, note and event timeline |
| `POST` | `/api/v1/orders/:orderId/cancel` | `orders.create` | Cancel an owned order directly (pre-fulfilment) or raise a `CANCELLATION_REQUESTED`; optional `reason` |
| `POST` | `/api/v1/orders/:orderId/confirm-delivery` | `orders.create` | Buyer confirms receipt (`DELIVERED → COMPLETED`) |
| `GET` | `/api/v1/seller/orders` | `orders.read` | List orders received by the authenticated seller's owned businesses (CASL business scope) |
| `GET` | `/api/v1/seller/orders/:orderId` | `orders.read` | Fetch a received order for fulfilment (owner business only) |
| `PATCH` | `/api/v1/seller/orders/:orderId/status` | `orders.fulfill` | Advance a received order along the fulfilment lifecycle (e.g. `CONFIRMED`, `PROCESSING`, `READY_FOR_DELIVERY`, `SHIPPED`, `DELIVERED`); optional `note` |
| `GET` | `/api/v1/admin/orders` | `orders.read` | List all marketplace orders (Admin Portal) with the same filters |
| `GET` | `/api/v1/admin/orders/:orderId` | `orders.read` | Inspect any order with items, snapshots and event history |
| `PATCH` | `/api/v1/admin/orders/:orderId/status` | `orders.manage_all` | Force a status transition for support intervention; every change writes an `AuditLog` (`ORDER_STATUS_CHANGED`) with actor, IP and correlation id |

## Phase 15 Endpoints — Payments (WaafiPay + Escrow)

Payments are wired to the **WaafiPay** rail (`SUPPORTED_PROVIDERS = ['WAAFIPAY']`). The charge amount is always recomputed from the **persisted order total** — a client can never influence what is charged. A provider "accepted" outcome leaves the payment `PENDING`; **success is only ever applied from a signature-verified webhook or an authorized admin reconciliation**. Settlement places the funds in **escrow** (`escrowStatus = HELD`). Buyers may only initiate/read their own order's payment; **every state-changing financial action (reconcile, refund, release-escrow) is Admin-Portal-only**. See [`PAYMENT_INTEGRATIONS.md`](./PAYMENT_INTEGRATIONS.md).

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/payments/orders/:orderId/initiate` | `orders.create` | Initiate (or resume) the WaafiPay charge for an **owned** order (optional `provider` default `WAAFIPAY`, `payerNumber`). Idempotent for `PENDING`/`SUCCEEDED`; `ORDER_NOT_PAYABLE` / `INVALID_PAYMENT_AMOUNT` / `PROVIDER_NOT_SUPPORTED` on error. Returns `PaymentDto` |
| `GET` | `/api/v1/payments/orders/:orderId` | `orders.read` | Fetch the payment attached to an owned order (`PaymentDto`); `404 PAYMENT_NOT_FOUND` before initiation |
| `POST` | `/api/v1/payments/webhooks/:provider` | Signature | Signature-verified, idempotent provider callback (**no session auth**). Duplicate/replayed deliveries return `DUPLICATE_IGNORED`; invalid signatures and amount mismatches are recorded and audited without applying settlement |
| `GET` | `/api/v1/admin/payments` | `payments.read` | List all platform payments (Admin Portal); filter by `status`, `provider`, `orderId`; paginated `PaymentSummaryDto` |
| `GET` | `/api/v1/admin/payments/:paymentId` | `payments.read` | Inspect a payment with attempts and webhook history (`PaymentDto`) |
| `POST` | `/api/v1/admin/payments/:paymentId/reconcile` | `payments.reconcile` | Reconcile a payment against the provider settlement (body `status`, optional `note`); the only manual path that can settle a payment. Audited `PAYMENT_RECONCILED` |
| `POST` | `/api/v1/admin/payments/:paymentId/refund` | `payments.manage` | Refund a settled payment in full or in part (optional `amount`, `reason`); bounded to the remaining capture. Audited `PAYMENT_REFUNDED` |
| `POST` | `/api/v1/admin/payments/:paymentId/release-escrow` | `payments.manage` | Release held escrow funds for a settled payment (optional `note`); requires `escrowStatus = HELD`. Audited `PAYMENT_ESCROW_RELEASED` |
