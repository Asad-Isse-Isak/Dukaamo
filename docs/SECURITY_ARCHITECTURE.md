# DUKAAMO — Security Architecture

**Phase:** 0 — Product Discovery and Architecture  
**Status:** Security baseline for all later phases  
**Last updated:** 2026-03-16

Security is a highest-priority, every-phase concern. This document defines boundaries, controls, and acceptance expectations. Implementation begins with foundation phases; full audit is Phase 30.

---

## 1. Security goals

1. Protect customer, seller, and admin accounts from takeover and abuse.
2. Enforce strict authorization (no IDOR, no cross-tenant access).
3. Protect financial integrity (payments, ledger, withdrawals, refunds).
4. Protect sensitive documents and private conversations.
5. Keep secrets out of source control and client bundles.
6. Provide auditable accountability for privileged actions.

---

## 2. Trust boundaries

```text
[ Public Internet ]
        │
        ├── marketplace-web + mobile  →  customer and seller APIs (one app each)
        └── admin-web → admin APIs only (no admin mobile)
                │
                ▼
        [ API edge: TLS, WAF/rate limit, CORS allowlist ]
                │
                ▼
        [ NestJS app: authN → authZ(CASL) → validation → domain ]
                │
        ├── PostgreSQL (least-privilege DB roles)
        ├── Redis (non-shared private caches)
        ├── Cloudinary (signed upload; private KYC)
        └── Payment providers (webhook signature verify)
```

### Boundary rules

- Admin authentication is isolated; no public admin registration.
- Customer sessions must not elevate to admin/seller privileges without explicit role grants and re-auth policies where required.
- Webhooks are untrusted until signature + idempotency checks pass.
- Object storage URLs for private docs are short-lived and authorization-gated.

---

## 3. Authentication

| Control | Requirement |
|---|---|
| Password hashing | Argon2id (or approved equivalent) |
| Tokens | Short-lived access + rotating refresh; reuse detection |
| Web cookies | Secure, HttpOnly, SameSite as appropriate |
| Mobile tokens | Platform secure storage |
| MFA | Required for admin; available for others |
| Verification | Phone OTP / email where configured |
| Brute force | Rate limits + lockout/backoff |
| Sessions | List + revoke device/session |
| Recovery | Safe password reset; notify on security events |

Never store plaintext passwords or expose credentials in logs/errors.

---

## 4. Authorization (RBAC + CASL)

### Model

- Roles bind to permissions (`resource.action`).
- CASL abilities encode role permissions + ownership conditions.
- Field-level restrictions for sensitive attributes (e.g., payout accounts, KYC fields).

### Isolation invariants

| Actor | Must not |
|---|---|
| Customer | Access another customer’s orders, addresses, chats, payments |
| Seller | Access another seller’s products, orders, wallet, chats |
| Seller staff | Exceed granted shop permissions |
| Finance Admin | Automatically receive all Super Admin powers |
| Marketing Admin | Receive financial approval powers by default |
| Support | Read private chats without escalation policy |

Frontend permission-aware navigation is required but **never sufficient**.

---

## 5. Broken Access Control test plan (ongoing)

Every relevant phase must include automated tests for:

- IDOR on order, wallet, withdrawal, conversation, document IDs
- Cross-seller and cross-customer reads/writes
- Privilege escalation via role manipulation
- Admin route access from customer/seller tokens
- Unauthorized status transitions (order, withdrawal, dispute)
- Field overwrite attempts (price, commission, balance)

---

## 6. Input validation & injection

- Zod / class-validation on all external inputs.
- Prisma parameterized queries; avoid unsafe raw SQL; if raw SQL is required, parameterize and review.
- Output encoding on web to prevent XSS.
- Strict Content-Type handling; disable dangerous HTML in user content where possible.
- SSRF protections for any outbound URL fetching (webhooks, media, tracking).

---

## 7. CSRF, CORS, headers

- CORS allowlist per environment and app origin.
- CSRF strategy for cookie-authenticated browser mutations.
- Security headers: CSP (progressive), HSTS (prod), X-Content-Type-Options, Frame protections, Referrer-Policy.

---

## 8. File upload & media security

| Asset class | Policy |
|---|---|
| Product/shop/public creatives | Signed upload; type/size/dimension checks; public delivery OK |
| Chat attachments | AuthZ on read; malware-type restrictions |
| KYC / verification docs | **Private** Cloudinary (or equivalent); admin/verification roles only |
| Ad creatives | Moderated; type/size limits |

Orphan cleanup jobs must not expose private assets.

---

## 9. Payment & financial attack prevention

Threats and controls:

| Threat | Control |
|---|---|
| Fake frontend payment success | Ignore client; require verified provider event |
| Duplicate webhooks | Idempotency keys + processed event store |
| Replay attacks | Signature + timestamp/nonce windows |
| Price/qty manipulation | Server recalculation; ignore client totals |
| Race on stock | Transactional reservation |
| Double withdrawal | Atomic reserve + unique processing locks |
| Negative/overflow amounts | Numeric validation + DB constraints |
| Unauthorized ledger edits | No update API for historical journals; compensating entries only |
| Escrow release abuse | State machine + dispute holds + role checks |

Financial operations run in database transactions.

**Phase 15 implementation (WaafiPay + escrow):**

- **Fake frontend success** — the WaafiPay adapter's charge result is only ever `PENDING`/`FAILED`; a payment settles solely from a signature-verified webhook or an authorized admin reconciliation. A client "success" never marks an order paid.
- **Duplicate webhooks** — `payment_webhook_events.idempotency_key` (provider event id, else body SHA-256) is unique; a replay hits `P2002` and returns `DUPLICATE_IGNORED` with no state change.
- **Signature forgery / replay** — inbound callbacks are verified with an HMAC-SHA256 over the canonical `eventType|providerEventId|providerReference|amount|currency|status` payload, compared via `timingSafeEqual`; invalid signatures are recorded and audited (`PAYMENT_WEBHOOK_REJECTED`) without settlement.
- **Price/qty manipulation** — the charge amount is recomputed from the persisted order total; a verified webhook whose amount differs from the stored payment is refused (`AMOUNT_MISMATCH`) and audited.
- **Escrow release abuse** — release requires `escrowStatus = HELD`, is gated to `payments.manage` on the Admin Portal, and is audited (`PAYMENT_ESCROW_RELEASED`).
- **Unauthorized management** — reconcile/refund/release-escrow are `@PortalScope('admin')` with `payments.reconcile`/`payments.manage`; buyers are CASL-scoped to their own order's payment (`buyerId`); sellers have no surface.
- **Never downgrade** — a late/erroneous provider event cannot move a settled payment back out of `SUCCEEDED`.

---

## 10. Admin protection

- Independent `admin-web` deployment and login UX.
- MFA enforcement.
- Step-up confirmation for high-risk actions (approve withdrawal, release holds, role changes).
- Full audit trail (actor, action, resource, correlation id).
- Secure recovery; optional IP/device risk signals later.

---

## 11. Privacy & data protection

- Least data collection needed for commerce and compliance.
- Mask PII in logs.
- Separate access to identity documents.
- Do not expose private conversation content to unauthorized admins.
- Retention/deletion policies must preserve financial audit integrity.

---

## 12. Secrets & configuration

- Environment variables / secret manager only.
- `.env.example` without secrets.
- Distinct credentials per environment.
- Provider webhook secrets rotated operationally.
- CI secrets scoped; never commit keys.

---

## 13. Logging, monitoring, incident readiness

- Structured logs with correlation IDs.
- Alert on auth anomalies, webhook failures, reconciliation breaks, queue backlogs.
- Security event records for account threats.
- Incident response notes to be expanded in Phase 31 ops docs.

---

## 14. Secure development lifecycle

Per feature/phase:

1. Threat notes for money, identity, media, messaging.
2. Backend authZ first.
3. Tests for abuse cases.
4. Dependency scanning in CI (from Phase 1 onward).
5. Phase 30 comprehensive audit before production sign-off.

**Production gate:** no unresolved critical or high severity vulnerabilities.

---

## 15. Security acceptance (Phase 0)

- [x] Trust boundaries documented
- [x] AuthN/AuthZ model documented
- [x] Financial attack surface addressed
- [x] Media privacy rules defined
- [x] Admin isolation required
- [x] Test themes identified for later phases

---

**DUKAAMO — Your Market. Your Choice.**
