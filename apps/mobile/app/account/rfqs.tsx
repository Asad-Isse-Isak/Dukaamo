import { useCallback, useEffect, useState } from 'react';
import { Link } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import type { QuotationStatus, RfqRequestDto, RfqStatus } from '@dukaamo/types';
import { radii } from '@dukaamo/design-tokens';
import { hasPermission, translate, type MessageKey } from '@dukaamo/shared';
import {
  MobileButton,
  MobileEmpty,
  MobileLogo,
  MobileSkeleton,
} from '../../components/ui';
import { extractMobileError, mobileApi } from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

const RFQ_STATUS_LABEL: Record<RfqStatus, MessageKey> = {
  OPEN: 'rfqStatusOpen',
  QUOTED: 'rfqStatusQuoted',
  ACCEPTED: 'rfqStatusAccepted',
  DECLINED: 'rfqStatusDeclined',
  CANCELLED: 'rfqStatusCancelled',
  EXPIRED: 'rfqStatusExpired',
};

const QUOTATION_STATUS_LABEL: Record<QuotationStatus, MessageKey> = {
  PENDING: 'quotationStatusPending',
  ACCEPTED: 'quotationStatusAccepted',
  DECLINED: 'quotationStatusDeclined',
  WITHDRAWN: 'quotationStatusWithdrawn',
  EXPIRED: 'quotationStatusExpired',
};

function formatMoney(value: number, currency = 'USD'): string {
  return `${currency} ${value.toFixed(2)}`;
}

export default function MobileBuyerRfqsScreen() {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);
  const [canRead, setCanRead] = useState(true);
  const [rfqs, setRfqs] = useState<RfqRequestDto[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const access = await mobileApi.getMyAccess();
      setSignedIn(true);
      const allowed = hasPermission(access, 'quotes.read');
      setCanRead(allowed);
      if (allowed) {
        const res = await mobileApi.listBuyerRfqs({ limit: 50 });
        setRfqs(res.items);
      }
    } catch (error) {
      setSignedIn(false);
      setRfqs([]);
      setErrorMessage(extractMobileError(error, 'Could not load your quotation requests'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(quotationId: string, status: 'ACCEPTED' | 'DECLINED') {
    setBusyId(quotationId);
    try {
      await mobileApi.decideQuotation(quotationId, { status });
      await load();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Failed to update quotation'));
    } finally {
      setBusyId(null);
    }
  }

  async function cancelRfq(rfqId: string) {
    setBusyId(rfqId);
    try {
      await mobileApi.updateBuyerRfqStatus(rfqId, { status: 'CANCELLED' });
      await load();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Failed to cancel request'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <MobileLogo inverted={false} showTagline={false} />
          <Link href="/wholesale" style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
            {translate('en', 'wholesaleMarketplace')} →
          </Link>
        </View>

        <Text style={{ color: theme.primary, fontSize: 22, fontWeight: '700' }}>
          {translate('en', 'myRfqs')}
        </Text>

        {errorMessage ? (
          <View style={{ backgroundColor: theme.dangerSurface, padding: 14, borderRadius: radii.md }}>
            <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
          </View>
        ) : null}

        {loading ? (
          <MobileSkeleton height={120} />
        ) : !signedIn ? (
          <View style={{ backgroundColor: theme.surface, padding: 18, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, gap: 10 }}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>
              Sign in to view your quotation requests
            </Text>
            <Link href="/auth/login" style={{ color: theme.accent, fontWeight: '700' }}>
              {translate('en', 'signIn')} →
            </Link>
          </View>
        ) : !canRead ? (
          <MobileEmpty title={translate('en', 'accessDeniedTitle')} body={translate('en', 'accessDeniedBody')} />
        ) : rfqs.length === 0 ? (
          <MobileEmpty title={translate('en', 'noRfqsYet')} body="Send a quotation request from any supplier storefront." />
        ) : (
          rfqs.map((rfq) => {
            const canDecide = rfq.status === 'OPEN' || rfq.status === 'QUOTED';
            return (
              <View
                key={rfq.id}
                style={{
                  backgroundColor: theme.surface,
                  padding: 16,
                  borderRadius: radii.lg,
                  borderWidth: 1,
                  borderColor: theme.border,
                  gap: 10,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{rfq.productName}</Text>
                    <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
                      {translate('en', 'supplierLabel')}: {rfq.supplierName} · {translate('en', 'quantityLabel')}: {rfq.quantity}
                    </Text>
                  </View>
                  <View style={{ backgroundColor: theme.softMint, borderRadius: radii.pill, paddingHorizontal: 8, paddingVertical: 4 }}>
                    <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '700' }}>
                      {translate('en', RFQ_STATUS_LABEL[rfq.status])}
                    </Text>
                  </View>
                </View>

                {rfq.quotations.length === 0 ? (
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>Awaiting supplier response.</Text>
                ) : (
                  rfq.quotations.map((q) => (
                    <View
                      key={q.id}
                      style={{
                        borderWidth: 1,
                        borderColor: theme.border,
                        borderRadius: radii.md,
                        padding: 12,
                        gap: 8,
                      }}
                    >
                      <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 14 }}>
                        {formatMoney(q.unitPrice, q.currency)} × {q.quantity} = {formatMoney(q.totalPrice, q.currency)}
                      </Text>
                      {q.message ? (
                        <Text style={{ color: theme.textMuted, fontSize: 12 }}>{q.message}</Text>
                      ) : null}
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '600' }}>
                          {translate('en', QUOTATION_STATUS_LABEL[q.status])}
                        </Text>
                        {q.status === 'PENDING' && canDecide ? (
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <Pressable
                              disabled={busyId === q.id}
                              onPress={() => void decide(q.id, 'ACCEPTED')}
                              style={{ backgroundColor: theme.primary, borderRadius: radii.sm, paddingHorizontal: 12, paddingVertical: 8 }}
                            >
                              <Text style={{ color: theme.white, fontWeight: '700', fontSize: 12 }}>
                                {translate('en', 'acceptQuotation')}
                              </Text>
                            </Pressable>
                            <Pressable
                              disabled={busyId === q.id}
                              onPress={() => void decide(q.id, 'DECLINED')}
                              style={{ borderWidth: 1, borderColor: theme.border, borderRadius: radii.sm, paddingHorizontal: 12, paddingVertical: 8 }}
                            >
                              <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12 }}>
                                {translate('en', 'declineQuotation')}
                              </Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  ))
                )}

                {canDecide ? (
                  <View style={{ alignSelf: 'flex-start', minWidth: 140 }}>
                    <MobileButton
                      label={translate('en', 'cancel')}
                      tone="secondary"
                      icon="close-circle-outline"
                      disabled={busyId === rfq.id}
                      onPress={() => void cancelRfq(rfq.id)}
                    />
                  </View>
                ) : null}
              </View>
            );
          })
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
          <Ionicons name="arrow-back" size={14} color={theme.primary} />
          <Link href="/wholesale" style={{ color: theme.primary, fontWeight: '700' }}>
            {translate('en', 'wholesaleMarketplace')}
          </Link>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
