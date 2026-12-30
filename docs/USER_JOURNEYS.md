# DUKAAMO — User Journeys

**Phase:** 0 — Product Discovery and Architecture  
**Status:** Baseline journeys for product + QA  
**Last updated:** 2026-03-16

Journeys map to UI references in `assets/ui-references/` and to end-to-end verification in Phase 32.

---

## 1. Customer — registration to first purchase (retail)

| Step | Actor | System behavior | Primary UI |
|---|---|---|---|
| 1 | Guest opens app/web | Serves homepage (hero, trust bar, categories, deals) | Customer web / Mobile home |
| 2 | Registers | Creates user; starts phone/email verification | Auth screens |
| 3 | Verifies OTP | Marks channel verified; issues session | Auth |
| 4 | Searches / browses category | Returns published products only | Search / Categories |
| 5 | Opens product detail | Server pricing, stock, seller info | PDP |
| 6 | Adds to cart | Validates price/stock; persists cart | Cart |
| 7 | Checkout | Address → payment → review; server totals | Checkout (3-step) |
| 8 | Pays via WaafiPay / EVC / ZAAD / bank | Payment intent + provider flow | Payment |
| 9 | Provider webhook confirms | Order paid; ledger hold; seller notified | Order confirmation |
| 10 | Tracks order | Authorized status timeline | Track order |
| 11 | Confirms delivery / window elapses | Settlement eligibility begins | Orders |
| 12 | Writes review | Verified-purchase enforced | Reviews |

**Failure paths:** invalid OTP, out-of-stock, payment pending/failed, address missing, unauthorized order access.

---

## 2. Customer — wholesale purchase / RFQ

1. Enter Wholesale marketplace.
2. Open supplier/product with MOQ and tier table.
3. Select quantity → server returns tier unit price.
4. Either:
   - Add to bulk cart and checkout, or
   - Submit RFQ → receive quotation → accept before expiry → order.
5. Pay → fulfill → settle under same ledger rules.

**Guards:** MOQ bypass blocked; expired quotation rejected; negotiated prices time-bound.

---

## 3. Customer — restaurant / food order

1. Discover restaurant (directory, search, sponsored).
2. View menu categories and availability.
3. Add items respecting availability windows.
4. Checkout with delivery rules for food where configured.
5. Track preparation/delivery statuses.
6. Review restaurant after eligible completion.

---

## 4. Customer — chat, returns, disputes

1. From product/order, start conversation with seller.
2. Exchange messages/attachments (authorized participants only).
3. If issue: open return/refund/dispute with evidence.
4. Funds remain held while dispute hold active.
5. Support/Admin resolves; ledger compensating entries as needed.

---

## 5. Seller — onboard to first payout

| Step | Behavior | UI |
|---|---|---|
| Register as seller | Creates identity + draft application | Marketplace web `/seller` and mobile Seller Center |
| Submit business + documents | Private Cloudinary uploads; status Submitted | Onboarding wizard |
| Admin verifies | Approve / reject / more info (audited) | Admin verification |
| Create shop / restaurant | Profile, logo, banner, hours | Seller Center |
| Create products / menu | Draft → pending review → published | Products |
| Receive order | Notification + order detail | Orders |
| Fulfill + ship | Status transitions logged | Fulfillment |
| Earnings update | Pending → available after settlement rules | Wallet |
| Request withdrawal | Atomic reserve; Finance reviews | Withdrawals |
| Payout completes | Ledger settled; seller notified | Wallet history |

**Guards:** unverified sellers cannot publish publicly; sellers cannot approve own withdrawals; no cross-seller data.

---

## 6. Seller staff

1. Owner invites staff with limited permissions.
2. Staff logs into Seller Center.
3. Allowed actions only (e.g., orders.read, products.update).
4. Activity attributable in audit logs.

---

## 7. Super Admin — platform operations

Secure login (MFA) on **independent** `admin-web`:

1. Review dashboard KPIs (users, orders, revenue).
2. Verify sellers / restaurants.
3. Moderate products.
4. Monitor payments & reconciliation.
5. Manage escrow/settlement holds.
6. Configure commissions (effective dating).
7. Approve/reject withdrawals.
8. Create/approve advertising campaigns and placements.
9. Moderate reviews; handle disputes/support.
10. Manage roles/permissions/staff; inspect audit logs.
11. Update platform settings.

**Guards:** no public registration; least privilege across Finance vs Marketing vs Support; sensitive actions audited.

---

## 8. Marketing Admin — advertising journey

1. Select advertiser business already on DUKAAMO.
2. Configure campaign type, creatives, placements, schedule, budget.
3. Approve and activate.
4. Customer surfaces show Sponsored / Xayeysiis labels.
5. Impressions/clicks recorded; reports show real metrics only.

---

## 9. Cross-cutting journey qualities

Every authenticated journey must include:

- Loading skeletons (not spinner-only where references show content structure).
- Empty states (empty cart, no orders, no messages).
- Validation errors and recoverable API errors.
- Localization toggle SO | EN.
- Permission-denied handling without data leakage.

---

## 10. Journey coverage matrix (phase mapping)

| Journey | Earliest functional phases |
|---|---|
| Auth & profiles | 4–6 |
| Seller verification | 7–8 |
| Catalog & media | 9–11 |
| Search/cart/checkout | 12–14 |
| Payments → ledger → wallet | 15–18 |
| Delivery | 19 |
| Chat/reviews | 20–21 |
| Ads/promos/notifications | 22–24 |
| Support/analytics/staff/admin completion | 25–28 |
| Hardening & production | 30–32 |

---

## 11. Acceptance for this document

- [x] Customer, seller, restaurant, wholesale, and admin journeys defined
- [x] Failure/guard conditions called out
- [x] Mapped to UI surfaces and later phases

---

**DUKAAMO — Your Market. Your Choice.**
