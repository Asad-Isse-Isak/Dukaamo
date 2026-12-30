'use client';

import { useState } from 'react';
import {
  Grid,
  Headphones,
  Home,
  Package,
  ShoppingCart,
  User,
} from 'lucide-react';
import {
  BottomNav,
  Breadcrumbs,
  Button,
  CategoryCard,
  ChannelBadge,
  ConfirmDialog,
  DataTable,
  DateField,
  Dialog,
  DiscountBadge,
  Drawer,
  EmptyState,
  ErrorState,
  FilterChips,
  KpiCard,
  Logo,
  Menu,
  Pagination,
  PriceDisplay,
  ProductCard,
  Rating,
  RestaurantCard,
  SearchBar,
  SelectField,
  ShopCard,
  Skeleton,
  SponsoredBadge,
  Tabs,
  TextField,
  Toast,
  UploadField,
  VerifiedBadge,
  useToast,
} from '@dukaamo/ui';
import { colors } from '@dukaamo/design-tokens';
import { isLocale, translate, type Locale } from '@dukaamo/shared';

const swatches = [
  { name: 'Primary Emerald', hex: colors.primaryEmerald },
  { name: 'Accent Green', hex: colors.accentGreen },
  { name: 'Soft Mint', hex: colors.softMint },
  { name: 'Dark Navy', hex: colors.darkNavy },
  { name: 'Neutral Gray', hex: colors.neutralGray },
  { name: 'White', hex: colors.white },
  { name: 'Background', hex: colors.background },
  { name: 'Success', hex: colors.success },
  { name: 'Warning', hex: colors.warning },
  { name: 'Error', hex: colors.error },
  { name: 'Information', hex: colors.information },
];

export default function DesignSystemPage() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [locale, setLocale] = useState<Locale>('en');
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  return (
    <main style={{ maxWidth: 1180, margin: '0 auto', padding: '32px 24px 64px', display: 'grid', gap: 32 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'grid', gap: 8 }}>
          <Breadcrumbs items={[{ href: '/', label: t('home') }, { label: 'Design system' }]} />
          <h1 className="dk-h1" style={{ margin: 0 }}>
            DUKAAMO Emerald Design System
          </h1>
          <p className="dk-body" style={{ margin: 0, fontSize: 14 }}>
            Component examples for the Emerald system. These are not live catalog, order, or payment records.
          </p>
        </div>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
          <span>{t('language')}</span>
          <select
            aria-label={t('language')}
            className="dk-select"
            style={{ width: 'auto', minHeight: 38 }}
            value={locale}
            onChange={(event) => {
              if (isLocale(event.target.value)) setLocale(event.target.value);
            }}
          >
            <option value="en">EN</option>
            <option value="so">SO</option>
          </select>
        </label>
      </header>

      <section className="dk-card" style={{ padding: 24, display: 'grid', gap: 16 }}>
        <h2 className="dk-h2" style={{ margin: 0 }}>Brand Logo & Icon Motifs</h2>
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center' }}>
          <Logo variant="emerald" />
          <Logo variant="accent" wordmark={false} />
          <Logo variant="mint" wordmark={false} />
          <Logo variant="navy" wordmark={false} />
          <div style={{ background: '#064E3B', padding: '10px 16px', borderRadius: 12 }}>
            <Logo variant="inverted" size="sm" />
          </div>
        </div>
      </section>

      <section className="dk-card" style={{ padding: 24, display: 'grid', gap: 16 }}>
        <h2 className="dk-h2" style={{ margin: 0 }}>Color Tokens & Typography</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 12 }}>
          {swatches.map((swatch) => (
            <div key={swatch.name} style={{ border: '1px solid #E2E8F0', borderRadius: 12, padding: 10, background: '#FFFFFF' }}>
              <div style={{ height: 42, borderRadius: 8, background: swatch.hex, border: '1px solid #E2E8F0' }} />
              <div style={{ fontSize: 12, fontWeight: 600, color: '#0F172A', marginTop: 8 }}>{swatch.name}</div>
              <div style={{ fontSize: 11, color: '#64748B', fontFamily: 'monospace' }}>{swatch.hex}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gap: 6, borderTop: '1px solid #E2E8F0', paddingTop: 14 }}>
          <div className="dk-display">Display — Inter Bold</div>
          <div className="dk-h1">Heading 1 — Inter Bold</div>
          <div className="dk-h2">Heading 2 — Inter Semibold</div>
          <div className="dk-body">Body Text — Inter Regular</div>
          <div className="dk-caption">Caption — Inter Medium</div>
          <div className="dk-price">$1,248.00 — Tabular Financial Numerals</div>
        </div>
      </section>

      <section className="dk-card" style={{ padding: 24, display: 'grid', gap: 16 }}>
        <h2 className="dk-h2" style={{ margin: 0 }}>Buttons & Inputs</h2>
        <SearchBar placeholder={t('searchPlaceholder')} variant="header" label={t('search')} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="primary">Primary</Button>
          <Button variant="accent">Accent</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button disabled>Disabled</Button>
        </div>
        <div style={{ display: 'grid', gap: 12, maxWidth: 440 }}>
          <TextField id="name" label="Business name" placeholder="Dukaamo Shop" helperText="Public shop display name" />
          <TextField id="bad" label="Phone" error="Enter a valid phone number" defaultValue="12" />
          <SelectField id="city" label="City" defaultValue="mogadishu">
            <option value="mogadishu">Mogadishu</option>
            <option value="hargeisa">Hargeisa</option>
          </SelectField>
          <DateField id="from" label="Start date" />
          <UploadField id="logo" label="Shop logo" helperText="PNG, JPG or WebP up to 5MB" />
        </div>
      </section>

      <section className="dk-card" style={{ padding: 24, display: 'grid', gap: 16 }}>
        <h2 className="dk-h2" style={{ margin: 0 }}>Badges, Cards & Marketplace Primitives</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <DiscountBadge percent={20} />
          <ChannelBadge channel="retail" locale={locale} />
          <ChannelBadge channel="wholesale" locale={locale} />
          <SponsoredBadge locale="en" />
          <SponsoredBadge locale="so" />
          <VerifiedBadge label={t('verifiedSeller')} />
          <Rating value={4.8} count={1200} />
          <PriceDisplay amount={299} compareAt={375} />
        </div>
        <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 4 }}>
          <CategoryCard label="Electronics" icon={<Headphones size={24} />} active />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          <ProductCard
            title="Example product card"
            channel="retail"
            price={299}
            compareAt={375}
            discountPercent={20}
            rating={4.8}
            reviewCount={1200}
            imageLabel="Example Image"
            sponsored
            locale={locale}
            onAddToCart={() => toast.show('Added example item', 'success')}
          />
          <ShopCard
            name="Example shop"
            category="Electronics"
            city="Mogadishu"
            rating={4.9}
            verifiedLabel={t('verifiedSeller')}
            sponsored
            locale={locale}
          />
          <RestaurantCard
            name="Example restaurant"
            area="Hodan, Mogadishu"
            rating={4.7}
            verifiedLabel={t('verifiedSeller')}
            locale={locale}
          />
          <KpiCard label="Example KPI" value="—" hint="Placeholder, not a balance" />
        </div>
      </section>

      <section className="dk-card" style={{ padding: 24, display: 'grid', gap: 16 }}>
        <h2 className="dk-h2" style={{ margin: 0 }}>Navigation, Data, Overlays & Feedback</h2>
        <FilterChips
          options={[
            { id: 'all', label: 'All' },
            { id: 'retail', label: t('retail') },
            { id: 'wholesale', label: t('wholesale') },
          ]}
        />
        <Tabs
          tabs={[
            { id: 'desc', label: 'Description', content: 'Description panel' },
            { id: 'spec', label: 'Specifications', content: 'Specifications panel' },
          ]}
        />
        <div>
          <Menu label="More actions" items={['Edit', 'Pause', 'Archive']} onSelect={(item) => toast.show(`Selected: ${item}`)} />
        </div>
        <DataTable columns={['Column', 'Status']} rows={[['Example row', 'Draft']]} />
        <Pagination page={page} pages={3} onPage={setPage} previousLabel={t('previous')} nextLabel={t('next')} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Dialog title="Dialog" triggerLabel="Open dialog" closeLabel={t('close')}>
            Dialog content
          </Dialog>
          <Drawer title="Filters" triggerLabel="Open drawer" closeLabel={t('close')}>
            Drawer content
          </Drawer>
          <ConfirmDialog
            title="Confirm action"
            body="This only demonstrates the confirmation dialog."
            confirmLabel={t('confirm')}
            cancelLabel={t('cancel')}
            onConfirm={() => toast.show('Confirmed', 'success')}
          />
          <Button variant="secondary" onClick={() => toast.show('Saved', 'success')}>
            Show toast
          </Button>
        </div>
        <div style={{ maxWidth: 380, border: '1px solid #E2E8F0', borderRadius: 16, overflow: 'hidden' }}>
          <BottomNav
            items={[
              { href: '#home', label: t('home'), icon: <Home size={18} />, current: true },
              { href: '#cat', label: t('categories'), icon: <Grid size={18} /> },
              { href: '#cart', label: t('cart'), icon: <ShoppingCart size={18} />, badge: 2 },
              { href: '#orders', label: t('orders'), icon: <Package size={18} /> },
              { href: '#profile', label: t('profile'), icon: <User size={18} /> },
            ]}
          />
        </div>
        <Skeleton height={48} />
        <EmptyState title={t('emptyTitle')} body={t('emptyBody')} />
        <ErrorState
          title={t('errorTitle')}
          body={t('errorBody')}
          retryLabel={t('retry')}
          onRetry={() => toast.show('Retry triggered', 'error')}
        />
      </section>

      {toast.message ? <Toast message={toast.message} tone={toast.tone} onClose={toast.clear} /> : null}
    </main>
  );
}
