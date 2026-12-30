# DUKAAMO — Development Roadmap

**Phase:** 0 — Product Discovery and Architecture  
**Status:** 32-phase execution plan (owner-gated)  
**Last updated:** 2026-03-16

---

## 1. Execution policy

- Owner authorizes **one phase at a time**.
- Do not skip phases or merge phases without explicit approval.
- Do not start the next phase automatically.
- Each phase must meet its acceptance criteria, tests, docs, and UI fidelity (where UI applies).
- Update `PHASE_PROGRESS.md` after every phase.
- New agent sessions must read docs + `PHASE_PROGRESS.md` + code before continuing.

---

## 2. Dependency graph (simplified)

```text
0 Architecture
 └── 1 Monorepo init
      └── 2 Design system
           └── 3 DB + API foundation
                └── 4 Auth
                     └── 5 RBAC/CASL
                          └── 6 Profiles/i18n
                               └── 7 Seller verification
                                    └── 8 Shop/Restaurant
                                         └── 9 Cloudinary
                                              └── 10 Catalog
                                                   └── 11 Wholesale/Retail engine
                                                        └── 12 Search
                                                             └── 13 Wishlist/Cart
                                                                  └── 14 Checkout/Orders
                                                                       └── 15 Payments
                                                                            └── 16 Ledger/Escrow accounting
                                                                                 └── 17 Commissions
                                                                                      └── 18 Wallet/Withdrawals
                                                                                           └── 19 Delivery
                                                                                                └── 20 Chat
                                                                                                     └── 21 Reviews
                                                                                                          └── 22 Advertising
                                                                                                               └── 23 Promotions
                                                                                                                    └── 24 Notifications
                                                                                                                         └── 25 Support/Disputes
                                                                                                                              └── 26 Analytics
                                                                                                                                   └── 27 Seller staff
                                                                                                                                        └── 28 Admin portal completion
                                                                                                                                             └── 29 Advanced features (optional/eval)
                                                                                                                                                  └── 30 Security audit & QA
                                                                                                                                                       └── 31 Production deploy
                                                                                                                                                            └── 32 E2E business verification
```

Some documentation/design tasks can prepare ahead, but **implementation authorization remains phase-gated**.

---

## 3. Phase catalog

| Phase | Name | Primary outcomes |
|---|---|---|
| 0 | Product Discovery and Architecture | Requirements, architecture, domain, journeys, security, roadmap |
| 1 | Project Initialization and Monorepo | Runnable apps + Docker + shared packages |
| 2 | Design System and Brand | Tokens + web/mobile component libraries matching references |
| 3 | Database, Backend Foundation, API Standards | Prisma, Nest modules, Swagger, Redis, BullMQ, tests harness |
| 4 | Authentication and Identity | Shared identity; app-specific auth UX |
| 5 | RBAC, CASL, Permission Engine | Roles/permissions + authZ tests |
| 6 | Profiles, Addresses, Localization | SO/EN customer settings |
| 7 | Seller Registration and Verification | Application workflow + admin review |
| 8 | Shop and Restaurant Management | Public eligibility rules |
| 9 | Cloudinary Media | Signed uploads; private KYC |
| 10 | Category, Brand, Product Management | Catalog + moderation |
| 11 | Wholesale and Retail Engine | MOQ, tiers, RFQ |
| 12 | Search and Discovery | Filters, suggestions, sponsored labeling hooks |
| 13 | Wishlist and Cart | Server price/stock validation |
| 14 | Checkout and Order Management | Lifecycle + seller fulfillment |
| 15 | Payment Gateway Integrations | Adapters + webhooks + reconciliation |
| 16 | Escrow Accounting and Ledger | Double-entry + settlement eligibility |
| 17 | Commission Engine | Dated rules + audits |
| 18 | Seller Wallet and Withdrawals | Atomic reserves + finance approval |
| 19 | Delivery and Shipping | Zones, tracking, confirmation gates |
| 20 | Real-Time Chat | Socket.IO + privacy |
| 21 | Ratings and Reviews | Verified purchase + moderation |
| 22 | Advertising Management System | Admin campaigns + placements + metrics |
| 23 | Promotions, Coupons, Deals | Backend-validated discounts |
| 24 | Notifications and Push | Templates + preferences + queues |
| 25 | Support and Disputes | Holds interacting with ledger |
| 26 | Analytics and Reporting | Verified metrics only |
| 27 | Staff and Advanced Seller Management | Seller-scoped RBAC |
| 28 | Independent Super Admin Completion | Full standalone ops surface |
| 29 | Advanced Marketplace Features | Only if core stable |
| 30 | Full Security Audit and QA | Critical/high = zero |
| 31 | Production Deployment and Operations | CI/CD, backups, monitoring |
| 32 | Final End-to-End Business Verification | All major journeys proven |

---

## 4. Definition of done (per phase)

A phase is done only if applicable items are true:

- Backend/DB/API implemented for phase scope
- Authorization and validation enforced
- Web UI integrated with real APIs (no fake production substitutes)
- Mobile UI integrated where phase requires
- Tests written and executed; results reported honestly
- UI compared against approved references when UI ships
- Docs + `PHASE_PROGRESS.md` updated
- No critical TODOs left inside the phase scope
- Completion report published; **stop**

---

## 5. Testing strategy by wave

| Wave | Phases | Focus |
|---|---|---|
| Foundation | 1–6 | Tooling, auth, RBAC |
| Supply side | 7–11 | Verification, catalog, wholesale |
| Demand side | 12–14 | Discovery, cart, checkout |
| Money | 15–18 | Payments, ledger, commissions, withdrawals |
| Engagement | 19–25 | Delivery, chat, reviews, ads, support |
| Scale & harden | 26–32 | Analytics, admin completion, audit, launch |

---

## 6. Documentation set (living)

Created in Phase 0:

- `docs/PRODUCT_REQUIREMENTS.md`
- `docs/ARCHITECTURE.md`
- `docs/DOMAIN_MODEL.md`
- `docs/USER_JOURNEYS.md`
- `docs/SECURITY_ARCHITECTURE.md`
- `docs/DEVELOPMENT_ROADMAP.md`
- `PHASE_PROGRESS.md`

Required by master prompt across later phases (create/update when first relevant):

- README, DATABASE_SCHEMA, API_DOCUMENTATION, SECURITY, RBAC_PERMISSIONS
- DESIGN_SYSTEM, UI_UX_GUIDELINES
- PAYMENT_INTEGRATIONS, ESCROW_AND_LEDGER, COMMISSION_RULES, ADVERTISING_SYSTEM
- DEPLOYMENT, TESTING, ENVIRONMENT_VARIABLES, KNOWN_LIMITATIONS

---

## 7. UI/UX reference checklist (ongoing)

Before each screen implementation:

1. Identify matching reference image in `assets/ui-references/`.
2. Extract layout, spacing, typography, components.
3. Implement desktop and mobile behaviors.
4. Compare and fix fidelity gaps.
5. Verify real interactions (not static mock only).

Brand constants remain Emerald Premium + Inter + bilingual SO/EN.

---

## 8. Near-term next authorization

**Next phase awaiting owner authorization:** Phase 12 — Search and Discovery.

---

## 9. Acceptance for this document

- [x] 32 phases catalogued
- [x] Dependencies and DoD stated
- [x] Owner-gated execution policy restated
- [x] Documentation plan included

---

**DUKAAMO — Your Market. Your Choice.**
