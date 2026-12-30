# DUKAAMO Design System

**Phase 2** — Emerald Premium tokens, web component library, mobile component library, and bilingual chrome foundation shared across `marketplace-web`, `admin-web`, and `mobile` (Expo SDK 58).

## Brand & Tokens (`@dukaamo/design-tokens`)

| Token | Value | Purpose |
|---|---|---|
| Primary Emerald | `#064E3B` | Brand primary, nav bars, sidebars, primary CTAs |
| Accent Green | `#10B981` | Accent CTAs, discount pills, active borders |
| Soft Mint | `#F0FDF4` | Soft surfaces, icon badges, retail tags |
| Dark Navy | `#0F172A` | Primary headings & high-contrast body text |
| Neutral Gray | `#CBD5E1` | Neutral accents |
| White | `#FFFFFF` | Card surfaces & inverted text |
| Page Background | `#F8FAFC` | Application canvas |
| Success | `#059669` | Positive status & trends |
| Warning | `#D97706` | Warnings & pending attention |
| Error | `#DC2626` | Validation & error states |
| Information | `#0284C7` | Informational states |
| Disabled | `#94A3B8` | Disabled controls & muted hints |
| Font | `Inter, system-ui, sans-serif` | Display, H1–H3, body, caption, label, `tabular-nums` financials |
| Radii | `8 / 12 / 16 / 20 / 999` | Controls (`12px`), cards (`16px`), pills (`999px`) |
| Breakpoints | `640 / 768 / 1024 / 1280` | `sm / md / lg / xl` |

CSS custom properties are exported via `@dukaamo/design-tokens` (`cssVariables`) and `@dukaamo/ui/theme.css`.

## Logo Motif

`Logo` (`@dukaamo/ui`) and `MobileLogo` (`apps/mobile/components/ui.tsx`) implement the approved **shopping bag + top handle + left speed stripes + stylized "D"** emblem in `emerald`, `accent`, `mint`, `navy`, and `inverted` variants.

## Web Component Library (`@dukaamo/ui`)

Stylesheet: `@dukaamo/ui/theme.css`

- **Brand & Buttons:** `Logo`, `Button` (`primary`, `accent`, `secondary`, `ghost`, `danger`, `sm/md/lg`, `disabled`, `loading`)
- **Form Inputs:** `TextField`, `SelectField`, `SearchBar` (`header` and `inline` variants), `DateField`, `UploadField`
- **Badges & Formatting:** `DiscountBadge`, `ChannelBadge` (SO/EN), `SponsoredBadge` (`Sponsored` / `Xayeysiis`), `VerifiedBadge`, `Rating`, `PriceDisplay` (`tabular-nums`)
- **Domain Cards:** `CategoryCard`, `ProductCard`, `ShopCard`, `RestaurantCard`, `KpiCard`
- **Navigation:** `TopNav`, `Sidebar` (responsive drawer toggle on mobile), `BottomNav` (with badge count), `Breadcrumbs`
- **Data & Filters:** `DataTable`, `Pagination`, `FilterChips`, `Tabs`, `Menu`
- **Overlays & Feedback:** `Dialog`, `ConfirmDialog`, `Drawer`, `Skeleton`, `EmptyState`, `ErrorState`, `Toast`, `useToast`

Preview route (example components only, not live commerce data): `http://localhost:3000/design-system`

## Mobile Component Library (`apps/mobile/components/ui.tsx`, Expo SDK 58)

Shares `@dukaamo/design-tokens` and `@dukaamo/shared`:

- `MobileLogo`, `MobileButton`, `MobileTextField`, `MobileSearch`
- `MobileDiscountBadge`, `MobileChannelBadge`, `MobileSponsoredBadge`, `MobileVerifiedBadge`, `MobilePriceDisplay`
- `MobileCategoryCard`, `MobileProductCard`, `MobileShopCard`, `MobileRestaurantCard`, `MobileKpiCard`
- `MobileBottomNav`, `MobileFilterChips`, `MobileSkeleton`, `MobileEmpty`, `MobileErrorState`, `MobileDialog`

Preview route: `/design-system` in `apps/mobile`.

## Localization Foundation (`@dukaamo/shared`)

`translate(locale, key)` supports `en` and `so` across 55+ shared navigation, marketplace, dashboard, and feedback keys with key-parity tests. Account-level language persistence begins in Phase 6.

## Client Boundaries

- `apps/marketplace-web` and `apps/mobile`: shared customer and seller experience (`/seller` for Seller Center).
- `apps/admin-web`: independent Super Admin web portal only (no Super Admin mobile UI).
