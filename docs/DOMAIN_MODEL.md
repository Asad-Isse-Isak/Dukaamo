# DUKAAMO — Domain Model

**Phase:** 0 — Product Discovery and Architecture  
**Status:** Conceptual domain inventory (not Prisma schema yet)  
**Last updated:** 2026-03-16

This document defines bounded contexts, core entities, relationships, and invariants. Phase 3 will translate this into PostgreSQL + Prisma without unnecessary duplication.

---

## 1. Bounded contexts

| Context | Owns | Key consumers |
|---|---|---|
| Identity & Access | Users, sessions, MFA, verification codes | All apps |
| RBAC | Roles, permissions, abilities | All apps |
| Business | Seller applications, businesses, shops, restaurants, staff | Seller, Admin, public discovery |
| Catalog | Categories, brands, products, variants, inventory | Customer, Seller, Admin |
| Wholesale | Pricing tiers, MOQ, RFQ, quotations | Customer, Seller |
| Commerce | Cart, wishlist, orders, shipments | Customer, Seller, Admin |
| Payments | Payment intents, attempts, webhooks | Customer, Admin, Finance |
| Ledger & Settlement | Accounts, journals, escrow states | Finance, Seller wallet |
| Commissions | Rules and applied commission facts | Finance, Seller |
| Wallet & Payouts | Balances, withdrawals, payouts | Seller, Finance Admin |
| Delivery | Zones, methods, delivery records | Customer, Seller, Admin |
| Messaging | Conversations, messages, attachments | Customer, Seller |
| Trust | Reviews, reports, moderation | Customer, Seller, Admin |
| Growth | Ads, campaigns, coupons, promotions | Admin, Customer surfaces |
| Support | Tickets, disputes, evidence | Customer, Seller, Support Admin |
| Platform | Settings, flags, audit, jobs | Admin, system |

---

## 2. Identity & RBAC

### Entities

- **User** — account root (`id`, phone/email, password hash, status, locale, MFA flags).
- **Session** — refresh token family, device metadata, revocation.
- **VerificationChallenge** — OTP/email tokens with expiry and attempt limits.
- **SecurityEvent** — login failures, MFA challenges, suspicious activity.
- **Role** — named role (system or custom).
- **Permission** — `resource.action` string (e.g., `withdrawals.approve`).
- **UserRole** / **RolePermission** — assignments.
- **AbilityPolicy** (logical) — CASL rules derived from roles + ownership.

### Invariants

- Passwords never stored plaintext.
- Admin accounts are provisioned; no public admin signup.
- Suspended users cannot obtain new privileged sessions.
- Permission checks are backend-enforced; frontend is advisory.

---

## 3. Business, shops, restaurants

### Entities

- **SellerApplication** — onboarding packet + verification status.
- **BusinessDocument** — Cloudinary private resource + document type + review state.
- **Business** — approved commercial entity linked to owner User.
- **Shop** — retail/wholesale storefront profile (logo, banner, hours, location, policies).
- **Restaurant** — food business profile (menu ownership, hours, location).
- **StaffMember** — seller staff invitation, role, permissions scoped to Business.

### Verification statuses

`DRAFT | SUBMITTED | UNDER_REVIEW | MORE_INFO_REQUIRED | APPROVED | REJECTED | SUSPENDED`

### Invariants

- Public publish requires approved verification (and product moderation where applicable).
- Staff permissions cannot exceed owner-granted scope.
- Cross-business access forbidden without explicit platform admin permission.

---

## 4. Catalog

### Entities

- **Category** (tree), **Brand**
- **Product** — title, description, channel flags (retail/wholesale/food), status, shop/restaurant ownership
- **ProductVariant** — SKU, attributes, price fields
- **ProductImage** — Cloudinary refs + sort order
- **ProductAttribute** / attribute definitions
- **Inventory** — on-hand, reserved, safety stock
- **PricingTier** — wholesale quantity bands
- **ProductModerationAction** — approve/reject history

### Product statuses

`DRAFT | PENDING_REVIEW | APPROVED | PUBLISHED | REJECTED | PAUSED | OUT_OF_STOCK | ARCHIVED`

### Invariants

- Stock decrement/reservation is transactional.
- Client-supplied prices ignored; server loads authoritative pricing.
- Unpublished/rejected products excluded from public search.

---

## 5. Wholesale

### Entities

- **WholesaleOffer** (may be modeled on Product + PricingTier)
- **RfqRequest** — customer RFQ for product/supplier
- **RfqQuotation** — supplier response, price, expiry, terms
- **NegotiatedPrice** (optional, where permitted) — time-bound agreed unit price

### Invariants

- MOQ enforced at cart and checkout.
- Tier price selected by quantity using server rules.
- Expired quotations cannot create orders.

---

## 6. Commerce

### Entities

- **Cart** / **CartItem**
- **Wishlist** / **WishlistItem**
- **Order** — buyer, status, totals snapshot, payment/settlement links
- **OrderItem** — product/variant snapshot, unit price, qty, seller/business id
- **OrderEvent** — append-only status transition log
- **Shipment** / **DeliveryRecord**

### Order statuses (controlled transitions)

`PENDING_PAYMENT → PAYMENT_PROCESSING → PAID → CONFIRMED → PROCESSING → READY_FOR_DELIVERY → SHIPPED → DELIVERED → COMPLETED`

Also: `CANCELLATION_REQUESTED | CANCELLED | REFUND_PENDING | REFUNDED | DISPUTED`

### Multi-seller rule

Checkout may create **seller-grouped sub-orders** (or equivalent Order + seller partitions) so fulfillment, shipping, commission, and refunds remain correctly owned.

### Invariants

- Totals recalculated server-side from catalog + promotions + shipping.
- Only allowed transitions; every transition authorized + logged.
- Snapshots preserve historical price/title even if catalog changes.

---

## 7. Payments

### Entities

- **Payment** — order linkage, provider, amount, currency, status
- **PaymentAttempt** — each try
- **PaymentWebhookEvent** — raw payload metadata, signature validity, processing state, idempotency key

### Invariants

- Paid confirmation requires verified provider event or authorized reconciliation.
- Duplicate webhooks are idempotent no-ops after first success.
- Frontend “success” screens never alone mark orders paid.

---

## 8. Ledger, escrow accounting, commissions

### Entities

- **LedgerAccount** — account types (clearing, escrow liability, seller payable, commissions, fees, refunds, withdrawals, adjustments)
- **LedgerTransaction** — journal header (reference type/id, idempotency key)
- **LedgerEntry** — debit/credit lines (must balance)
- **EscrowRecord** / payment-protection hold — state machine for hold → eligible → settled/refunded/disputed
- **CommissionRule** — scope + rate + effectiveFrom/effectiveTo
- **CommissionTransaction** — applied commission fact for an order/settlement

### Invariants

- Σ debits = Σ credits per journal.
- Historical journals immutable.
- Commission for completed settlements remains auditable even if rules later change.
- Dispute hold blocks settlement release.

---

## 9. Wallet & withdrawals

### Entities

- **SellerWallet** (logical balance views derived from ledger + explicit reservations)
- **Withdrawal** — request amount, status, payout method snapshot
- **Payout** — execution record / manual settlement evidence

### Withdrawal statuses

`PENDING | UNDER_REVIEW | APPROVED | REJECTED | PROCESSING | COMPLETED | FAILED | CANCELLED`

### Invariants

- Available balance validated atomically; amount reserved on request.
- Sellers cannot approve own withdrawals.
- No double settlement; failed payouts release reservations via compensating entries.

---

## 10. Delivery

### Entities

- **DeliveryZone**, **DeliveryMethod**, **ShippingRate**
- **Shipment** — carrier/manual method, tracking number, status
- **DeliveryConfirmation** — who/when/evidence

### Invariants

- Delivery confirmation (or configured timeout policy) gates dispute window / settlement eligibility.
- No fabricated realtime carrier tracking without integration.

---

## 11. Messaging, notifications, support

### Messaging

- **Conversation**, **ConversationParticipant**, **Message**, **MessageAttachment**

Invariants: only participants (or explicitly authorized support escalation) can read; attachments access-controlled.

### Notifications

- **Notification**, **NotificationPreference**, **NotificationDelivery**

### Support / disputes

- **SupportTicket**, **Dispute**, **DisputeEvidence**, **DisputeEvent**

Dispute statuses: `OPEN | UNDER_REVIEW | AWAITING_EVIDENCE | ESCALATED | RESOLVED | REJECTED | CLOSED`

---

## 12. Trust (reviews)

### Entities

- **Review**, **ReviewImage**, **ReviewReport**, **SellerReviewResponse**, **ModerationAction**

### Invariants

- Verified-purchase reviews only for eligible completed orders.
- Duplicate reviews blocked per policy.
- Sellers may respond but not edit customer content.

---

## 13. Marketing (ads & promotions)

### Advertising

- **Advertiser** (business linkage)
- **Campaign**, **CampaignCreative**, **CampaignPlacement**
- **AdImpression**, **AdClick** (and conversion events where measurable)

Labels: “Sponsored” / “Xayeysiis” required on customer surfaces.

### Promotions

- **Coupon**, **Promotion**, **PromotionRedemption**

Invariants: eligibility, limits, and discounts validated server-side; no charging ads until commercial/payment status verified.

---

## 14. Platform & audit

- **AuditLog** — actor, action, resource, before/after, IP/device, correlation id
- **PlatformSetting**, **FeatureFlag**
- **BackgroundJobRecord** — operational visibility for critical jobs

---

## 15. Relationship sketch (simplified)

```text
User ── owns ──► Business ── has ──► Shop / Restaurant
                     │
                     ├── Product ── Variant ── Inventory / PricingTier
                     ├── StaffMember
                     └── Wallet / Withdrawals

User ── Cart / Wishlist / Orders ── OrderItems ──► ProductVariant
Order ── Payment ──► LedgerTransaction ── LedgerEntries
Order ── Shipment / DeliveryRecord
Order ── Review / Dispute / Conversation (optional links)
Campaign ── Placement ── Impressions/Clicks
```

---

## 16. Modeling guidance for Phase 3

- Prefer explicit FKs and uniqueness (`providerEventId`, `refreshTokenHash`, `sku+businessId`).
- Money as integer minor units **or** `NUMERIC(19,4)` with consistent currency codes — pick one standard in Prisma schema and stick to it (recommend integer cents for USD MVP).
- Soft-delete only where legally/operationally required; never hard-delete financial history.
- Index foreign keys, status fields, and search vectors used in discovery.

---

## 17. Acceptance for this document

- [x] Domain boundaries defined
- [x] Core entities inventoried without forcing duplicate models
- [x] Critical financial and ownership invariants stated
- [x] Ready for Prisma translation in Phase 3

---

**DUKAAMO — Your Market. Your Choice.**
