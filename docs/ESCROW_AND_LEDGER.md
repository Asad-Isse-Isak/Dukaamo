# DUKAAMO — Escrow Accounting & Financial Ledger

**Phase:** 16 — Escrow Accounting and Ledger
**Backend Source:** `apps/api/src/ledger/` (`ledger.service.ts`, `ledger.controller.ts`, `ledger.module.ts`, `dto/ledger.dto.ts`)
**Migration:** `0014_escrow_ledger`
**Outcome:** Double-entry journal engine + escrow settlement eligibility.

---

## 1. Scope & owner constraints

Phase 16 turns the Phase 15 escrow *flag* (`payments.escrowStatus`) into a **real double-entry ledger**. Four invariants are enforced end-to-end:

1. **Every money movement is a balanced journal.** A `LedgerTransaction` (journal header) is posted with ≥ 2 `LedgerEntry` lines and satisfies Σ debits = Σ credits. Unbalanced journals are rejected (`LEDGER_UNBALANCED`); journals with fewer than two lines are rejected (`LEDGER_JOURNAL_TOO_SMALL`).
2. **Journals are append-only.** A journal is only ever *created* — never updated or deleted — so the financial history is immutable. Correcting a mistake requires a new compensating journal.
3. **Replays are no-ops.** Each journal carries a unique `idempotencyKey`; re-posting the same key returns the existing journal (`created = false`) instead of double-counting.
4. **Only admins can read/manage the ledger.** The entire surface lives under the Admin Portal behind `ledger.read` (inspection) and `payments.manage` (escrow dispute).

---

## 2. Data model

Three tables (migration `0014_escrow_ledger`):

| Table | Purpose |
|---|---|
| `ledger_accounts` | The chart of accounts. Unique `code`; holds `type`, `currency`, nullable `businessId`, and a running `balance`. |
| `ledger_transactions` | One row per journal. Holds `referenceType`, `referenceId`, unique `idempotencyKey`, `description`, `currency`, `postedByUserId`, `postedAt`. Append-only. |
| `ledger_entries` | Debit/credit lines. Each row points at a `transactionId` and an `accountId` with `direction`, `amount`, `currency`. |
| `escrow_records` | One row per payment (unique `paymentId`) tracking settlement state: `status`, `amount`, `refundedAmount`, `currency`, `businessId`, `buyerId`, and timestamps (`heldAt`, `eligibleAt`, `settledAt`, `refundedAt`, `disputedAt`, `disputeReason`). |

**Enums**

- `LedgerAccountType`: `CLEARING | ESCROW_LIABILITY | SELLER_PAYABLE | COMMISSIONS | FEES | REFUNDS | WITHDRAWALS | ADJUSTMENTS`.
- `LedgerEntryDirection`: `DEBIT | CREDIT`.
- `LedgerReferenceType`: `PAYMENT | ESCROW_RELEASE | REFUND | WITHDRAWAL | ADJUSTMENT`.
- `EscrowRecordStatus`: `HELD | ELIGIBLE | SETTLED | REFUNDED | DISPUTED`.

---

## 3. Chart of accounts & balance sign convention

Canonical account codes (`LEDGER_ACCOUNT_CODES`):

| Code | Type | Meaning |
|---|---|---|
| `PLATFORM_CLEARING` | `CLEARING` | Asset holding captured buyer funds (debit-normal). |
| `ESCROW_LIABILITY` | `ESCROW_LIABILITY` | Platform's obligation to buyers/sellers while funds are held. |
| `SELLER_PAYABLE:<businessId>` | `SELLER_PAYABLE` | Per-seller payable; lazily created on first settlement. |
| `PLATFORM_COMMISSIONS` | `COMMISSIONS` | Reserved for Phase 17 commission postings. |
| `PLATFORM_FEES` | `FEES` | Reserved for Phase 17 fee postings. |
| `PLATFORM_REFUNDS` | `REFUNDS` | Value returned to buyers. |
| `PLATFORM_WITHDRAWALS` | `WITHDRAWALS` | Reserved for Phase 18 seller payouts. |
| `PLATFORM_ADJUSTMENTS` | `ADJUSTMENTS` | Manual corrections. |

**Sign convention (net-credit).** `balance` moves `+amount` on **CREDIT** and `−amount` on **DEBIT**. Consequence: debit-normal accounts (clearing) carry a **negative** balance once funded, and credit-normal accounts (escrow liability, seller payable, refunds) carry a **positive** balance. Every posted journal leaves the net movement of all accounts at zero.

Accounts are **lazily created** on first use (`resolveAccount`); a concurrent-create race is healed by catching Prisma `P2002` and re-reading.

---

## 4. Journal engine (`LedgerService.postJournal`)

```ts
postJournal({
  referenceType, referenceId, idempotencyKey, description, currency,
  metadata?, postedByUserId?, lines: [{ code, direction, amount }, ...],
}): Promise<{ transactionId: string; created: boolean }>
```

Algorithm:

1. Round every line to 2 dp and drop zero-amount lines.
2. Reject if `< 2` lines remain → `LEDGER_JOURNAL_TOO_SMALL`.
3. Reject unless Σ debits = Σ credits → `LEDGER_UNBALANCED`.
4. Short-circuit if the `idempotencyKey` already exists → return `{ created: false }`.
5. In one `$transaction`: create the header, then for each line resolve the account, create the entry, and apply the signed delta to the account balance.
6. A `P2002` on the header (concurrent duplicate) is healed by re-reading the existing journal → `{ created: false }`.

---

## 5. Escrow postings

`recordEscrowHold` — **capture** (called on provider-confirmed success):

```
DEBIT   PLATFORM_CLEARING      (asset ↑)        key journal:escrow_hold:<paymentId>
CREDIT  ESCROW_LIABILITY       (liability ↑)
```

`recordEscrowRelease` — **settlement** (admin release):

```
DEBIT   ESCROW_LIABILITY        (liability ↓)   key journal:escrow_release:<paymentId>
CREDIT  SELLER_PAYABLE:<bizId>  (payable ↑)     → escrow → SETTLED
```

`recordEscrowRefund` — **refund** (partial or full, idempotent per cumulative total):

```
DEBIT   ESCROW_LIABILITY (if HELD/ELIGIBLE)  |  SELLER_PAYABLE:<bizId> (if SETTLED)
CREDIT  PLATFORM_REFUNDS
key journal:escrow_refund:<paymentId>:<totalRefunded>
```

Each hold/release/refund writes the corresponding `escrow_records` row (created on first hold) and advances its status. The escrow record is the **authoritative** settlement state; the journal is the money trail.

---

## 6. Settlement eligibility & dispute guard

- **Eligibility:** when an order reaches `COMPLETED` (delivery confirmed), the order lifecycle calls `markEligibleForOrder(orderId)`, promoting any `HELD` escrow to `ELIGIBLE` and stamping `eligibleAt`.
- **Release guard:** `assertEscrowReleasable(paymentId)` blocks release with `ESCROW_DISPUTED` (409) while disputed, `ESCROW_ALREADY_CLOSED` (400) once settled/refunded, and `ESCROW_RECORD_NOT_FOUND` (404) when no record exists.
- **Dispute:** `flagDispute(paymentId, reason, actor)` moves the escrow to `DISPUTED` and writes an `ESCROW_DISPUTE_FLAGGED` audit log. A disputed escrow can never be released.
- **Eligibility report:** `evaluateEligibility(paymentId)` returns `eligible` plus machine-readable `reasons` (`ORDER_NOT_COMPLETED`, `ESCROW_DISPUTED`, `ESCROW_ALREADY_CLOSED`).

---

## 7. Admin API surface

`@Controller('admin/ledger')` · `@PortalScope('admin')` · `AuthGuard` + `PoliciesGuard`.

| Method & path | Permission | Returns |
|---|---|---|
| `GET /admin/ledger/accounts` | `ledger.read` | `LedgerAccountDto[]` (all codes + balances). |
| `GET /admin/ledger/transactions` | `ledger.read` | Paginated `LedgerTransactionSummaryDto` (filter by `referenceType`/`referenceId`). |
| `GET /admin/ledger/transactions/:transactionId` | `ledger.read` | `LedgerTransactionDto` with debit/credit lines. |
| `GET /admin/ledger/escrow` | `ledger.read` | Paginated `EscrowRecordDto` (filter by `status`/`businessId`). |
| `GET /admin/ledger/escrow/:paymentId/eligibility` | `ledger.read` | `EscrowEligibilityDto`. |
| `POST /admin/ledger/escrow/:paymentId/dispute` | `payments.manage` | `EscrowRecordDto` (now `DISPUTED`). |

---

## 8. Wiring with Phase 15 payments & Phase 14 orders

- **`PaymentsService` (Phase 15):** on a provider-confirmed `SUCCEEDED` (webhook or admin reconcile) it posts an escrow **hold**; on `refundPayment` it posts an escrow **refund**; on `releaseEscrow` it first calls `assertEscrowReleasable` then posts the **release**. Holds are gated behind the escrow feature flag.
- **`OrdersService` (Phase 14):** `applyTransition` calls `markEligibleForOrder(orderId)` best-effort when a transition lands on `COMPLETED`. The escrow record stays authoritative and release remains a deliberate admin action.
- `LedgerModule` is imported by `PaymentsModule` and `OrdersModule` and exported for reuse.

---

## 9. Security

- **RBAC/CASL:** reading requires `ledger.read` (`can('read', 'Ledger')`); disputes require `payments.manage`. `@PortalScope('admin')` rejects marketplace tokens.
- **IDOR safety:** the ledger surface never accepts a client-supplied `businessId` for writes; seller payable accounts are derived server-side from the escrow record's `businessId`.
- **No client-derived money:** all amounts originate from server-persisted payment/escrow records — clients never send journal lines or totals.
- **Immutability:** the engine never issues `update`/`delete` against posted journals (asserted in tests).

---

## 10. Testing

`apps/api/src/ledger/ledger.integration.spec.ts` (Jest + Supertest) covers:

1. Balanced journal posting, `LEDGER_JOURNAL_TOO_SMALL`, `LEDGER_UNBALANCED`, idempotent replay, and journal immutability (no `update` calls) with the net-credit balance assertion.
2. Capture → settle (clearing `−40`, escrow `0`, seller payable `+40`, record `SETTLED`).
3. Refund of a settled escrow (refunds `+40`, record `REFUNDED`).
4. Dispute blocks release (`ESCROW_DISPUTED`) and audits `ESCROW_DISPUTE_FLAGGED`.
5. `markEligibleForOrder` promotes `HELD → ELIGIBLE` on `COMPLETED`, and `evaluateEligibility` reports reasons.
6. HTTP authorization matrix: unauthenticated `401`, buyer/`SUPPORT_ADMIN` `403`, finance admin `200` across accounts/transactions/detail/escrow/eligibility and the dispute action.

Cross-cutting suites: `@dukaamo/shared` (bilingual labels), `@dukaamo/api-client` (ledger methods), and `@dukaamo/admin-web` (ledger console + permission gating).

---

## 11. Known limitations

- Commission and fee postings (`PLATFORM_COMMISSIONS`, `PLATFORM_FEES`) are reserved but not yet produced — they land in **Phase 17 (Commissions & Payouts)**.
- Seller withdrawals / payouts (`PLATFORM_WITHDRAWALS`) are reserved for **Phase 18**.
- Account balances are maintained incrementally per posting; there is no periodic balance-recompute/reconciliation job yet (a candidate for a later reporting phase).
