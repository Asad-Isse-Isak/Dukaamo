'use client';

import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  ShieldAlert,
  Store,
  UploadCloud,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  BusinessOperatingHours,
  MediaPurpose,
  SellerBusinessDetailDto,
} from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, SOMALIA_REGIONS, translate } from '@dukaamo/shared';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';
import { uploadFileToCloudinary } from '../../../lib/media-upload';
import { useRequireAuth } from '../../../lib/use-require-auth';
import { buildSellerNav, DashboardAuthGate } from '../../../components/dashboard-shell';

const DAYS: Array<{ key: keyof BusinessOperatingHours; label: string }> = [
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
];

function defaultHours(): BusinessOperatingHours {
  return {
    sat: { open: '08:00', close: '21:00', closed: false },
    sun: { open: '08:00', close: '21:00', closed: false },
    mon: { open: '08:00', close: '21:00', closed: false },
    tue: { open: '08:00', close: '21:00', closed: false },
    wed: { open: '08:00', close: '21:00', closed: false },
    thu: { open: '08:00', close: '21:00', closed: false },
    fri: { open: '14:00', close: '22:00', closed: false },
  };
}

export default function SellerShopManagementPage() {
  const { loading: authLoading, user, access, error: authError } = useRequireAuth();
  const [loadingBusinesses, setLoadingBusinesses] = useState(false);
  const [businesses, setBusinesses] = useState<SellerBusinessDetailDto[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');

  // Shop fields
  const [shopDisplayName, setShopDisplayName] = useState('');
  const [shopSlug, setShopSlug] = useState('');
  const [shopTagline, setShopTagline] = useState('');
  const [shopDescription, setShopDescription] = useState('');
  const [shopRegion, setShopRegion] = useState('Banadir');
  const [shopCity, setShopCity] = useState('Mogadishu');
  const [shopAddressLine, setShopAddressLine] = useState('');
  const [returnPolicy, setReturnPolicy] = useState('');
  const [shippingPolicy, setShippingPolicy] = useState('');
  const [supportsRetail, setSupportsRetail] = useState(true);
  const [supportsWholesale, setSupportsWholesale] = useState(false);
  const [shopHours, setShopHours] = useState<BusinessOperatingHours>(defaultHours);
  const [shopLogoKey, setShopLogoKey] = useState('');
  const [shopBannerKey, setShopBannerKey] = useState('');
  const [shopPublished, setShopPublished] = useState(false);

  // Restaurant fields
  const [restDisplayName, setRestDisplayName] = useState('');
  const [restSlug, setRestSlug] = useState('');
  const [cuisineType, setCuisineType] = useState('Somali Traditional & Grill');
  const [restDescription, setRestDescription] = useState('');
  const [restRegion, setRestRegion] = useState('Banadir');
  const [restCity, setRestCity] = useState('Mogadishu');
  const [restAddressLine, setRestAddressLine] = useState('');
  const [minOrderUsd, setMinOrderUsd] = useState('5');
  const [prepTimeMinutes, setPrepTimeMinutes] = useState('30');
  const [deliveryFeeNote, setDeliveryFeeNote] = useState('');
  const [restLogoKey, setRestLogoKey] = useState('');
  const [restBannerKey, setRestBannerKey] = useState('');
  const [restPublished, setRestPublished] = useState(false);

  const [mediaConfigured, setMediaConfigured] = useState<boolean | null>(null);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const populateForms = useCallback((biz: SellerBusinessDetailDto) => {
    const s = biz.shop;
    setShopDisplayName(s?.displayName ?? biz.displayName);
    setShopSlug(s?.slug ?? biz.slug);
    setShopTagline(s?.tagline ?? '');
    setShopDescription(s?.description ?? '');
    setShopRegion(s?.region ?? biz.region);
    setShopCity(s?.city ?? biz.city);
    setShopAddressLine(s?.addressLine ?? `${biz.city} Central`);
    setReturnPolicy(s?.returnPolicy ?? '');
    setShippingPolicy(s?.shippingPolicy ?? '');
    setSupportsRetail(s?.supportsRetail ?? true);
    setSupportsWholesale(
      s?.supportsWholesale ?? biz.businessType === 'WHOLESALER',
    );
    setShopHours(
      s?.operatingHours && Object.keys(s.operatingHours).length > 0
        ? s.operatingHours
        : defaultHours(),
    );
    setShopLogoKey(s?.logoAssetKey ?? '');
    setShopBannerKey(s?.bannerAssetKey ?? '');
    setShopPublished(s?.isPublished ?? false);

    const r = biz.restaurant;
    setRestDisplayName(r?.displayName ?? biz.displayName);
    setRestSlug(r?.slug ?? `${biz.slug}-kitchen`);
    setCuisineType(r?.cuisineType ?? 'Somali Traditional & Grill');
    setRestDescription(r?.description ?? '');
    setRestRegion(r?.region ?? biz.region);
    setRestCity(r?.city ?? biz.city);
    setRestAddressLine(r?.addressLine ?? `${biz.city} Central`);
    setMinOrderUsd(String(r?.minOrderUsd ?? 5));
    setPrepTimeMinutes(String(r?.prepTimeMinutes ?? 30));
    setDeliveryFeeNote(r?.deliveryFeeNote ?? '');
    setRestLogoKey(r?.logoAssetKey ?? '');
    setRestBannerKey(r?.bannerAssetKey ?? '');
    setRestPublished(r?.isPublished ?? false);
  }, []);

  const loadBusinesses = useCallback(async () => {
    setLoadingBusinesses(true);
    setErrorMessage(null);
    try {
      const [list, cfg] = await Promise.all([
        marketplaceApi.listMyBusinesses(),
        marketplaceApi.getMediaConfigStatus().catch(() => null),
      ]);
      setMediaConfigured(cfg ? cfg.configured : null);
      setBusinesses(list);
      if (list[0]) {
        setSelectedId((prev) => prev || list[0].id);
        populateForms(list.find((b) => b.id === selectedId) ?? list[0]);
      }
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load your business storefronts'));
      setBusinesses([]);
    } finally {
      setLoadingBusinesses(false);
    }
  }, [populateForms, selectedId]);

  useEffect(() => {
    if (hasPermission(access, 'shops.manage')) {
      void loadBusinesses();
    }
  }, [access, loadBusinesses]);

  const activeBusiness = useMemo(
    () => businesses.find((b) => b.id === selectedId) ?? businesses[0] ?? null,
    [businesses, selectedId],
  );

  const canManage = hasPermission(access, 'shops.manage');
  const isEligibleToPublish =
    activeBusiness?.verificationStatus === 'APPROVED' && activeBusiness?.isPubliclyActive;
  const allowsShop =
    activeBusiness && activeBusiness.businessType !== 'RESTAURANT';
  const allowsRestaurant =
    activeBusiness &&
    (activeBusiness.businessType === 'RESTAURANT' ||
      activeBusiness.businessType === 'MULTI_CHANNEL');

  const shopCities = useMemo(() => {
    const found = SOMALIA_REGIONS.find((r) => r.nameEn === shopRegion);
    return found ? [...found.cities] : ['Mogadishu'];
  }, [shopRegion]);

  const restCities = useMemo(() => {
    const found = SOMALIA_REGIONS.find((r) => r.nameEn === restRegion);
    return found ? [...found.cities] : ['Mogadishu'];
  }, [restRegion]);

  async function handleSaveShop(event: FormEvent) {
    event.preventDefault();
    if (!activeBusiness) return;
    setSaving(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      const saved = await marketplaceApi.upsertMyShopProfile(activeBusiness.id, {
        displayName: shopDisplayName,
        ...(shopSlug.trim() ? { slug: shopSlug.trim().toLowerCase() } : {}),
        ...(shopTagline.trim() ? { tagline: shopTagline.trim() } : {}),
        ...(shopDescription.trim() ? { description: shopDescription.trim() } : {}),
        region: shopRegion,
        city: shopCity,
        addressLine: shopAddressLine,
        operatingHours: shopHours,
        ...(returnPolicy.trim() ? { returnPolicy: returnPolicy.trim() } : {}),
        ...(shippingPolicy.trim() ? { shippingPolicy: shippingPolicy.trim() } : {}),
        supportsRetail,
        supportsWholesale,
        ...(shopLogoKey.trim() ? { logoAssetKey: shopLogoKey.trim() } : {}),
        ...(shopBannerKey.trim() ? { bannerAssetKey: shopBannerKey.trim() } : {}),
        isPublished: shopPublished,
      });
      setNotice(
        saved.isPublished
          ? `Shop storefront published publicly at /shops/${saved.slug}.`
          : 'Shop profile saved as draft (not publicly visible).',
      );
      await loadBusinesses();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to save shop storefront'));
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveRestaurant(event: FormEvent) {
    event.preventDefault();
    if (!activeBusiness) return;
    setSaving(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      const saved = await marketplaceApi.upsertMyRestaurantProfile(activeBusiness.id, {
        displayName: restDisplayName,
        ...(restSlug.trim() ? { slug: restSlug.trim().toLowerCase() } : {}),
        cuisineType,
        ...(restDescription.trim() ? { description: restDescription.trim() } : {}),
        region: restRegion,
        city: restCity,
        addressLine: restAddressLine,
        operatingHours: shopHours,
        minOrderUsd: Number(minOrderUsd) || 0,
        prepTimeMinutes: Number(prepTimeMinutes) || 30,
        ...(deliveryFeeNote.trim() ? { deliveryFeeNote: deliveryFeeNote.trim() } : {}),
        ...(restLogoKey.trim() ? { logoAssetKey: restLogoKey.trim() } : {}),
        ...(restBannerKey.trim() ? { bannerAssetKey: restBannerKey.trim() } : {}),
        isPublished: restPublished,
      });
      setNotice(
        saved.isPublished
          ? `Restaurant storefront published publicly at /restaurants/${saved.slug}.`
          : 'Restaurant profile saved as draft.',
      );
      await loadBusinesses();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to save restaurant storefront'));
    } finally {
      setSaving(false);
    }
  }

  async function handleStorefrontMediaUpload(
    purpose: Extract<
      MediaPurpose,
      'SHOP_LOGO' | 'SHOP_BANNER' | 'RESTAURANT_LOGO' | 'RESTAURANT_BANNER'
    >,
    file: File | null,
    setter: (key: string) => void,
  ) {
    if (!file || !activeBusiness) return;
    setUploadingField(purpose);
    setNotice(null);
    setErrorMessage(null);
    try {
      const asset = await uploadFileToCloudinary({
        file,
        purpose,
        businessId: activeBusiness.id,
      });
      setter(asset.assetKey);
      setNotice(`Uploaded ${purpose} (${asset.fileName}) to Cloudinary. Save storefront to apply.`);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, `Failed to upload ${purpose}`));
    } finally {
      setUploadingField(null);
    }
  }

  if (authLoading || !user) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  return (
    <div className="dk-shell">
      <Sidebar
        title={translate('en', 'sellerCenter')}
        items={buildSellerNav('/seller/shop', access)}
      />

      <main className="dk-dash-main">
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="dk-h1" style={{ margin: 0 }}>{translate('en', 'myShop')}</h1>
            <p className="dk-caption" style={{ margin: '4px 0 0' }}>
              Configure public storefront profile, operating hours, and channel policies. Only APPROVED & active businesses can publish.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {activeBusiness && isEligibleToPublish ? (
              <VerifiedBadge label={translate('en', 'verifiedEligibleBadge')} />
            ) : (
              <span className="dk-badge dk-badge-wholesale">{translate('en', 'notEligibleBadge')}</span>
            )}
            <Link href="/shops" className="dk-btn dk-btn-secondary dk-btn-sm">
              Public Shops
            </Link>
          </div>
        </header>

        {notice ? (
          <div role="status" className="dk-card" style={{ padding: 14, borderColor: '#A7F3D0', background: '#F0FDF4', color: '#064E3B', fontWeight: 600 }}>
            {notice}
          </div>
        ) : null}
        {errorMessage ? (
          <div role="alert" className="dk-card" style={{ padding: 14, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C', fontWeight: 600 }}>
            {errorMessage}
          </div>
        ) : null}

        {authLoading ? (
          <Skeleton height={220} />
        ) : authError ? (
          <div role="alert" className="dk-card" style={{ padding: 24, borderColor: '#FECACA', background: '#FEF2F2', display: 'grid', gap: 10 }}>
            <div className="dk-h3" style={{ margin: 0, color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldAlert size={18} aria-hidden="true" />
              Could not load your storefront
            </div>
            <p className="dk-caption" style={{ margin: 0, color: '#7F1D1D' }}>
              {authError}
            </p>
          </div>
        ) : !canManage ? (
          <div className="dk-card" style={{ padding: 24, borderColor: '#FECACA', background: '#FEF2F2', display: 'grid', gap: 10 }}>
            <div className="dk-h3" style={{ margin: 0, color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldAlert size={18} aria-hidden="true" />
              {translate('en', 'accessDeniedTitle')}
            </div>
            <p className="dk-caption" style={{ margin: 0, color: '#7F1D1D' }}>
              Managing shop or restaurant storefronts requires an approved Seller Owner account (`shops.manage`).
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <Link href="/seller/onboarding" className="dk-btn dk-btn-secondary dk-btn-sm">{translate('en', 'sellerOnboarding')}</Link>
            </div>
          </div>
        ) : loadingBusinesses ? (
          <Skeleton height={220} />
        ) : businesses.length === 0 ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <h2 className="dk-h3" style={{ margin: 0 }}>No Verified Business Found</h2>
            <p className="dk-caption" style={{ margin: 0 }}>
              Complete Seller Verification first. Once Super Admin approves your application, your Business is created here automatically.
            </p>
            <Link href="/seller/onboarding" className="dk-btn dk-btn-primary dk-btn-sm" style={{ width: 'fit-content' }}>
              {translate('en', 'sellerOnboarding')} →
            </Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 20 }}>
            {businesses.length > 1 ? (
              <div style={{ maxWidth: 340 }}>
                <SelectField
                  id="seller-business-select"
                  label="Select Verified Business"
                  value={activeBusiness?.id ?? ''}
                  onChange={(e) => {
                    const next = businesses.find((b) => b.id === e.target.value);
                    setSelectedId(e.target.value);
                    if (next) populateForms(next);
                  }}
                >
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.displayName} ({b.businessType} · {b.verificationStatus})
                    </option>
                  ))}
                </SelectField>
              </div>
            ) : null}

            {allowsShop ? (
              <form onSubmit={handleSaveShop} className="dk-card" style={{ padding: 22, display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Store size={18} color="#064E3B" aria-hidden="true" />
                    Shop Storefront Profile
                  </h2>
                  {activeBusiness?.shop?.isPublished ? (
                    <Link href={`/shops/${activeBusiness.shop.slug}`} style={{ fontSize: 13, fontWeight: 700, color: '#064E3B' }}>
                      View Public Shop →
                    </Link>
                  ) : null}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                  <TextField id="shop-display-name" label="Shop Display Name" value={shopDisplayName} onChange={(e) => setShopDisplayName(e.target.value)} required />
                  <TextField id="shop-slug" label="Public URL Slug" value={shopSlug} onChange={(e) => setShopSlug(e.target.value)} placeholder="banadir-wholesale-mart" />
                  <TextField id="shop-tagline" label="Tagline" value={shopTagline} onChange={(e) => setShopTagline(e.target.value)} />
                  <SelectField id="shop-region" label={translate('en', 'regionLabel')} value={shopRegion} onChange={(e) => setShopRegion(e.target.value)}>
                    {SOMALIA_REGIONS.map((r) => (
                      <option key={r.code} value={r.nameEn}>{r.nameEn}</option>
                    ))}
                  </SelectField>
                  <SelectField id="shop-city" label={translate('en', 'cityLabel')} value={shopCity} onChange={(e) => setShopCity(e.target.value)}>
                    {shopCities.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </SelectField>
                  <TextField id="shop-address" label={translate('en', 'streetAddressLabel')} value={shopAddressLine} onChange={(e) => setShopAddressLine(e.target.value)} required />
                  <TextField id="shop-shipping-policy" label={translate('en', 'shippingPolicyLabel')} value={shippingPolicy} onChange={(e) => setShippingPolicy(e.target.value)} />
                  <TextField id="shop-return-policy" label={translate('en', 'returnPolicyLabel')} value={returnPolicy} onChange={(e) => setReturnPolicy(e.target.value)} />
                </div>

                <TextField id="shop-description" label="Shop Description" value={shopDescription} onChange={(e) => setShopDescription(e.target.value)} />

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, padding: 12, borderRadius: 10, border: '1px solid #E2E8F0', background: '#F0FDF4' }}>
                  <div style={{ display: 'grid', gap: 6 }}>
                    <TextField id="shop-logo-key" label={translate('en', 'shopLogoLabel')} value={shopLogoKey} onChange={(e) => setShopLogoKey(e.target.value)} placeholder="shops/logos/logo.png" />
                    <label style={{ fontSize: 12, color: '#064E3B', fontWeight: 600, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                      <UploadCloud size={14} aria-hidden="true" />
                      {mediaConfigured === false ? 'Cloudinary not configured in .env' : 'Upload Logo (PNG/JPG/WEBP)'}
                    </label>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingField !== null || mediaConfigured === false}
                      onChange={(e) => void handleStorefrontMediaUpload('SHOP_LOGO', e.target.files?.[0] ?? null, setShopLogoKey)}
                    />
                  </div>
                  <div style={{ display: 'grid', gap: 6 }}>
                    <TextField id="shop-banner-key" label={translate('en', 'shopBannerLabel')} value={shopBannerKey} onChange={(e) => setShopBannerKey(e.target.value)} placeholder="shops/banners/banner.jpg" />
                    <label style={{ fontSize: 12, color: '#064E3B', fontWeight: 600, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                      <UploadCloud size={14} aria-hidden="true" />
                      {mediaConfigured === false ? 'Cloudinary not configured in .env' : 'Upload Banner (PNG/JPG/WEBP)'}
                    </label>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingField !== null || mediaConfigured === false}
                      onChange={(e) => void handleStorefrontMediaUpload('SHOP_BANNER', e.target.files?.[0] ?? null, setShopBannerKey)}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gap: 8 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#064E3B', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Clock size={14} aria-hidden="true" />
                    {translate('en', 'operatingHoursLabel')}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                    {DAYS.map((day) => {
                      const val = shopHours[day.key] ?? { open: '08:00', close: '21:00', closed: false };
                      return (
                        <div key={day.key} style={{ padding: 8, borderRadius: 8, border: '1px solid #E2E8F0', background: '#F8FAFC', fontSize: 12, display: 'grid', gap: 4 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                            <span>{day.label}</span>
                            <label style={{ display: 'inline-flex', gap: 4, fontWeight: 500 }}>
                              <input
                                type="checkbox"
                                checked={val.closed}
                                onChange={(e) =>
                                  setShopHours((prev) => ({
                                    ...prev,
                                    [day.key]: { ...val, closed: e.target.checked },
                                  }))
                                }
                              />
                              Closed
                            </label>
                          </div>
                          {!val.closed ? (
                            <span>{val.open} – {val.close}</span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13, fontWeight: 600 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input type="checkbox" checked={supportsRetail} onChange={(e) => setSupportsRetail(e.target.checked)} />
                    {translate('en', 'retail')}
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={supportsWholesale}
                      disabled={activeBusiness?.businessType === 'RETAIL_SHOP'}
                      onChange={(e) => setSupportsWholesale(e.target.checked)}
                    />
                    {translate('en', 'wholesale')}
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: isEligibleToPublish ? '#064E3B' : '#94A3B8' }}>
                    <input
                      type="checkbox"
                      checked={shopPublished}
                      disabled={!isEligibleToPublish}
                      onChange={(e) => setShopPublished(e.target.checked)}
                    />
                    {translate('en', 'publishStorefront')}
                  </label>
                </div>

                <div>
                  <Button type="submit" variant="primary" disabled={saving}>
                    {saving ? translate('en', 'loading') : 'Save Shop Storefront'}
                  </Button>
                </div>
              </form>
            ) : null}

            {allowsRestaurant ? (
              <form onSubmit={handleSaveRestaurant} className="dk-card" style={{ padding: 22, display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <UtensilsCrossed size={18} color="#064E3B" aria-hidden="true" />
                    Restaurant Profile
                  </h2>
                  {activeBusiness?.restaurant?.isPublished ? (
                    <Link href={`/restaurants/${activeBusiness.restaurant.slug}`} style={{ fontSize: 13, fontWeight: 700, color: '#064E3B' }}>
                      View Public Kitchen →
                    </Link>
                  ) : null}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                  <TextField id="rest-display-name" label="Restaurant Name" value={restDisplayName} onChange={(e) => setRestDisplayName(e.target.value)} required />
                  <TextField id="rest-slug" label="Public URL Slug" value={restSlug} onChange={(e) => setRestSlug(e.target.value)} />
                  <TextField id="rest-cuisine" label={translate('en', 'cuisineTypeLabel')} value={cuisineType} onChange={(e) => setCuisineType(e.target.value)} required />
                  <TextField id="rest-prep-time" label={translate('en', 'prepTimeLabel')} type="number" value={prepTimeMinutes} onChange={(e) => setPrepTimeMinutes(e.target.value)} />
                  <TextField id="rest-min-order" label={translate('en', 'minOrderLabel')} type="number" value={minOrderUsd} onChange={(e) => setMinOrderUsd(e.target.value)} />
                  <SelectField id="rest-region" label={translate('en', 'regionLabel')} value={restRegion} onChange={(e) => setRestRegion(e.target.value)}>
                    {SOMALIA_REGIONS.map((r) => (
                      <option key={r.code} value={r.nameEn}>{r.nameEn}</option>
                    ))}
                  </SelectField>
                  <SelectField id="rest-city" label={translate('en', 'cityLabel')} value={restCity} onChange={(e) => setRestCity(e.target.value)}>
                    {restCities.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </SelectField>
                  <TextField id="rest-address" label={translate('en', 'streetAddressLabel')} value={restAddressLine} onChange={(e) => setRestAddressLine(e.target.value)} required />
                </div>

                <TextField id="rest-delivery-note" label="Delivery Fee / Zone Note" value={deliveryFeeNote} onChange={(e) => setDeliveryFeeNote(e.target.value)} />
                <TextField id="rest-description" label="Restaurant Description" value={restDescription} onChange={(e) => setRestDescription(e.target.value)} />

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, padding: 12, borderRadius: 10, border: '1px solid #E2E8F0', background: '#F0FDF4' }}>
                  <div style={{ display: 'grid', gap: 6 }}>
                    <TextField id="rest-logo-key" label={translate('en', 'shopLogoLabel')} value={restLogoKey} onChange={(e) => setRestLogoKey(e.target.value)} placeholder="restaurants/logos/logo.png" />
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingField !== null || mediaConfigured === false}
                      onChange={(e) => void handleStorefrontMediaUpload('RESTAURANT_LOGO', e.target.files?.[0] ?? null, setRestLogoKey)}
                    />
                  </div>
                  <div style={{ display: 'grid', gap: 6 }}>
                    <TextField id="rest-banner-key" label={translate('en', 'shopBannerLabel')} value={restBannerKey} onChange={(e) => setRestBannerKey(e.target.value)} placeholder="restaurants/banners/banner.jpg" />
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingField !== null || mediaConfigured === false}
                      onChange={(e) => void handleStorefrontMediaUpload('RESTAURANT_BANNER', e.target.files?.[0] ?? null, setRestBannerKey)}
                    />
                  </div>
                </div>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: isEligibleToPublish ? '#064E3B' : '#94A3B8' }}>
                  <input
                    type="checkbox"
                    checked={restPublished}
                    disabled={!isEligibleToPublish}
                    onChange={(e) => setRestPublished(e.target.checked)}
                  />
                  {translate('en', 'publishStorefront')}
                </label>

                <div>
                  <Button type="submit" variant="primary" disabled={saving}>
                    {saving ? translate('en', 'loading') : 'Save Restaurant Storefront'}
                  </Button>
                </div>
              </form>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}
