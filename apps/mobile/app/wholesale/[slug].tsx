import { useCallback, useEffect, useState } from 'react';
import { Link, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import type { ProductQuoteDto, ProductSummaryDto, SupplierDetailDto } from '@dukaamo/types';
import { radii } from '@dukaamo/design-tokens';
import { translate } from '@dukaamo/shared';
import { DukaamoApiError } from '@dukaamo/api-client';
import {
  MobileButton,
  MobileChannelBadge,
  MobileDrawer,
  MobileEmpty,
  MobileLogo,
  MobileSkeleton,
  MobileTextField,
  MobileToast,
  MobileVerifiedBadge,
  useMobileToast,
} from '../../components/ui';
import { extractMobileError, mobileApi } from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

type Channel = 'wholesale' | 'retail';

function formatMoney(value: number, currency = 'USD'): string {
  return `${currency} ${value.toFixed(2)}`;
}

export default function MobileWholesaleStorefrontScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ slug?: string }>();
  const slug = params.slug ?? '';

  const [loading, setLoading] = useState(true);
  const [supplier, setSupplier] = useState<SupplierDetailDto | null>(null);
  const [supplierError, setSupplierError] = useState<string | null>(null);

  const [channel, setChannel] = useState<Channel>('wholesale');
  const [products, setProducts] = useState<ProductSummaryDto[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);

  const [selected, setSelected] = useState<ProductSummaryDto | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [quote, setQuote] = useState<ProductQuoteDto | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [targetPrice, setTargetPrice] = useState('');
  const [rfqMessage, setRfqMessage] = useState('');
  const [rfqSubmitting, setRfqSubmitting] = useState(false);
  const [requiresAuth, setRequiresAuth] = useState(false);
  const toast = useMobileToast();

  const loadSupplier = useCallback(async () => {
    if (!slug) {
      setLoading(false);
      setSupplierError('Missing supplier reference.');
      return;
    }
    setLoading(true);
    try {
      const res = await mobileApi.getWholesaleSupplier(slug);
      setSupplier(res);
      setSupplierError(null);
      setChannel(res.supportsWholesale ? 'wholesale' : 'retail');
    } catch (error) {
      setSupplier(null);
      setSupplierError(extractMobileError(error, 'Supplier unavailable'));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadSupplier();
  }, [loadSupplier]);

  useEffect(() => {
    if (!slug || !supplier) return;
    let active = true;
    setProductsLoading(true);
    mobileApi
      .listSupplierProducts(slug, { channel, limit: 60 })
      .then((res) => {
        if (active) setProducts(res.items);
      })
      .catch(() => {
        if (active) setProducts([]);
      })
      .finally(() => {
        if (active) setProductsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, supplier, channel]);

  const loadQuote = useCallback(
    async (product: ProductSummaryDto, qty: number) => {
      setQuoteLoading(true);
      setQuoteError(null);
      try {
        const res = await mobileApi.quoteProduct(product.id, { channel, quantity: qty });
        setQuote(res);
      } catch (error) {
        setQuote(null);
        setQuoteError(extractMobileError(error, 'Unable to price this quantity'));
      } finally {
        setQuoteLoading(false);
      }
    },
    [channel],
  );

  useEffect(() => {
    if (!selected) return;
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setQuote(null);
      return;
    }
    const timer = setTimeout(() => {
      void loadQuote(selected, Math.floor(qty));
    }, 350);
    return () => clearTimeout(timer);
  }, [selected, quantity, loadQuote]);

  function openProduct(product: ProductSummaryDto) {
    setSelected(product);
    setQuote(null);
    setQuoteError(null);
    setTargetPrice('');
    setRfqMessage('');
    setRequiresAuth(false);
    const suggested = channel === 'wholesale' && product.wholesaleMinQty ? product.wholesaleMinQty : 1;
    setQuantity(String(suggested));
  }

  async function submitRfq() {
    if (!selected) return;
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setQuoteError('Enter a valid quantity');
      return;
    }
    setRfqSubmitting(true);
    setRequiresAuth(false);
    try {
      const target = targetPrice.trim() ? Number(targetPrice) : undefined;
      await mobileApi.createRfq({
        productId: selected.id,
        quantity: Math.floor(qty),
        ...(target !== undefined && Number.isFinite(target) ? { targetUnitPrice: target } : {}),
        ...(rfqMessage.trim() ? { message: rfqMessage.trim() } : {}),
      });
      toast.show(translate('en', 'rfqCreatedNotice'), 'success');
      setSelected(null);
    } catch (error) {
      if (error instanceof DukaamoApiError && (error.status === 401 || error.status === 403)) {
        setRequiresAuth(true);
      } else {
        toast.show(extractMobileError(error, 'Could not send your request'), 'error');
      }
    } finally {
      setRfqSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <MobileLogo inverted={false} showTagline={false} />
          <Link href="/wholesale" style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
            ← {translate('en', 'supplierDirectory')}
          </Link>
        </View>

        {toast.message ? <MobileToast message={toast.message} tone={toast.tone} onClose={toast.clear} /> : null}

        {loading ? (
          <MobileSkeleton height={200} />
        ) : !supplier ? (
          <MobileEmpty title="Supplier unavailable" body={supplierError ?? 'This supplier is not published or verified.'} />
        ) : (
          <>
            <View style={{ backgroundColor: theme.primary, borderRadius: radii.lg, padding: 20, gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.white, fontSize: 20, fontWeight: '800' }}>{supplier.displayName}</Text>
                  {supplier.tagline ? (
                    <Text style={{ color: theme.mintBorder, fontSize: 13, marginTop: 2 }}>{supplier.tagline}</Text>
                  ) : null}
                </View>
                {supplier.isVerified ? <MobileVerifiedBadge label={translate('en', 'verifiedSupplier')} /> : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="location-outline" size={14} color={theme.mintBorder} />
                <Text style={{ color: theme.mintBorder, fontSize: 12 }}>
                  {supplier.city}, {supplier.region}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {supplier.supportsWholesale ? <MobileChannelBadge channel="wholesale" /> : null}
                {supplier.supportsRetail ? <MobileChannelBadge channel="retail" /> : null}
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              {([
                ...(supplier.supportsWholesale ? (['wholesale'] as const) : []),
                ...(supplier.supportsRetail ? (['retail'] as const) : []),
              ] as Channel[]).map((nextChannel) => {
                const active = channel === nextChannel;
                return (
                  <Pressable
                    key={nextChannel}
                    onPress={() => setChannel(nextChannel)}
                    style={{
                      flex: 1,
                      paddingVertical: 10,
                      borderRadius: radii.md,
                      alignItems: 'center',
                      backgroundColor: active ? theme.primary : theme.surface,
                      borderWidth: 1,
                      borderColor: active ? theme.primary : theme.border,
                    }}
                  >
                    <Text style={{ color: active ? theme.white : theme.text, fontWeight: '700' }}>
                      {translate('en', nextChannel)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {productsLoading ? (
              <MobileSkeleton height={120} />
            ) : products.length === 0 ? (
              <MobileEmpty title="No products" body="This supplier has no products in this channel yet." />
            ) : (
              products.map((product) => {
                const unitPrice = channel === 'wholesale' ? product.wholesalePrice : product.retailPrice;
                return (
                  <View
                    key={product.id}
                    style={{
                      backgroundColor: theme.surface,
                      padding: 16,
                      borderRadius: radii.lg,
                      borderWidth: 1,
                      borderColor: theme.border,
                      gap: 8,
                    }}
                  >
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{product.name}</Text>
                    {product.category ? (
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>{product.category.nameEn}</Text>
                    ) : null}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 16 }}>
                        {typeof unitPrice === 'number' ? formatMoney(unitPrice, product.currency) : translate('en', 'requestQuote')}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        {translate('en', 'availableQuantityLabel')}: {product.availableQty}
                      </Text>
                    </View>
                    {channel === 'wholesale' && product.wholesaleMinQty ? (
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        {translate('en', 'minOrderQtyLabel')}: {product.wholesaleMinQty}
                      </Text>
                    ) : null}
                    <MobileButton
                      label={translate('en', 'quoteCalculator')}
                      tone="secondary"
                      icon="calculator-outline"
                      onPress={() => openProduct(product)}
                    />
                  </View>
                );
              })
            )}
          </>
        )}

        <Link href="/wholesale" style={{ color: theme.primary, fontWeight: '700', marginTop: 6 }}>
          ← {translate('en', 'supplierDirectory')}
        </Link>
      </ScrollView>

      <MobileDrawer
        visible={selected !== null}
        title={selected?.name ?? ''}
        onClose={() => setSelected(null)}
      >
        {selected ? (
          <View style={{ gap: 12 }}>
            <MobileTextField
              label={translate('en', 'quantityLabel')}
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="number-pad"
              helperText={
                channel === 'wholesale' && selected.wholesaleMinQty
                  ? `${translate('en', 'minOrderQtyLabel')}: ${selected.wholesaleMinQty}`
                  : undefined
              }
            />

            {quoteError ? (
              <Text style={{ color: theme.error, fontSize: 12, fontWeight: '600' }}>{quoteError}</Text>
            ) : null}

            {quoteLoading ? (
              <MobileSkeleton height={100} />
            ) : quote ? (
              <View style={{ backgroundColor: theme.softMint, borderRadius: radii.md, padding: 14, gap: 6 }}>
                <Row label={translate('en', 'unitPriceLabel')} value={formatMoney(quote.unitPrice, quote.currency)} strong />
                <Row label={translate('en', 'subtotalLabel')} value={formatMoney(quote.subtotal, quote.currency)} strong />
                {quote.bulkDiscountPercent > 0 ? (
                  <Row label={translate('en', 'bulkDiscountLabel')} value={`${quote.bulkDiscountPercent.toFixed(2)}%`} />
                ) : null}
                <Row label={translate('en', 'minOrderQtyLabel')} value={String(quote.minOrderQty)} />
                <Row label={translate('en', 'availableQuantityLabel')} value={String(quote.availableQty)} />
                {!quote.inStock ? (
                  <Text style={{ color: theme.error, fontSize: 12, fontWeight: '700' }}>
                    {translate('en', 'notEnoughStock')}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <MobileTextField
              label={translate('en', 'targetPriceLabel')}
              value={targetPrice}
              onChangeText={setTargetPrice}
              keyboardType="number-pad"
            />
            <MobileTextField
              label={translate('en', 'rfqMessageLabel')}
              value={rfqMessage}
              onChangeText={setRfqMessage}
            />

            {requiresAuth ? (
              <Link href="/auth/login" style={{ color: theme.accent, fontWeight: '700', fontSize: 13 }}>
                {translate('en', 'signIn')} →
              </Link>
            ) : null}

            <MobileButton
              label={translate('en', 'submitRfq')}
              tone="primary"
              icon="send-outline"
              disabled={rfqSubmitting}
              onPress={() => void submitRfq()}
            />
          </View>
        ) : null}
      </MobileDrawer>
    </SafeAreaView>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text style={{ color: theme.textMuted, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: theme.primary, fontSize: strong ? 16 : 13, fontWeight: strong ? '800' : '600' }}>
        {value}
      </Text>
    </View>
  );
}
