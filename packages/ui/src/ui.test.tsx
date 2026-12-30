import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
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
  Sidebar,
  Skeleton,
  SponsoredBadge,
  Tabs,
  TextField,
  Toast,
  TopNav,
  UploadField,
  VerifiedBadge,
} from './index';

test('Logo renders DUKAAMO wordmark, tagline, and shopping-bag SVG', () => {
  const html = renderToStaticMarkup(<Logo variant="emerald" />);
  assert.ok(html.includes('DUKAAMO'));
  assert.ok(html.includes('Your Market. Your Choice.'));
  assert.ok(html.includes('<svg'));

  const inverted = renderToStaticMarkup(<Logo inverted wordmark={false} />);
  assert.ok(inverted.includes('<svg'));
  assert.ok(!inverted.includes('DUKAAMO'));
});

test('Buttons and form fields render variants, disabled, and accessible error states', () => {
  const btnHtml = renderToStaticMarkup(
    <div>
      <Button variant="primary">Save</Button>
      <Button variant="accent" size="lg">Go</Button>
      <Button disabled>Blocked</Button>
    </div>,
  );
  assert.ok(btnHtml.includes('dk-btn-primary'));
  assert.ok(btnHtml.includes('dk-btn-accent'));
  assert.ok(btnHtml.includes('disabled'));

  const fieldHtml = renderToStaticMarkup(
    <div>
      <TextField id="phone" label="Phone" error="Invalid phone" />
      <SelectField id="city" label="City">
        <option value="mogadishu">Mogadishu</option>
      </SelectField>
      <SearchBar placeholder="Search for products..." />
      <DateField id="date" label="Start date" />
      <UploadField id="upload" label="Logo" />
    </div>,
  );
  assert.ok(fieldHtml.includes('aria-invalid="true"'));
  assert.ok(fieldHtml.includes('Invalid phone'));
  assert.ok(fieldHtml.includes('role="search"'));
  assert.ok(fieldHtml.includes('type="date"'));
  assert.ok(fieldHtml.includes('type="file"'));
});

test('Badges, ratings, price displays, and domain cards render bilingual and tabular formats', () => {
  const html = renderToStaticMarkup(
    <div>
      <DiscountBadge percent={20} />
      <ChannelBadge channel="retail" locale="en" />
      <ChannelBadge channel="wholesale" locale="so" />
      <SponsoredBadge locale="en" />
      <SponsoredBadge locale="so" />
      <VerifiedBadge label="Verified Seller" />
      <Rating value={4.8} count={1200} />
      <PriceDisplay amount={299} compareAt={375} />
      <CategoryCard label="Electronics" icon={<span>Icon</span>} />
      <ProductCard
        title="Example Item"
        channel="wholesale"
        price={11}
        compareAt={15}
        discountPercent={25}
        rating={4.7}
        reviewCount={42}
        imageLabel="Preview"
        sponsored
        locale="so"
      />
      <ShopCard name="Example Shop" category="Electronics" city="Mogadishu" verifiedLabel="Verified" />
      <RestaurantCard name="Example Restaurant" area="Hodan" rating={4.9} />
      <KpiCard label="Total Sales" value="—" trend="Awaiting ledger" />
    </div>,
  );
  assert.ok(html.includes('-20%'));
  assert.ok(html.includes('Retail'));
  assert.ok(html.includes('Jumlo'));
  assert.ok(html.includes('Sponsored'));
  assert.ok(html.includes('Xayeysiis'));
  assert.ok(html.includes('$299.00'));
  assert.ok(html.includes('$375.00'));
  assert.ok(html.includes('Example Shop'));
  assert.ok(html.includes('Example Restaurant'));
});

test('Navigation, data display, overlays, and feedback states render semantic markup', () => {
  const html = renderToStaticMarkup(
    <div>
      <TopNav links={[{ href: '/', label: 'Home', current: true }]} />
      <Sidebar title="Seller Center" items={[{ href: '/seller', label: 'Dashboard', current: true }]} />
      <BottomNav items={[{ href: '/', label: 'Home', badge: 2, current: true }]} />
      <Breadcrumbs items={[{ href: '/', label: 'Home' }, { label: 'Catalog' }]} />
      <DataTable columns={['Name', 'Status']} rows={[['Item A', 'Draft']]} />
      <Pagination page={1} pages={3} onPage={() => {}} />
      <FilterChips options={[{ id: 'all', label: 'All' }]} />
      <Tabs tabs={[{ id: 't1', label: 'Tab 1', content: 'Body 1' }]} />
      <Menu label="Actions" items={['Edit']} />
      <Dialog title="Info" triggerLabel="Open">Details</Dialog>
      <ConfirmDialog title="Confirm" body="Proceed?" confirmLabel="Yes" cancelLabel="No" onConfirm={() => {}} />
      <Drawer title="Filters" triggerLabel="Filter">Filter panel</Drawer>
      <Skeleton height={24} />
      <EmptyState title="Empty" body="No records" />
      <ErrorState title="Error" body="Failed" retryLabel="Retry" onRetry={() => {}} />
      <Toast message="Saved" tone="success" onClose={() => {}} />
    </div>,
  );
  assert.ok(html.includes('aria-label="Primary"'));
  assert.ok(html.includes('aria-label="Seller Center"'));
  assert.ok(html.includes('aria-label="Mobile"'));
  assert.ok(html.includes('aria-label="Breadcrumb"'));
  assert.ok(html.includes('<table'));
  assert.ok(html.includes('aria-label="Pagination"'));
  assert.ok(html.includes('role="tablist"'));
  assert.ok(html.includes('aria-modal="true"'));
  assert.ok(html.includes('role="alert"'));
  assert.ok(html.includes('dk-toast-success'));
});
