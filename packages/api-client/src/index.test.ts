import assert from 'node:assert/strict';
import test from 'node:test';
import { createApiClient, DukaamoApiError, resolveMobileApiOrigin } from './index.ts';

test('getHealth calls versioned health endpoint', async () => {
  const client = createApiClient('http://localhost:4000');
  let requested = '';
  const stub = new (client.constructor as typeof import('./index.ts').DukaamoApiClient)({
    baseUrl: 'http://localhost:4000',
    fetchImpl: async (input) => {
      requested = String(input);
      return new Response(
        JSON.stringify({
          status: 'ok',
          service: 'dukaamo-api',
          version: '0.1.0',
          timestamp: '2026-01-01T00:00:00.000Z',
        }),
        { status: 200 },
      );
    },
  });

  const result = await stub.getHealth();
  assert.equal(requested, 'http://localhost:4000/api/v1/health');
  assert.equal(result.status, 'ok');
});

test('default fetch implementation is bound to the global receiver', async () => {
  const { DukaamoApiClient } = await import('./index.ts');
  const originalFetch = globalThis.fetch;
  let fetchReceiver: unknown;
  globalThis.fetch = function (this: unknown) {
    fetchReceiver = this;
    return Promise.resolve(
      new Response(JSON.stringify({ status: 'ok' }), { status: 200 }),
    );
  } as typeof fetch;

  try {
    const client = new DukaamoApiClient({ baseUrl: 'http://localhost:4000' });
    await client.getHealth();
    assert.equal(fetchReceiver, globalThis);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('mobile API origin uses the Expo host instead of device-local localhost', () => {
  assert.equal(
    resolveMobileApiOrigin('http://localhost:4000/api/v1', '192.168.1.40:8081', 'android'),
    'http://192.168.1.40:4000',
  );
  assert.equal(resolveMobileApiOrigin(undefined, undefined, 'android'), 'http://10.0.2.2:4000');
  assert.equal(
    resolveMobileApiOrigin('http://localhost:4000', 'expo.dev:8081', 'android'),
    'http://10.0.2.2:4000',
  );
  assert.equal(
    resolveMobileApiOrigin('https://api.dukaamo.so/api/v1', undefined, 'ios'),
    'https://api.dukaamo.so',
  );
});

test('getPlatformInfo parses platform metadata and DukaamoApiError captures correlationId', async () => {
  const { DukaamoApiClient } = await import('./index.ts');
  const okClient = new DukaamoApiClient({
    baseUrl: 'http://localhost:4000',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          service: 'dukaamo-api',
          apiVersion: 'v1',
          environment: 'test',
          locales: ['en', 'so'],
          defaultCurrency: 'USD',
          featureFlags: [],
          timestamp: '2026-01-01T00:00:00.000Z',
        }),
        { status: 200 },
      ),
  });
  const info = await okClient.getPlatformInfo();
  assert.equal(info.apiVersion, 'v1');
  assert.deepEqual(info.locales, ['en', 'so']);

  const errClient = new DukaamoApiClient({
    baseUrl: 'http://localhost:4000',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          code: 'SERVICE_UNAVAILABLE',
          message: 'Database offline',
          correlationId: 'corr-1234',
        }),
        { status: 503 },
      ),
  });
  await assert.rejects(
    () => errClient.getReadiness(),
    (err: unknown) => {
      assert.ok(err instanceof DukaamoApiError);
      assert.equal(err.status, 503);
      assert.equal(err.code, 'SERVICE_UNAVAILABLE');
      assert.equal(err.correlationId, 'corr-1234');
      return true;
    },
  );
});

test('listFeatureFlags calls the paginated public flags endpoint', async () => {
  const { DukaamoApiClient } = await import('./index.ts');
  let requested = '';
  const client = new DukaamoApiClient({
    baseUrl: 'http://localhost:4000',
    fetchImpl: async (input) => {
      requested = String(input);
      return new Response(
        JSON.stringify({
          items: [{ key: 'seller_onboarding', enabled: true, description: null }],
          meta: { page: 2, limit: 5, total: 6, totalPages: 2 },
        }),
        { status: 200 },
      );
    },
  });

  const flags = await client.listFeatureFlags({ page: 2, limit: 5 });
  assert.equal(requested, 'http://localhost:4000/api/v1/platform/flags?page=2&limit=5');
  assert.equal(flags.items[0].key, 'seller_onboarding');
});

test('retries an unauthorized request once after refreshing the session', async () => {
  const { DukaamoApiClient } = await import('./index.ts');
  let requests = 0;
  let refreshes = 0;
  const client = new DukaamoApiClient({
    baseUrl: 'http://localhost:4000',
    onUnauthorized: async (path) => {
      refreshes += 1;
      assert.equal(path, '/auth/me');
      return true;
    },
    fetchImpl: async () => {
      requests += 1;
      return requests === 1
        ? new Response(JSON.stringify({ code: 'UNAUTHORIZED', message: 'Expired' }), {
            status: 401,
          })
        : new Response(JSON.stringify({ user: { id: 'user-1' }, sessionId: 'session-1' }), {
            status: 200,
          });
    },
  });

  const result = await client.me();
  assert.equal(result.sessionId, 'session-1');
  assert.equal(requests, 2);
  assert.equal(refreshes, 1);
});

test('auth client attaches bearer and CSRF headers for protected mutations', async () => {
  const { DukaamoApiClient } = await import('./index.ts');
  let capturedHeaders: Record<string, string> = {};
  let capturedCredentials: unknown;

  const client = new DukaamoApiClient({
    baseUrl: 'http://localhost:4000',
    useCookies: true,
    getAccessToken: () => 'access-jwt-123',
    getCsrfToken: () => 'csrf-abc-999',
    fetchImpl: async (_input, init) => {
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      capturedCredentials = init?.credentials;
      return new Response(JSON.stringify({ mfaEnabled: true }), { status: 200 });
    },
  });

  const res = await client.enableMfa('123456');
  assert.equal(res.mfaEnabled, true);
  assert.equal(capturedCredentials, 'include');
  assert.equal(capturedHeaders.Authorization, 'Bearer access-jwt-123');
  assert.equal(capturedHeaders['X-CSRF-Token'], 'csrf-abc-999');
});

test('profile client fetches localization catalog and manages Somalia addresses', async () => {
  const { DukaamoApiClient } = await import('./index.ts');
  const calls: Array<{ url: string; method?: string }> = [];

  const client = new DukaamoApiClient({
    baseUrl: 'http://localhost:4000',
    getAccessToken: () => 'token-123',
    fetchImpl: async (input, init) => {
      calls.push({ url: String(input), method: init?.method });
      if (String(input).endsWith('/profile/localization')) {
        return new Response(
          JSON.stringify({
            locales: ['en', 'so'],
            defaultLocale: 'en',
            defaultCurrency: 'USD',
            countryCode: 'SO',
            regions: [{ code: 'BN', nameEn: 'Banadir', nameSo: 'Banaadir', cities: ['Mogadishu'] }],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ id: 'addr-1', isDefault: true }), { status: 200 });
    },
  });

  const loc = await client.getLocalizationCatalog();
  assert.equal(loc.countryCode, 'SO');
  assert.equal(loc.regions[0].nameEn, 'Banadir');

  const addr = await client.setDefaultAddress('addr-1');
  assert.equal(addr.isDefault, true);
  assert.equal(calls[1].url, 'http://localhost:4000/api/v1/profile/addresses/addr-1/default');
  assert.equal(calls[1].method, 'POST');
});

test('businesses client queries public shops/restaurants and manages seller storefront & admin visibility', async () => {
  const { DukaamoApiClient } = await import('./index.ts');
  const calls: Array<{ url: string; method?: string }> = [];

  const client = new DukaamoApiClient({
    baseUrl: 'http://localhost:4000',
    getAccessToken: () => 'token-123',
    fetchImpl: async (input, init) => {
      calls.push({ url: String(input), method: init?.method });
      return new Response(
        JSON.stringify({
          items: [],
          meta: { page: 1, limit: 20, total: 0, totalPages: 1 },
        }),
        { status: 200 },
      );
    },
  });

  await client.listPublicShops({ city: 'Mogadishu', wholesaleOnly: true });
  await client.upsertMyShopProfile('biz-1', {
    displayName: 'Banadir Mart',
    region: 'Banadir',
    city: 'Mogadishu',
    addressLine: 'Maka Al Mukarama',
    isPublished: true,
  });
  await client.adminUpdateBusinessVisibility('biz-1', {
    isPubliclyActive: false,
    reason: 'Compliance check',
  });

  assert.equal(
    calls[0].url,
    'http://localhost:4000/api/v1/businesses/shops?city=Mogadishu&wholesaleOnly=true',
  );
  assert.equal(calls[1].url, 'http://localhost:4000/api/v1/seller/businesses/biz-1/shop');
  assert.equal(calls[1].method, 'PUT');
  assert.equal(calls[2].url, 'http://localhost:4000/api/v1/admin/businesses/biz-1/visibility');
  assert.equal(calls[2].method, 'PATCH');
});

test('media client requests signed upload signature, confirms upload, and requests private access URL', async () => {
  const { DukaamoApiClient } = await import('./index.ts');
  const calls: Array<{ url: string; method?: string }> = [];

  const client = new DukaamoApiClient({
    baseUrl: 'http://localhost:4000',
    getAccessToken: () => 'token-123',
    fetchImpl: async (input, init) => {
      calls.push({ url: String(input), method: init?.method });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });

  await client.getMediaConfigStatus();
  await client.createMediaUploadSignature({
    purpose: 'KYC_DOCUMENT',
    applicationId: 'app-1',
    fileName: 'license.pdf',
    mimeType: 'application/pdf',
    byteSize: 4096,
  });
  await client.confirmMediaUpload('asset-1', {
    cloudinaryVersion: '1700000000',
    cloudinarySignature: 'a'.repeat(40),
    format: 'pdf',
    byteSize: 4096,
  });
  await client.getMediaAccessUrl('asset-1');

  assert.equal(calls[0].url, 'http://localhost:4000/api/v1/media/config-status');
  assert.equal(calls[1].url, 'http://localhost:4000/api/v1/media/upload-signature');
  assert.equal(calls[1].method, 'POST');
  assert.equal(calls[2].url, 'http://localhost:4000/api/v1/media/asset-1/confirm');
  assert.equal(calls[3].url, 'http://localhost:4000/api/v1/media/asset-1/access-url');
  assert.equal(calls[3].method, 'GET');
});

test('cart and wishlist client hit the authenticated marketplace endpoints', async () => {
  const { DukaamoApiClient } = await import('./index.ts');
  const calls: Array<{ url: string; method?: string }> = [];

  const client = new DukaamoApiClient({
    baseUrl: 'http://localhost:4000',
    getAccessToken: () => 'token-123',
    fetchImpl: async (input, init) => {
      calls.push({ url: String(input), method: init?.method });
      const body = String(input).endsWith('/cart') || String(input).includes('/cart')
        ? { id: 'cart-1', currency: 'USD', distinctItemCount: 0, totalItemCount: 0, subtotal: 0, hasIssues: false, groups: [], updatedAt: null }
        : { id: 'wl-1', itemCount: 0, items: [], updatedAt: null };
      return new Response(JSON.stringify(body), { status: 200 });
    },
  });

  await client.getCart();
  await client.addCartItem({ productId: 'p-1' });
  await client.updateCartItem('item-1', { quantity: 3 });
  await client.removeCartItem('item-1');
  await client.clearCart();
  await client.getWishlist();
  await client.addWishlistItem({ productId: 'p-1' });
  await client.removeWishlistItem('wl-item-1');

  assert.equal(calls[0].url, 'http://localhost:4000/api/v1/cart');
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[1].url, 'http://localhost:4000/api/v1/cart/items');
  assert.equal(calls[1].method, 'POST');
  assert.equal(calls[2].url, 'http://localhost:4000/api/v1/cart/items/item-1');
  assert.equal(calls[2].method, 'PATCH');
  assert.equal(calls[3].url, 'http://localhost:4000/api/v1/cart/items/item-1');
  assert.equal(calls[3].method, 'DELETE');
  assert.equal(calls[4].url, 'http://localhost:4000/api/v1/cart');
  assert.equal(calls[4].method, 'DELETE');
  assert.equal(calls[5].url, 'http://localhost:4000/api/v1/wishlist');
  assert.equal(calls[5].method, 'GET');
  assert.equal(calls[6].url, 'http://localhost:4000/api/v1/wishlist/items');
  assert.equal(calls[6].method, 'POST');
  assert.equal(calls[7].url, 'http://localhost:4000/api/v1/wishlist/items/wl-item-1');
  assert.equal(calls[7].method, 'DELETE');
});

test('checkout and order management client hit the buyer, seller and admin endpoints', async () => {
  const { DukaamoApiClient } = await import('./index.ts');
  const calls: Array<{ url: string; method?: string }> = [];

  const client = new DukaamoApiClient({
    baseUrl: 'http://localhost:4000',
    getAccessToken: () => 'token-123',
    fetchImpl: async (input, init) => {
      calls.push({ url: String(input), method: init?.method });
      return new Response(JSON.stringify({ orders: [] }), { status: 200 });
    },
  });

  await client.checkoutCart({ deliveryAddressId: 'addr-1' });
  await client.listMyOrders({ limit: 10 });
  await client.getMyOrder('ord-1');
  await client.cancelMyOrder('ord-1', { reason: 'changed mind' });
  await client.confirmOrderDelivery('ord-1');
  await client.listSellerOrders();
  await client.getSellerOrder('ord-1');
  await client.transitionSellerOrder('ord-1', { status: 'CONFIRMED' });
  await client.listAdminOrders({ limit: 5 });
  await client.getAdminOrder('ord-1');
  await client.transitionAdminOrder('ord-1', { status: 'CANCELLED' });

  assert.equal(calls[0].url, 'http://localhost:4000/api/v1/orders/checkout');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[1].url, 'http://localhost:4000/api/v1/orders?limit=10');
  assert.equal(calls[1].method, 'GET');
  assert.equal(calls[2].url, 'http://localhost:4000/api/v1/orders/ord-1');
  assert.equal(calls[2].method, 'GET');
  assert.equal(calls[3].url, 'http://localhost:4000/api/v1/orders/ord-1/cancel');
  assert.equal(calls[3].method, 'POST');
  assert.equal(calls[4].url, 'http://localhost:4000/api/v1/orders/ord-1/confirm-delivery');
  assert.equal(calls[4].method, 'POST');
  assert.equal(calls[5].url, 'http://localhost:4000/api/v1/seller/orders');
  assert.equal(calls[5].method, 'GET');
  assert.equal(calls[6].url, 'http://localhost:4000/api/v1/seller/orders/ord-1');
  assert.equal(calls[6].method, 'GET');
  assert.equal(calls[7].url, 'http://localhost:4000/api/v1/seller/orders/ord-1/status');
  assert.equal(calls[7].method, 'PATCH');
  assert.equal(calls[8].url, 'http://localhost:4000/api/v1/admin/orders?limit=5');
  assert.equal(calls[8].method, 'GET');
  assert.equal(calls[9].url, 'http://localhost:4000/api/v1/admin/orders/ord-1');
  assert.equal(calls[9].method, 'GET');
  assert.equal(calls[10].url, 'http://localhost:4000/api/v1/admin/orders/ord-1/status');
  assert.equal(calls[10].method, 'PATCH');
});

test('payment client hits buyer, webhook-safe and admin-only payment endpoints', async () => {
  const { DukaamoApiClient } = await import('./index.ts');
  const calls: Array<{ url: string; method?: string }> = [];

  const client = new DukaamoApiClient({
    baseUrl: 'http://localhost:4000',
    getAccessToken: () => 'token-123',
    fetchImpl: async (input, init) => {
      calls.push({ url: String(input), method: init?.method });
      if (String(input).includes('/admin/payments') && init?.method === undefined) {
        return new Response(
          JSON.stringify({ items: [], meta: { page: 1, limit: 5, total: 0, totalPages: 1 } }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ id: 'pay-1', status: 'SUCCEEDED' }), { status: 200 });
    },
  });

  await client.initiateOrderPayment('ord-1', { provider: 'WAAFIPAY', payerNumber: '612345678' });
  await client.getOrderPayment('ord-1');
  await client.listAdminPayments({ status: 'SUCCEEDED', limit: 5 });
  await client.getAdminPayment('pay-1');
  await client.reconcilePayment('pay-1', { status: 'SUCCEEDED', note: 'settled' });
  await client.refundPayment('pay-1', { amount: 10 });
  await client.releasePaymentEscrow('pay-1', {});

  assert.equal(calls[0].url, 'http://localhost:4000/api/v1/payments/orders/ord-1/initiate');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[1].url, 'http://localhost:4000/api/v1/payments/orders/ord-1');
  assert.equal(calls[1].method, 'GET');
  assert.equal(calls[2].url, 'http://localhost:4000/api/v1/admin/payments?status=SUCCEEDED&limit=5');
  assert.equal(calls[2].method, 'GET');
  assert.equal(calls[3].url, 'http://localhost:4000/api/v1/admin/payments/pay-1');
  assert.equal(calls[3].method, 'GET');
  assert.equal(calls[4].url, 'http://localhost:4000/api/v1/admin/payments/pay-1/reconcile');
  assert.equal(calls[4].method, 'POST');
  assert.equal(calls[5].url, 'http://localhost:4000/api/v1/admin/payments/pay-1/refund');
  assert.equal(calls[5].method, 'POST');
  assert.equal(calls[6].url, 'http://localhost:4000/api/v1/admin/payments/pay-1/release-escrow');
  assert.equal(calls[6].method, 'POST');
});

test('ledger client hits admin-only double-entry and escrow settlement endpoints', async () => {
  const { DukaamoApiClient } = await import('./index.ts');
  const calls: Array<{ url: string; method?: string }> = [];

  const client = new DukaamoApiClient({
    baseUrl: 'http://localhost:4000',
    getAccessToken: () => 'token-123',
    fetchImpl: async (input, init) => {
      calls.push({ url: String(input), method: init?.method });
      if (String(input).includes('/admin/ledger/transactions?') || String(input).includes('/admin/ledger/escrow?')) {
        return new Response(
          JSON.stringify({ items: [], meta: { page: 1, limit: 5, total: 0, totalPages: 1 } }),
          { status: 200 },
        );
      }
      if (String(input).endsWith('/accounts')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(JSON.stringify({ id: 'rec-1', status: 'DISPUTED' }), { status: 200 });
    },
  });

  await client.listLedgerAccounts();
  await client.listLedgerTransactions({ referenceType: 'PAYMENT', limit: 5 });
  await client.getLedgerTransaction('txn-1');
  await client.listEscrowRecords({ status: 'HELD', limit: 5 });
  await client.getEscrowEligibility('pay-1');
  await client.flagEscrowDispute('pay-1', { reason: 'Buyer complaint' });

  assert.equal(calls[0].url, 'http://localhost:4000/api/v1/admin/ledger/accounts');
  assert.equal(calls[0].method, 'GET');
  assert.equal(
    calls[1].url,
    'http://localhost:4000/api/v1/admin/ledger/transactions?referenceType=PAYMENT&limit=5',
  );
  assert.equal(calls[1].method, 'GET');
  assert.equal(calls[2].url, 'http://localhost:4000/api/v1/admin/ledger/transactions/txn-1');
  assert.equal(calls[2].method, 'GET');
  assert.equal(calls[3].url, 'http://localhost:4000/api/v1/admin/ledger/escrow?status=HELD&limit=5');
  assert.equal(calls[3].method, 'GET');
  assert.equal(calls[4].url, 'http://localhost:4000/api/v1/admin/ledger/escrow/pay-1/eligibility');
  assert.equal(calls[4].method, 'GET');
  assert.equal(calls[5].url, 'http://localhost:4000/api/v1/admin/ledger/escrow/pay-1/dispute');
  assert.equal(calls[5].method, 'POST');
});
