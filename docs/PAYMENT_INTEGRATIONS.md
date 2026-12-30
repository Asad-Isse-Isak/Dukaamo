# DUKAAMO — Payment Integrations

**Phase:** 15 — Payment Gateway Integrations
**Backend Source:** `apps/api/src/payments/` (`payments.controller.ts`, `payments.service.ts`, `waafipay.adapter.ts`, `payments.module.ts`, `dto/payments.dto.ts`)
**Migration:** `0013_payments`
**Providers wired in this phase:** **WaafiPay** (`WAAFIPAY`) — the only provider with a live adapter.

---

## 1. Scope & owner constraints

Phase 15 wires a real payment rail (WaafiPay) to the Phase 14 order lifecycle and adds an **escrow** hold on settlement. Three owner-mandated constraints shape the design:

1. **Escrow only** — a settled payment places the captured funds in escrow (`escrowStatus = HELD`); releasing escrow is a deliberate, audited admin action.
2. **Only admins can manage payments** — buyers can *initiate* a charge for their own order and *read* their own payment; every state-changing financial action (reconcile, refund, release-escrow) is gated to the Admin Portal behind `payments.reconcile` / `payments.manage`. Sellers have **no** payment-management surface.
3. **Use WaafiPay** — the WaafiPay adapter is the payment rail. `SUPPORTED_PROVIDERS = ['WAAFIPAY']`; any other provider value is rejected with `PROVIDER_NOT_SUPPORTED`.

---

## 2. Data model

Three tables (migration `0013_payments`):

| Table | Purpose |
|---|---|
| `payments` | One row per order (unique `orderId`). Holds `provider`, `status`, `escrowStatus`, `amount`, `refundedAmount`, `currency`, `idempotencyKey` (unique), `providerReference`, `providerTransactionId`, `payerReference`, and lifecycle timestamps (`paidAt`, `failedAt`, `cancelledAt`, `escrowHeldAt`, `escrowReleasedAt`, `refundedAt`, `reconciledByUserId`, `reconciledAt`). |
| `payment_attempts` | Every provider charge attempt (`provider`, `status`, `idempotencyKey`, `providerReference`, `errorCode`/`errorMessage`, request/response metadata). |
| `payment_webhook_events` | Raw inbound provider callbacks with a unique `idempotencyKey`, `signatureValid`, `processed`, `processingResult`, `paymentId`, `receivedAt`/`processedAt`. |

**Enums**

- `PaymentProvider`: `WAAFIPAY | EVC_PLUS | ZAAD | SAHAL | BANK_TRANSFER` (only `WAAFIPAY` is wired).
- `PaymentStatus`: `INITIATED | PENDING | SUCCEEDED | FAILED | CANCELLED | REFUNDED`.
- `EscrowStatus`: `NOT_HELD | HELD | RELEASED | REFUNDED`.

---

## 3. Provider adapter interface

All rails implement `PaymentProviderAdapter` (`waafipay.adapter.ts`):

```ts
interface PaymentProviderAdapter {
  readonly code: PaymentProvider;
  isConfigured(): boolean;
  initiateCharge(input: InitiateChargeInput): Promise<InitiateChargeResult>;
  verifyWebhook(signature: string | undefined, body: Record<string, unknown>): VerifiedWebhook;
}
```

`InitiateChargeResult.status` is only ever `'PENDING' | 'FAILED'` — an adapter can **never** return `SUCCEEDED`. Success is applied exclusively from a verified webhook or an authorized admin reconciliation.

### WaafiPay adapter (`WaafipayAdapter`, `code = WAAFIPAY`)

- **`isConfigured()`** — true only when `WAAFIPAY_MERCHANT_UID`, `WAAFIPAY_API_USER_ID`, and `WAAFIPAY_API_KEY` are all set.
- **Unconfigured behaviour** — `initiateCharge()` returns `{ status: 'PENDING', message: 'PROVIDER_NOT_CONFIGURED' }` and never fabricates a successful charge.
- **`initiateCharge()`** — POSTs the WaafiPay envelope (`schemaVersion 1.0`, `serviceName API_PURCHASE`, `paymentMethod MWALLET_ACCOUNT`, `payerInfo.accountNo`, `transactionInfo.referenceId/invoiceId/amount/currency`) to `WAAFIPAY_BASE_URL`. HTTP `ok` → `PENDING` (`AWAITING_PROVIDER_CONFIRMATION`); a network error → `FAILED` (`PROVIDER_UNREACHABLE`).
- **Signing** — `waafipaySignaturePayload(fields)` joins `eventType|providerEventId|providerReference|amount|currency|status` with `|`; `signWaafipayPayload(secret, payload)` is `HMAC-SHA256` hex. `verifyWebhook()` recomputes the expected signature and compares with `crypto.timingSafeEqual` (length-checked). When the secret or signature header is absent, `signatureValid = false`.
- **Status mapping** — `SUCCESS`/`PAID` → `SUCCEEDED`; `FAILURE`/`DECLINED` → `FAILED`; `CANCELED` → `CANCELLED`; `PROCESSING` → `PENDING`.

---

## 4. Payment flows

### 4.1 Buyer initiates a charge

`POST /api/v1/payments/orders/:orderId/initiate` (`orders.create`, `@PortalScope('marketplace')`)

- The **amount is recomputed from the persisted order total** (`order.totalAmount`) — the client cannot influence the charge.
- CASL check: the caller must own the order (`order.buyerId === buyerId`) and hold a scoped `create Payment` ability.
- Idempotent: an existing `PENDING` or `SUCCEEDED` payment is returned unchanged.
- Orders in `CANCELLED` / `REFUNDED` reject with `ORDER_NOT_PAYABLE`; a non-positive total rejects with `INVALID_PAYMENT_AMOUNT`.
- A `PaymentAttempt` is written and the adapter invoked; a `PENDING` outcome nudges the order `PENDING_PAYMENT → PAYMENT_PROCESSING` (best-effort — the payment record is authoritative).
- Writes an audit entry `PAYMENT_INITIATED`.

### 4.2 Provider webhook settles the payment

`POST /api/v1/payments/webhooks/:provider` (**no session auth** — authenticated by signature)

- The event is persisted first with a unique `idempotencyKey` — a provider `providerEventId` (`wh:provider:eventId`) or a SHA-256 **content hash** of the body. A replay/duplicate delivery hits a `P2002` unique violation and returns `{ result: 'DUPLICATE_IGNORED' }` (a no-op).
- Invalid signature → the event is recorded (`processingResult: 'SIGNATURE_INVALID'`), audited as `PAYMENT_WEBHOOK_REJECTED`, and **no** payment change is applied.
- **Amount tamper control** — a verified event whose `amount` does not match the persisted payment amount is refused (`AMOUNT_MISMATCH`) and audited as `PAYMENT_WEBHOOK_AMOUNT_MISMATCH`.
- A settled payment is never downgraded by a late/erroneous event (`ALREADY_SETTLED`).
- `SUCCEEDED` → payment `SUCCEEDED`, `paidAt` stamped, escrow `HELD` (when `PAYMENT_ESCROW_ENABLED`), order driven to `PAID` (actor `SYSTEM`), audited `PAYMENT_SUCCEEDED`. If the order transition fails, the payment still settles and the event records `PAYMENT_SETTLED_ORDER_SYNC_FAILED`.
- The controller reads a raw `Record<string, unknown>` body (the global `ValidationPipe` `forbidNonWhitelisted` rule does not apply to uncontrolled provider payloads) and accepts the signature from `x-waafipay-signature` or `x-webhook-signature`.

### 4.3 Admin reconciliation, refund & escrow release

`@PortalScope('admin')` + `@Controller('admin/payments')` — **Admin Portal only**.

| Action | Endpoint | Permission |
|---|---|---|
| List payments | `GET /api/v1/admin/payments` | `payments.read` |
| Inspect a payment | `GET /api/v1/admin/payments/:paymentId` | `payments.read` |
| Reconcile | `POST /api/v1/admin/payments/:paymentId/reconcile` | `payments.reconcile` |
| Refund | `POST /api/v1/admin/payments/:paymentId/refund` | `payments.manage` |
| Release escrow | `POST /api/v1/admin/payments/:paymentId/release-escrow` | `payments.manage` |

- **Reconcile** is the only manual path (besides a verified webhook) that can settle a payment. Re-confirming an already `SUCCEEDED` payment is rejected (`PAYMENT_ALREADY_SETTLED` — use refund instead). Reconciling to `SUCCEEDED` stamps `paidAt` and holds escrow, then drives the order to `PAID`. Audited `PAYMENT_RECONCILED` (before/after state).
- **Refund** works only on `SUCCEEDED` payments (`PAYMENT_NOT_REFUNDABLE` otherwise). Partial and full refunds are supported; the amount is bounded to the remaining capture (`INVALID_REFUND_AMOUNT`). A fully-refunded payment becomes `REFUNDED` with escrow `REFUNDED` and the order walked `REFUND_PENDING → REFUNDED` when the lifecycle allows. Audited `PAYMENT_REFUNDED`.
- **Release escrow** requires `escrowStatus = HELD` (`ESCROW_NOT_HELD` otherwise), sets `RELEASED`, stamps `escrowReleasedAt`, and audits `PAYMENT_ESCROW_RELEASED`.

### 4.4 Buyer reads their payment

`GET /api/v1/payments/orders/:orderId` (`orders.read`) returns the `PaymentDto`, CASL-scoped so a buyer can only read their own order's payment. Before initiation it returns `404 PAYMENT_NOT_FOUND` — clients treat this as "no payment yet".

---

## 5. Escrow semantics

- Escrow is engaged **on settlement** (verified webhook or admin reconciliation) when `PAYMENT_ESCROW_ENABLED` is not `'false'` (default `true`): `escrowStatus` moves `NOT_HELD → HELD` and `escrowHeldAt` is stamped.
- Funds stay `HELD` until an admin **releases** them (`RELEASED`) or refunds the buyer (`REFUNDED`).
- Release is an explicit, permission-gated (`payments.manage`), audited action — there is no automatic release in this phase. Full accounting/ledger movement is owned by Phase 16 (Escrow & Financial Ledger).

---

## 6. Security properties

| Control | Implementation |
|---|---|
| Fake frontend success | Client "success" never marks an order paid; settlement requires a verified webhook or authorized admin reconciliation |
| Duplicate / replayed webhooks | Unique `idempotencyKey` (provider event id or body SHA-256) → `DUPLICATE_IGNORED` no-op |
| Signature forgery | HMAC-SHA256 over a canonical field list, verified with `timingSafeEqual` |
| Amount tampering | Verified event amount must equal the persisted payment amount (`AMOUNT_MISMATCH` rejected + audited) |
| Client-controlled totals | Charge amount recomputed from the persisted order total |
| Unauthorized management | Reconcile/refund/release-escrow are Admin-Portal-only (`@PortalScope('admin')` + `payments.*` permissions); no seller surface |
| Cross-account access (IDOR) | Buyer initiate/read are CASL owner-scoped (`buyerId`) |
| Auditability | Every action writes an `AuditLog` (`PAYMENT_INITIATED/SUCCEEDED/…`) with actor, IP and correlation id |

---

## 7. Environment variables (`apps/api`)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `PAYMENT_ESCROW_ENABLED` | No | `true` | Escrow hold engaged on settlement when not `'false'` |
| `WAAFIPAY_ENV` | No | `sandbox` | `sandbox` \| `production` |
| `WAAFIPAY_BASE_URL` | No | `https://api.waafipay.net` | WaafiPay API endpoint |
| `WAAFIPAY_MERCHANT_UID` | Yes (live) | `''` | WaafiPay merchant UID |
| `WAAFIPAY_API_USER_ID` | Yes (live) | `''` | WaafiPay API user id |
| `WAAFIPAY_API_KEY` | Yes (live) | `''` | WaafiPay API key |
| `WAAFIPAY_WEBHOOK_SECRET` | Yes (live) | `''` | HMAC-SHA256 secret for webhook signature verification |

When credentials are absent, the adapter reports `PROVIDER_NOT_CONFIGURED` and no charge is fabricated.

---

## 8. RBAC

| Permission | Roles | Capability |
|---|---|---|
| `payments.read` | `FINANCE_ADMIN`, `SUPER_ADMIN` | List/inspect all platform payments (Admin Portal) |
| `payments.reconcile` | `FINANCE_ADMIN`, `SUPER_ADMIN` | Manually reconcile a payment against the provider settlement |
| `payments.manage` | `FINANCE_ADMIN`, `SUPER_ADMIN` | Refund a settled payment and release held escrow |

Buyers use `orders.create` (initiate) and `orders.read` (read their own payment); these are CASL owner-scoped. Sellers have no payment-management permission.

---

## 9. UI surfaces

- **Marketplace web** (`apps/marketplace-web/src/app/orders/[id]/page.tsx`) — buyer payment panel: status + escrow badges, amount/provider/reference, escrow-held notice, payer-phone input, and a "Pay now" action; labels in `src/lib/payment-status.ts`.
- **Admin web** (`apps/admin-web/src/app/payments/page.tsx`) — Admin payments console: filterable list, detail view (attempts + webhook history), reconcile / refund / release-escrow actions gated by `payments.read` / `payments.reconcile` / `payments.manage`; nav entry wired from `src/app/page.tsx` and the orders sidebar.
- **Mobile** (`apps/mobile/app/orders/[id].tsx`) — buyer payment card with the same status/escrow display and "Pay now" action; labels in `lib/payment-status.ts`.

All labels are bilingual (`en` / `so`) in `@dukaamo/shared`.

---

**DUKAAMO — Your Market. Your Choice.**
