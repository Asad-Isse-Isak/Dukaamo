import assert from 'node:assert/strict';
import test from 'node:test';
import { isLocale, locales, messageKeys, translate } from './i18n.ts';

test('English and Somali expose the exact same message keys', () => {
  const keys = messageKeys();
  assert.ok(keys.length >= 50);
  for (const key of keys) {
    assert.ok(translate('en', key).length > 0, `missing en translation for ${key}`);
    assert.ok(translate('so', key).length > 0, `missing so translation for ${key}`);
  }
});

test('supported locales are Somali and English', () => {
  assert.deepEqual([...locales], ['en', 'so']);
  assert.equal(isLocale('en'), true);
  assert.equal(isLocale('so'), true);
  assert.equal(isLocale('fr'), false);
});

test('sponsored labels cover English and Somali disclosures', () => {
  assert.equal(translate('en', 'sponsored'), 'Sponsored');
  assert.equal(translate('so', 'sponsoredSo'), 'Xayeysiis');
});

test('Phase 12 search and discovery bilingual labels are present', () => {
  assert.equal(translate('en', 'filtersLabel'), 'Filters');
  assert.equal(translate('so', 'filtersLabel'), 'Shaandhaynta');
  assert.equal(translate('en', 'suggestionsLabel'), 'Suggestions');
  assert.equal(translate('so', 'suggestionsLabel'), 'Soo-jeedinno');
  assert.equal(translate('en', 'allLabel'), 'All');
  assert.equal(translate('so', 'allLabel'), 'Dhammaan');
  assert.ok(translate('en', 'searchAllPlaceholder').length > 0);
  assert.ok(translate('so', 'searchAllPlaceholder').length > 0);
});

test('Phase 13 cart and wishlist bilingual labels are present', () => {
  assert.equal(translate('en', 'cartTitle'), 'Shopping Cart');
  assert.equal(translate('so', 'cartTitle'), 'Shanta Iibka');
  assert.equal(translate('en', 'wishlistTitle'), 'My Wishlist');
  assert.equal(translate('so', 'wishlistTitle'), 'Liiska Rabitaankayga');
  assert.equal(translate('en', 'cartHasIssues'), 'Some items need attention before checkout');
  assert.equal(translate('en', 'viewWishlist'), 'View Wishlist');
  assert.equal(translate('so', 'viewWishlist'), 'Eeg Liiska Rabitaanka');
  assert.equal(translate('en', 'issueMoqNotMet'), 'Below minimum order quantity');
  assert.equal(translate('en', 'moveToCart'), 'Move to Cart');
  assert.equal(translate('so', 'moveToCart'), 'U rar Shanta');
  assert.ok(translate('en', 'signInToAddCart').length > 0);
  assert.ok(translate('so', 'signInToAddCart').length > 0);
});

test('Phase 14 checkout and order management bilingual labels are present', () => {
  assert.equal(translate('en', 'ordersTitle'), 'My Orders');
  assert.equal(translate('so', 'ordersTitle'), 'Dalabyadayda');
  assert.equal(translate('en', 'checkoutTitle'), 'Checkout');
  assert.equal(translate('so', 'checkoutTitle'), 'Lacag-bixin');
  assert.equal(translate('en', 'placeOrder'), 'Place Order');
  assert.equal(translate('so', 'placeOrder'), 'Samee Dalab');
  assert.equal(translate('en', 'sellerOrdersTitle'), 'Orders to Fulfill');
  assert.equal(translate('so', 'sellerOrdersTitle'), 'Dalabyada la Buuxinayo');
  assert.equal(translate('en', 'statusPendingPayment'), 'Pending Payment');
  assert.equal(translate('so', 'statusPendingPayment'), 'Sugaya Lacag-bixin');
  assert.equal(translate('en', 'statusCompleted'), 'Completed');
  assert.equal(translate('so', 'statusCompleted'), 'La Dhammeeyay');
  assert.ok(translate('en', 'orderTimelineLabel').length > 0);
  assert.ok(translate('so', 'orderTimelineLabel').length > 0);
});

test('Phase 15 payment, escrow and admin reconciliation bilingual labels are present', () => {
  assert.equal(translate('en', 'paymentTitle'), 'Payment');
  assert.equal(translate('so', 'paymentTitle'), 'Lacag-bixin');
  assert.equal(translate('en', 'payNow'), 'Pay now');
  assert.equal(translate('so', 'payNow'), 'Hadda bixi');
  assert.equal(translate('en', 'paymentProviderWaafipay'), 'WaafiPay (EVC / eDahab)');
  assert.equal(translate('so', 'paymentProviderWaafipay'), 'WaafiPay (EVC / eDahab)');
  assert.equal(translate('en', 'escrowStatusLabel'), 'Escrow');
  assert.equal(translate('so', 'escrowStatusLabel'), 'Amaano');
  assert.equal(translate('en', 'escrowHeld'), 'Held in escrow');
  assert.equal(translate('so', 'escrowHeld'), 'Amaano La Hayo');
  assert.equal(translate('en', 'adminPaymentsTitle'), 'Payments');
  assert.equal(translate('so', 'adminPaymentsTitle'), 'Lacag-bixinnada');
  assert.equal(translate('en', 'reconcileAction'), 'Reconcile');
  assert.equal(translate('so', 'reconcileAction'), 'Isku-dubarid');
  assert.equal(translate('en', 'refundAction'), 'Refund');
  assert.equal(translate('so', 'refundAction'), 'Lacag-celin');
  assert.equal(translate('en', 'releaseEscrowAction'), 'Release escrow');
  assert.equal(translate('so', 'releaseEscrowAction'), 'Sii daa amaano');
  assert.ok(translate('en', 'adminOnlyPayments').length > 0);
  assert.ok(translate('so', 'adminOnlyPayments').length > 0);
});

test('Phase 16 ledger and escrow settlement bilingual labels are present', () => {
  assert.equal(translate('en', 'adminLedgerTitle'), 'Ledger & Escrow');
  assert.equal(translate('so', 'adminLedgerTitle'), 'Diiwaanka Lacagta & Amaanada');
  assert.equal(translate('en', 'ledgerAccountsTitle'), 'Ledger accounts');
  assert.equal(translate('so', 'ledgerAccountsTitle'), 'Akoonnada diiwaanka');
  assert.equal(translate('en', 'ledgerTransactionsTitle'), 'Journals');
  assert.equal(translate('so', 'ledgerTransactionsTitle'), 'Diiwaannada');
  assert.equal(translate('en', 'ledgerEscrowTitle'), 'Escrow settlement');
  assert.equal(translate('so', 'ledgerEscrowTitle'), 'Hagaajinta amaanada');
  assert.equal(translate('en', 'escrowEligibilityLabel'), 'Settlement eligibility');
  assert.equal(translate('so', 'escrowEligibilityLabel'), 'U-qalmitaanka hagaajinta');
  assert.equal(translate('en', 'escrowDisputeAction'), 'Flag dispute');
  assert.equal(translate('so', 'escrowDisputeAction'), 'Calaamadee khilaaf');
  assert.equal(translate('en', 'escrowRecordDisputed'), 'Disputed');
  assert.equal(translate('so', 'escrowRecordDisputed'), 'Khilaaf');
  assert.ok(translate('en', 'ledgerAccountTypeEscrowLiability').length > 0);
  assert.ok(translate('so', 'ledgerAccountTypeEscrowLiability').length > 0);
  assert.ok(translate('en', 'ledgerReferenceEscrowRelease').length > 0);
  assert.ok(translate('so', 'ledgerReferenceEscrowRelease').length > 0);
  assert.ok(translate('en', 'escrowDisputeNotice').length > 0);
  assert.ok(translate('so', 'escrowDisputeNotice').length > 0);
});
