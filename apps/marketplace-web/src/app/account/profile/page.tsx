'use client';

import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Globe, MapPin, Pencil, Plus, Trash2, User } from 'lucide-react';
import type { AddressDto, AuthUser, UserPreferenceDto } from '@dukaamo/types';
import { Button, SelectField, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { isLocale, SOMALIA_REGIONS, translate, type Locale } from '@dukaamo/shared';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';
import { useRequireAuth } from '../../../lib/use-require-auth';
import { DashboardAuthGate } from '../../../components/dashboard-shell';

export default function AccountProfilePage() {
  const { loading: authLoading, user: authUser, error: authError } = useRequireAuth();
  const [locale, setLocale] = useState<Locale>('en');
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [prefs, setPrefs] = useState<UserPreferenceDto | null>(null);
  const [addresses, setAddresses] = useState<AddressDto[]>([]);

  const [fullName, setFullName] = useState('');
  const [preferredRegion, setPreferredRegion] = useState('Banadir');
  const [preferredCity, setPreferredCity] = useState('Mogadishu');
  const [emailOrderUpdates, setEmailOrderUpdates] = useState(true);
  const [smsOrderUpdates, setSmsOrderUpdates] = useState(true);
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  const [addrLabel, setAddrLabel] = useState('Home');
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrRegion, setAddrRegion] = useState('Banadir');
  const [addrCity, setAddrCity] = useState('Mogadishu');
  const [addrDistrict, setAddrDistrict] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [addrDefault, setAddrDefault] = useState(true);

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const profileCities = useMemo(() => {
    const found = SOMALIA_REGIONS.find((r) => r.nameEn === preferredRegion);
    return found ? [...found.cities] : ['Mogadishu'];
  }, [preferredRegion]);

  const addressCities = useMemo(() => {
    const found = SOMALIA_REGIONS.find((r) => r.nameEn === addrRegion);
    return found ? [...found.cities] : ['Mogadishu'];
  }, [addrRegion]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [profileRes, addrList] = await Promise.all([
        marketplaceApi.getProfile(),
        marketplaceApi.listAddresses(),
      ]);
      setUser(profileRes.user);
      setPrefs(profileRes.preferences);
      setAddresses(addrList);

      const activeLocale = isLocale(profileRes.preferences.preferredLocale)
        ? profileRes.preferences.preferredLocale
        : 'en';
      setLocale(activeLocale);
      setFullName(profileRes.user.fullName);
      setRecipientName(profileRes.user.fullName);
      if (profileRes.user.phone) setAddrPhone(profileRes.user.phone);
      setPreferredRegion(profileRes.preferences.preferredRegion ?? 'Banadir');
      setPreferredCity(profileRes.preferences.preferredCity ?? 'Mogadishu');
      setEmailOrderUpdates(profileRes.preferences.emailOrderUpdates);
      setSmsOrderUpdates(profileRes.preferences.smsOrderUpdates);
      setMarketingOptIn(profileRes.preferences.marketingOptIn);
    } catch (error) {
      setUser(null);
      setPrefs(null);
      setAddresses([]);
      setErrorMessage(extractErrorMessage(error, 'Failed to load your profile'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    setSavingProfile(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      const updated = await marketplaceApi.updateProfile({
        fullName,
        locale,
        preferredRegion,
        preferredCity,
        emailOrderUpdates,
        smsOrderUpdates,
        marketingOptIn,
      });
      setUser(updated.user);
      setPrefs(updated.preferences);
      setNotice('Profile and localization preferences saved.');
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to update profile'));
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleCreateAddress(event: FormEvent) {
    event.preventDefault();
    setSavingAddress(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      const payload = {
        label: addrLabel,
        recipientName,
        phone: addrPhone,
        region: addrRegion,
        city: addrCity,
        ...(addrDistrict.trim() ? { district: addrDistrict.trim() } : {}),
        streetAddress,
        ...(landmark.trim() ? { landmark: landmark.trim() } : {}),
        isDefault: editingAddressId
          ? (addresses.find((address) => address.id === editingAddressId)?.isDefault ?? addrDefault)
          : addrDefault,
      };
      if (editingAddressId) {
        await marketplaceApi.updateAddress(editingAddressId, payload);
        setEditingAddressId(null);
      } else {
        await marketplaceApi.createAddress(payload);
      }
      setStreetAddress('');
      setAddrDistrict('');
      setLandmark('');
      setNotice(editingAddressId ? 'Delivery address updated.' : 'Delivery address saved.');
      await loadData();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to add delivery address'));
    } finally {
      setSavingAddress(false);
    }
  }

  async function handleSetDefault(addressId: string) {
    setErrorMessage(null);
    try {
      await marketplaceApi.setDefaultAddress(addressId);
      setNotice('Default delivery address updated.');
      await loadData();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to set default address'));
    }
  }

  async function handleDeleteAddress(addressId: string) {
    setErrorMessage(null);
    try {
      await marketplaceApi.deleteAddress(addressId);
      setNotice('Delivery address removed.');
      await loadData();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to delete address'));
    }
  }

  function handleEditAddress(address: AddressDto) {
    setEditingAddressId(address.id);
    setAddrLabel(address.label);
    setRecipientName(address.recipientName);
    setAddrPhone(address.phone);
    setAddrRegion(address.region);
    setAddrCity(address.city);
    setAddrDistrict(address.district ?? '');
    setStreetAddress(address.streetAddress);
    setLandmark(address.landmark ?? '');
    setAddrDefault(address.isDefault);
    setNotice(null);
    setErrorMessage(null);
  }

  if (authLoading || !authUser) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        background: '#F8FAFC',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      <section
        style={{
          maxWidth: 960,
          margin: '0 auto',
          padding: '32px 24px 64px',
          display: 'grid',
          gap: 22,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h1 className="dk-h1" style={{ margin: 0 }}>
              {t('profilePreferences')}
            </h1>
            <p className="dk-caption" style={{ margin: '4px 0 0', fontSize: 13 }}>
              Bilingual SO/EN settings and Somalia delivery address book.
            </p>
          </div>
          {prefs ? (
            <span className="dk-badge dk-badge-verified">
              <Globe size={13} aria-hidden="true" />
              {prefs.preferredLocale.toUpperCase()} · {prefs.preferredCurrency}
            </span>
          ) : null}
        </div>

        {notice ? (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 12,
              background: '#ECFDF5',
              border: '1px solid #A7F3D0',
              color: '#065F46',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {notice}
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            style={{
              padding: '12px 16px',
              borderRadius: 12,
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              color: '#B91C1C',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {errorMessage}
          </div>
        ) : null}

        {authLoading || loading ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <Skeleton height={24} width="40%" />
            <Skeleton height={18} width="65%" />
            <Skeleton height={90} />
          </div>
        ) : authError ? (
          <div role="alert" className="dk-card" style={{ padding: 28, display: 'grid', gap: 14, borderColor: '#FECACA', background: '#FEF2F2' }}>
            <h2 className="dk-h2" style={{ margin: 0, color: '#B91C1C' }}>
              Could not load your profile
            </h2>
            <p className="dk-body" style={{ margin: 0, color: '#7F1D1D' }}>
              {authError}
            </p>
          </div>
        ) : !user ? (
          <div role="alert" className="dk-card" style={{ padding: 28, display: 'grid', gap: 14 }}>
            <h2 className="dk-h2" style={{ margin: 0 }}>
              Profile unavailable
            </h2>
            <p className="dk-body" style={{ margin: 0 }}>
              We could not load your profile details right now. Please refresh the page and try again.
            </p>
          </div>
        ) : (
          <>
            <form
              onSubmit={handleSaveProfile}
              className="dk-card"
              style={{ padding: 24, display: 'grid', gap: 16 }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <h2
                  className="dk-h3"
                  style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}
                >
                  <User size={18} color="#064E3B" aria-hidden="true" />
                  {t('profilePreferences')}
                </h2>
                <VerifiedBadge label={user.accountType} />
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 14,
                }}
              >
                <TextField
                  id="profile-fullname"
                  label={t('fullName')}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
                <SelectField
                  id="profile-locale"
                  label={t('language')}
                  value={locale}
                  onChange={(e) => {
                    if (isLocale(e.target.value)) setLocale(e.target.value);
                  }}
                >
                  <option value="en">English (EN)</option>
                  <option value="so">Af-Soomaali (SO)</option>
                </SelectField>
                <SelectField
                  id="profile-region"
                  label={t('regionLabel')}
                  value={preferredRegion}
                  onChange={(e) => {
                    const nextRegion = e.target.value;
                    setPreferredRegion(nextRegion);
                    const found = SOMALIA_REGIONS.find((r) => r.nameEn === nextRegion);
                    if (found && found.cities.length > 0) setPreferredCity(found.cities[0]);
                  }}
                >
                  {SOMALIA_REGIONS.map((region) => (
                    <option key={region.code} value={region.nameEn}>
                      {locale === 'so' ? region.nameSo : region.nameEn}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  id="profile-city"
                  label={t('cityLabel')}
                  value={preferredCity}
                  onChange={(e) => setPreferredCity(e.target.value)}
                >
                  {profileCities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </SelectField>
              </div>

              <div style={{ display: 'grid', gap: 8, paddingTop: 6 }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13,
                    color: '#0F172A',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={emailOrderUpdates}
                    onChange={(e) => setEmailOrderUpdates(e.target.checked)}
                  />
                  {t('orderNotificationsEmail')}
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13,
                    color: '#0F172A',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={smsOrderUpdates}
                    onChange={(e) => setSmsOrderUpdates(e.target.checked)}
                  />
                  {t('orderNotificationsSms')}
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13,
                    color: '#0F172A',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={marketingOptIn}
                    onChange={(e) => setMarketingOptIn(e.target.checked)}
                  />
                  {t('marketingUpdates')}
                </label>
              </div>

              <div>
                <Button type="submit" variant="primary" size="md" loading={savingProfile}>
                  {t('saveProfile')}
                </Button>
              </div>
            </form>

            <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 18 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <h2
                  className="dk-h3"
                  style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}
                >
                  <MapPin size={18} color="#064E3B" aria-hidden="true" />
                  {t('savedAddresses')} ({addresses.length})
                </h2>
              </div>

              {addresses.length === 0 ? (
                <p className="dk-caption" style={{ margin: 0 }}>
                  {t('emptyBody')}
                </p>
              ) : (
                <div style={{ display: 'grid', gap: 12 }}>
                  {addresses.map((address) => (
                    <div
                      key={address.id}
                      style={{
                        padding: 16,
                        borderRadius: 12,
                        border: address.isDefault ? '2px solid #064E3B' : '1px solid #E2E8F0',
                        background: address.isDefault ? '#F0FDF4' : '#FFFFFF',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'grid', gap: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <strong style={{ color: '#0F172A', fontSize: 15 }}>
                            {address.label}
                          </strong>
                          {address.isDefault ? (
                            <span className="dk-badge dk-badge-verified">
                              {t('defaultAddress')}
                            </span>
                          ) : null}
                        </div>
                        <div style={{ fontSize: 13, color: '#334155' }}>
                          {address.recipientName} · {address.phone}
                        </div>
                        <div style={{ fontSize: 13, color: '#475569' }}>
                          {address.streetAddress}
                          {address.district ? `, ${address.district}` : ''} · {address.city},{' '}
                          {address.region}
                        </div>
                        {address.landmark ? (
                          <div className="dk-caption">Landmark: {address.landmark}</div>
                        ) : null}
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleEditAddress(address)}
                        >
                          <Pencil size={14} aria-hidden="true" />
                          Edit
                        </Button>
                        {!address.isDefault ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleSetDefault(address.id)}
                          >
                            {t('setAsDefault')}
                          </Button>
                        ) : null}
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDeleteAddress(address.id)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          {t('removeAddress')}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={handleCreateAddress}
                style={{ display: 'grid', gap: 14, paddingTop: 14, borderTop: '1px solid #E2E8F0' }}
              >
                <div
                  className="dk-h3"
                  style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Plus size={16} color="#064E3B" aria-hidden="true" />
                  {editingAddressId ? 'Edit delivery address' : t('addNewAddress')}
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: 12,
                  }}
                >
                  <TextField
                    id="addr-label"
                    label={t('addressLabel')}
                    value={addrLabel}
                    onChange={(e) => setAddrLabel(e.target.value)}
                    required
                  />
                  <TextField
                    id="addr-recipient"
                    label={t('recipientName')}
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    required
                  />
                  <TextField
                    id="addr-phone"
                    label={t('phoneNumber')}
                    value={addrPhone}
                    onChange={(e) => setAddrPhone(e.target.value)}
                    placeholder="+252615001122"
                    required
                  />
                  <SelectField
                    id="addr-region"
                    label={t('regionLabel')}
                    value={addrRegion}
                    onChange={(e) => {
                      const next = e.target.value;
                      setAddrRegion(next);
                      const found = SOMALIA_REGIONS.find((r) => r.nameEn === next);
                      if (found && found.cities.length > 0) setAddrCity(found.cities[0]);
                    }}
                  >
                    {SOMALIA_REGIONS.map((region) => (
                      <option key={region.code} value={region.nameEn}>
                        {locale === 'so' ? region.nameSo : region.nameEn}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    id="addr-city"
                    label={t('cityLabel')}
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                  >
                    {addressCities.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </SelectField>
                  <TextField
                    id="addr-district"
                    label={t('districtLabel')}
                    value={addrDistrict}
                    onChange={(e) => setAddrDistrict(e.target.value)}
                    placeholder="Hodan"
                  />
                  <TextField
                    id="addr-street"
                    label={t('streetAddressLabel')}
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    placeholder="Maka Al Mukarama Rd, House 14"
                    required
                  />
                  <TextField
                    id="addr-landmark"
                    label={t('landmarkLabel')}
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="Near KM4"
                  />
                </div>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13,
                    color: '#0F172A',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={addrDefault}
                    onChange={(e) => setAddrDefault(e.target.checked)}
                  />
                  {t('setAsDefault')}
                </label>
                <div>
                  <Button type="submit" variant="accent" size="md" loading={savingAddress}>
                    {editingAddressId ? 'Update address' : t('saveAddress')}
                  </Button>
                  {editingAddressId ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      onClick={() => setEditingAddressId(null)}
                    >
                      Cancel edit
                    </Button>
                  ) : null}
                </div>
              </form>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
