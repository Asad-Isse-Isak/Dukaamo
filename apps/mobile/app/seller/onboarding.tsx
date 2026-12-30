import { useCallback, useEffect, useState } from 'react';
import { Link } from 'expo-router';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import { DukaamoApiError } from '@dukaamo/api-client';
import type { BusinessType, SellerApplicationDto } from '@dukaamo/types';
import { radii } from '@dukaamo/design-tokens';
import { SOMALIA_REGIONS, translate } from '@dukaamo/shared';
import {
  MobileButton,
  MobileLogo,
  MobileSelectField,
  MobileSkeleton,
  MobileTextField,
  MobileVerifiedBadge,
} from '../../components/ui';
import { extractMobileError, mobileApi } from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

export default function MobileSellerOnboardingScreen() {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);
  const [applications, setApplications] = useState<SellerApplicationDto[]>([]);

  const [businessName, setBusinessName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('RETAIL_SHOP');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [region, setRegion] = useState('Banadir');
  const [city, setCity] = useState('Mogadishu');
  const [addressLine, setAddressLine] = useState('');
  const [payoutChannel, setPayoutChannel] = useState<'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'BANK'>(
    'WAAFIPAY',
  );
  const [docKey, setDocKey] = useState('kyc/private/mobile-license.pdf');
  const [mediaConfigured, setMediaConfigured] = useState<boolean | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [list, cfg] = await Promise.all([
        mobileApi.listMySellerApplications(),
        mobileApi.getMediaConfigStatus().catch(() => null),
      ]);
      setMediaConfigured(cfg ? cfg.configured : null);
      setSignedIn(true);
      setApplications(list);
      if (list[0]) {
        setBusinessName(list[0].businessName);
        setLegalName(list[0].legalName);
        setBusinessType(list[0].businessType);
        setContactPhone(list[0].contactPhone);
        setContactEmail(list[0].contactEmail ?? '');
        setRegion(list[0].region);
        setCity(list[0].city);
        setAddressLine(list[0].addressLine);
        setPayoutChannel(list[0].payoutChannel);
      }
    } catch (error) {
      setSignedIn(false);
      setApplications([]);
      setErrorMessage(
        error instanceof DukaamoApiError && error.status === 401
          ? null
          : extractMobileError(error, 'Could not load seller applications'),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeApp = applications[0] ?? null;

  async function handleCreateDraft() {
    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      await mobileApi.createSellerApplication({
        businessName,
        legalName,
        businessType,
        contactPhone,
        ...(contactEmail.trim() ? { contactEmail: contactEmail.trim() } : {}),
        region,
        city,
        addressLine,
        payoutChannel,
      });
      setNotice('Seller application draft saved.');
      await loadData();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Failed to save draft'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAttachAndSubmit() {
    if (!activeApp) return;
    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      if (activeApp.documents.length === 0) {
        await mobileApi.attachSellerDocument(activeApp.id, {
          documentType: 'BUSINESS_LICENSE',
          privateAssetKey: docKey,
          fileName: 'business-license.pdf',
          mimeType: 'application/pdf',
          byteSize: 20480,
        });
      }
      await mobileApi.submitSellerApplication(activeApp.id);
      setNotice('Application submitted for verification.');
      await loadData();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Failed to submit application'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateDraft() {
    if (!activeApp) return;
    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      await mobileApi.updateSellerApplication(activeApp.id, {
        businessName,
        legalName,
        businessType,
        contactPhone,
        ...(contactEmail.trim() ? { contactEmail: contactEmail.trim() } : {}),
        region,
        city,
        addressLine,
        payoutChannel,
      });
      setNotice('Seller application draft updated.');
      await loadData();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Failed to update seller application'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteDocument(documentId: string) {
    if (!activeApp) return;
    setErrorMessage(null);
    try {
      await mobileApi.deleteSellerDocument(activeApp.id, documentId);
      setNotice('KYC document removed.');
      await loadData();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Failed to remove KYC document'));
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.softMint }}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 10,
          }}
        >
          <MobileLogo inverted={false} showTagline={false} />
          <Link href="/seller" style={{ color: theme.primary, fontWeight: '700' }}>
            {translate('en', 'sellerCenter')}
          </Link>
        </View>

        <Text style={{ color: theme.primary, fontSize: 24, fontWeight: '700' }}>
          {translate('en', 'sellerOnboarding')}
        </Text>

        {notice ? (
          <View
            style={{
              backgroundColor: theme.surface,
              borderWidth: 1,
              borderColor: theme.mintBorder,
              padding: 12,
              borderRadius: radii.md,
            }}
          >
            <Text style={{ color: theme.primary, fontWeight: '600', fontSize: 13 }}>
              {notice}
            </Text>
          </View>
        ) : null}

        {errorMessage ? (
          <View
            style={{ backgroundColor: theme.dangerSurface, padding: 12, borderRadius: radii.md }}
          >
            <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
          </View>
        ) : null}

        {loading ? (
          <MobileSkeleton height={110} />
        ) : !signedIn ? (
          <View
            style={{
              backgroundColor: theme.surface,
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: theme.border,
              padding: 18,
              gap: 10,
            }}
          >
            <Text style={{ color: theme.text, fontWeight: '600' }}>
              Sign in with your DUKAAMO account to submit seller verification.
            </Text>
            <Link href="/auth/login" style={{ color: theme.primary, fontWeight: '700' }}>
              {translate('en', 'signIn')} →
            </Link>
          </View>
        ) : activeApp ? (
          <View
            style={{
              backgroundColor: theme.surface,
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: theme.border,
              padding: 18,
              gap: 10,
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: '700', color: theme.text }}>
              {activeApp.businessName}
            </Text>
            <MobileVerifiedBadge label={activeApp.status} />
            <Text style={{ fontSize: 13, color: theme.textMuted }}>
              {activeApp.legalName} · {activeApp.city}, {activeApp.region}
            </Text>
            <Text style={{ fontSize: 13, color: theme.textMuted }}>
              KYC Documents attached: {activeApp.documents.length}
            </Text>
            {activeApp.status === 'DRAFT' || activeApp.status === 'MORE_INFO_REQUIRED' ? (
              <>
                <MobileTextField
                  label={translate('en', 'businessNameLabel')}
                  value={businessName}
                  onChangeText={setBusinessName}
                />
                <MobileTextField
                  label={translate('en', 'legalNameLabel')}
                  value={legalName}
                  onChangeText={setLegalName}
                />
                <MobileTextField
                  label={translate('en', 'phoneNumber')}
                  value={contactPhone}
                  onChangeText={setContactPhone}
                  keyboardType="phone-pad"
                />
                <MobileTextField
                  label={translate('en', 'emailAddress')}
                  value={contactEmail}
                  onChangeText={setContactEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
                <MobileSelectField
                  label={translate('en', 'businessTypeLabel')}
                  value={businessType}
                  onChange={(value) => setBusinessType(value as BusinessType)}
                  options={[
                    { value: 'RETAIL_SHOP', label: 'Retail Shop' },
                    { value: 'WHOLESALER', label: 'Wholesaler' },
                    { value: 'RESTAURANT', label: 'Restaurant' },
                    { value: 'MULTI_CHANNEL', label: 'Multi-Channel' },
                  ]}
                />
                <MobileSelectField
                  label={translate('en', 'regionLabel')}
                  value={region}
                  onChange={(value) => {
                    setRegion(value);
                    setCity(
                      SOMALIA_REGIONS.find((item) => item.nameEn === value)?.cities[0] ??
                        'Mogadishu',
                    );
                  }}
                  options={SOMALIA_REGIONS.map((item) => ({
                    value: item.nameEn,
                    label: item.nameEn,
                  }))}
                />
                <MobileSelectField
                  label={translate('en', 'cityLabel')}
                  value={city}
                  onChange={setCity}
                  options={(
                    SOMALIA_REGIONS.find((item) => item.nameEn === region)?.cities ?? ['Mogadishu']
                  ).map((item) => ({ value: item, label: item }))}
                />
                <MobileTextField
                  label={translate('en', 'streetAddressLabel')}
                  value={addressLine}
                  onChangeText={setAddressLine}
                />
                <MobileSelectField
                  label="Primary payout rail"
                  value={payoutChannel}
                  onChange={(value) => setPayoutChannel(value as typeof payoutChannel)}
                  options={[
                    { value: 'WAAFIPAY', label: 'WaafiPay' },
                    { value: 'EVC_PLUS', label: 'EVC Plus' },
                    { value: 'ZAAD', label: 'ZAAD' },
                    { value: 'BANK', label: 'Bank transfer' },
                  ]}
                />
                <MobileButton
                  label="Save draft changes"
                  tone="secondary"
                  onPress={() => {
                    void handleUpdateDraft();
                  }}
                  disabled={submitting}
                />
                {activeApp.documents.map((document) => (
                  <View
                    key={document.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <Text style={{ flex: 1, color: theme.textMuted, fontSize: 12 }}>
                      {document.documentType} · {document.fileName}
                    </Text>
                    <MobileButton
                      label="Remove"
                      tone="danger"
                      onPress={() => {
                        void handleDeleteDocument(document.id);
                      }}
                    />
                  </View>
                ))}
                <View
                  style={{
                    backgroundColor: theme.softMint,
                    borderWidth: 1,
                    borderColor: theme.mintBorder,
                    borderRadius: radii.md,
                    padding: 10,
                    gap: 4,
                  }}
                >
                  <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12 }}>
                    {translate('en', 'privateKycDocNotice')}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                    {mediaConfigured === false
                      ? 'Cloudinary credentials not set yet — using private storage key metadata.'
                      : 'Cloudinary signed authenticated KYC delivery ready.'}
                  </Text>
                </View>
                <MobileTextField
                  label="Private KYC Key"
                  value={docKey}
                  onChangeText={setDocKey}
                  autoCapitalize="none"
                />
                <MobileButton
                  label={translate('en', 'submitApplication')}
                  tone="accent"
                  onPress={() => {
                    void handleAttachAndSubmit();
                  }}
                  disabled={submitting}
                />
              </>
            ) : null}
          </View>
        ) : (
          <View
            style={{
              backgroundColor: theme.surface,
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: theme.border,
              padding: 18,
              gap: 12,
            }}
          >
            <MobileTextField
              label={translate('en', 'businessNameLabel')}
              value={businessName}
              onChangeText={setBusinessName}
            />
            <MobileTextField
              label={translate('en', 'legalNameLabel')}
              value={legalName}
              onChangeText={setLegalName}
            />
            <MobileTextField
              label={translate('en', 'phoneNumber')}
              value={contactPhone}
              onChangeText={setContactPhone}
              keyboardType="phone-pad"
            />
            <MobileTextField
              label={translate('en', 'emailAddress')}
              value={contactEmail}
              onChangeText={setContactEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <MobileSelectField
              label={translate('en', 'businessTypeLabel')}
              value={businessType}
              onChange={(value) => setBusinessType(value as BusinessType)}
              options={[
                { value: 'RETAIL_SHOP', label: 'Retail Shop' },
                { value: 'WHOLESALER', label: 'Wholesaler' },
                { value: 'RESTAURANT', label: 'Restaurant' },
                { value: 'MULTI_CHANNEL', label: 'Multi-Channel' },
              ]}
            />
            <MobileSelectField
              label={translate('en', 'regionLabel')}
              value={region}
              onChange={(value) => {
                setRegion(value);
                setCity(
                  SOMALIA_REGIONS.find((item) => item.nameEn === value)?.cities[0] ?? 'Mogadishu',
                );
              }}
              options={SOMALIA_REGIONS.map((item) => ({ value: item.nameEn, label: item.nameEn }))}
            />
            <MobileSelectField
              label={translate('en', 'cityLabel')}
              value={city}
              onChange={setCity}
              options={(
                SOMALIA_REGIONS.find((item) => item.nameEn === region)?.cities ?? ['Mogadishu']
              ).map((item) => ({ value: item, label: item }))}
            />
            <MobileTextField
              label={translate('en', 'streetAddressLabel')}
              value={addressLine}
              onChangeText={setAddressLine}
            />
            <MobileSelectField
              label="Primary payout rail"
              value={payoutChannel}
              onChange={(value) => setPayoutChannel(value as typeof payoutChannel)}
              options={[
                { value: 'WAAFIPAY', label: 'WaafiPay' },
                { value: 'EVC_PLUS', label: 'EVC Plus' },
                { value: 'ZAAD', label: 'ZAAD' },
                { value: 'BANK', label: 'Bank transfer' },
              ]}
            />
            <MobileButton
              label={translate('en', 'saveDraft')}
              onPress={() => {
                void handleCreateDraft();
              }}
              disabled={submitting}
            />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
