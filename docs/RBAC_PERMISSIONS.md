# DUKAAMO — RBAC & CASL Permissions Guide

**Phase:** 5 — RBAC, CASL, and Permission Engine  
**Backend Source:** `apps/api/src/rbac/` (`rbac.constants.ts`, `casl-ability.factory.ts`, `rbac.service.ts`, `policies.guard.ts`)  
**Shared Helpers:** `@dukaamo/shared` (`hasPermission`, `hasAnyPermission`)

---

## System Roles & Least-Privilege Separation

| Role | Scope | Key Capabilities | Explicit Restrictions |
|---|---|---|---|
| `CUSTOMER` | `MARKETPLACE` | `profile.*`, `orders.read`, `orders.create`, `quotes.read`, `quotes.request` | No `seller_center.access`, no `admin_portal.access`, orders/RFQs scoped to `buyerId` |
| `SELLER_OWNER` | `BUSINESS` | `seller_center.access`, `shops.manage`, `products.*`, `orders.fulfill`, `staff.manage`, `wallet.read`, `withdrawals.request`, `quotes.read`, `quotes.respond` | Scoped to own `businessId`; cannot approve own withdrawals; no admin access |
| `SELLER_MANAGER` | `BUSINESS` | `seller_center.access`, `products.*`, `orders.read`, `orders.fulfill`, `quotes.read`, `quotes.respond` | Cannot request withdrawals or manage seller staff |
| `SELLER_CATALOG` | `BUSINESS` | `seller_center.access`, `products.read`, `products.write` | Catalog only; cannot view wallet or fulfill orders |
| `SELLER_ORDERS` | `BUSINESS` | `seller_center.access`, `orders.read`, `orders.fulfill` | Order fulfillment only |
| `SUPER_ADMIN` | `PLATFORM` | Full system permission set including `roles.manage` | Requires Admin Portal + MFA; cannot self-revoke `SUPER_ADMIN` |
| `FINANCE_ADMIN` | `PLATFORM` | `admin_portal.access`, `ledger.read`, `payments.read`, `payments.reconcile`, `payments.manage`, `withdrawals.approve`, `commissions.manage`, `audit_logs.read` | Cannot manage RBAC roles (`roles.manage`) or ads (`ads.manage`) |
| `MARKETING_ADMIN` | `PLATFORM` | `admin_portal.access`, `ads.manage`, `promotions.manage`, `products.read` | Cannot approve withdrawals (`withdrawals.approve`), read ledger, or manage RBAC |
| `OPS_ADMIN` | `PLATFORM` | `admin_portal.access`, `sellers.verify`, `products.moderate`, `orders.manage_all`, `audit_logs.read` | Cannot approve withdrawals or modify RBAC roles |
| `SUPPORT_ADMIN` | `PLATFORM` | `admin_portal.access`, `disputes.resolve`, `orders.read` | Cannot approve financial payouts or modify RBAC roles |

---

## Enforcement Rules

1. **Backend Authoritative:** Every privileged route uses `@UseGuards(AuthGuard, PoliciesGuard)` with `@PortalScope(...)`, `@RequirePermissions(...)`, and CASL ownership rules (`CaslAbilityFactory`).
2. **Scope Isolation:** `PLATFORM` roles are ignored unless `accountType === 'ADMIN'` and `session.portal === 'admin'`. Platform role assignment to non-`ADMIN` accounts is rejected (`403 ROLE_SCOPE_MISMATCH`).
3. **Immutable Audit & Security Trail:** Role creations, permission updates, and user role assignments/revocations write to `audit_logs`; denied policy evaluations record `PERMISSION_DENIED` in `security_events`.

---

## Payments (Phase 15)

Payment management is **Admin-Portal-only** and CASL-scoped on the `Payment` subject:

- `payments.read` — list/inspect any platform payment (`GET /admin/payments`, `/admin/payments/:id`).
- `payments.reconcile` — manually reconcile a payment against the provider settlement.
- `payments.manage` — refund a settled payment and release held escrow.

`FINANCE_ADMIN` and `SUPER_ADMIN` hold all three. **Buyers** may only *initiate* a charge for an order they own (`orders.create`) and *read* their own order's payment (`orders.read`) — both gated by a CASL `buyerId` ownership rule. **Sellers** hold no `payments.*` permission and have no payment surface. Non-admin accounts cannot `update`/`delete`/`reconcile` a `Payment` (enforced by explicit `cannot(...)` guardrails in `CaslAbilityFactory`). Every payment state change writes an `AuditLog` (`PAYMENT_INITIATED`, `PAYMENT_SUCCEEDED`, `PAYMENT_RECONCILED`, `PAYMENT_REFUNDED`, `PAYMENT_ESCROW_RELEASED`).
