'use client';

import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Send,
  ShieldCheck,
  Store,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { BusinessType, SellerApplicationDto } from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { SOMALIA_REGIONS, translate, type Locale } from '@dukaamo/shared';
import {
  buildSellerNav,
  DashboardAuthGate,
  DashboardHeaderBar,
} from '../../../components/dashboard-shell';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';
import { uploadFileToCloudinary } from '../../../lib/media-upload';
import { useRequireAuth } from '../../../lib/use-require-auth';

export default function SellerOnboardingPage() {
  const { loading: authLoading, user: authUser, access, error: authError, signOut } = useRequireAuth();
  const [locale] = useState<Locale>('en');
  const [loadingApplications, setLoadingApplications] = useState(false);
  const [applications, setApplications] = useState<SellerApplicationDto[]>([]);

  const [businessName, setBusinessName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [businessType, setBusinessType] = useState<BusinessType>('RETAIL_SHOP');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [region, setRegion] = useState('Banadir');
  const [city, setCity] = useState('Mogadishu');
  const [addressLine, setAddressLine] = useState('');
  const [taxIdOrLicenseNo, setTaxIdOrLicenseNo] = useState('');
  const [payoutChannel, setPayoutChannel] = useState<'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'BANK'>(
    'WAAFIPAY',
  );

  // Business License only (simplified flow)
  const [docName, setDocName] = useState('');
  const [docKey, setDocKey] = useState('');
  const [mediaConfigured, setMediaConfigured] = useState<boolean | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const availableCities = useMemo(() => {
    const found = SOMALIA_REGIONS.find((r) => r.nameEn === region);
    return found ? [...found.cities] : ['Mogadishu'];
  }, [region]);

  const loadApplications = useCallback(async () => {
    setLoadingApplications(true);
    setErrorMessage(null);
    try {
      const [rows, cfg] = await Promise.all([
        marketplaceApi.listMySellerApplications(),
        marketplaceApi.getMediaConfigStatus().catch(() => null),
      ]);
      setMediaConfigured(cfg ? cfg.configured : null);
      setApplications(rows);
      if (rows[0]) {
        setBusinessName(rows[0].businessName);
        setLegalName(rows[0].legalName);
        setBusinessType(rows[0].businessType);
        setContactPhone(rows[0].contactPhone);
        setContactEmail(rows[0].contactEmail ?? '');
        setRegion(rows[0].region);
        setCity(rows[0].city);
        setAddressLine(rows[0].addressLine);
        setTaxIdOrLicenseNo(rows[0].taxIdOrLicenseNo ?? '');
        setPayoutChannel(rows[0].payoutChannel);
      }
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load your seller applications'));
      setApplications([]);
    } finally {
      setLoadingApplications(false);
    }
  }, []);

  useEffect(() => {
    if (!authUser) return;
    void loadApplications();
  }, [authUser, loadApplications]);

  const activeApp = applications[0] ?? null;
  const editable =
    activeApp !== null &&
    (activeApp.status === 'DRAFT' || activeApp.status === 'MORE_INFO_REQUIRED');
  const hasLicenseDoc = Boolean(activeApp && activeApp.documents.length > 0);
  const currentStep = !activeApp ? 1 : !hasLicenseDoc ? 2 : 3;

  async function handleCreateDraft(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      await marketplaceApi.createSellerApplication({
        businessName,
        legalName,
        businessType,
        contactPhone,
        ...(contactEmail.trim() ? { contactEmail: contactEmail.trim() } : {}),
        region,
        city,
        addressLine,
        ...(taxIdOrLicenseNo.trim() ? { taxIdOrLicenseNo: taxIdOrLicenseNo.trim() } : {}),
        payoutChannel,
      });
      setNotice('Business details saved. Next, upload your Business License to submit for review.');
      await loadApplications();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to create seller application'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateDraft(event: FormEvent) {
    event.preventDefault();
    if (!activeApp) return;
    setSubmitting(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      await marketplaceApi.updateSellerApplication(activeApp.id, {
        businessName,
        legalName,
        businessType,
        contactPhone,
        ...(contactEmail.trim() ? { contactEmail: contactEmail.trim() } : {}),
        region,
        city,
        addressLine,
        ...(taxIdOrLicenseNo.trim() ? { taxIdOrLicenseNo: taxIdOrLicenseNo.trim() } : {}),
        payoutChannel,
      });
      setNotice('Business details updated.');
      await loadApplications();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to update seller application'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBusinessLicenseUpload(file: File | null) {
    if (!file || !activeApp) return;
    setUploadingMedia(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      const asset = await uploadFileToCloudinary({
        file,
        purpose: 'KYC_DOCUMENT',
        applicationId: activeApp.id,
      });
      await marketplaceApi.attachSellerDocument(activeApp.id, {
        documentType: 'BUSINESS_LICENSE',
        mediaAssetId: asset.id,
        privateAssetKey: asset.assetKey,
        fileName: asset.fileName,
        mimeType: asset.mimeType,
        byteSize: asset.byteSize,
      });
      setDocName(asset.fileName);
      setDocKey(asset.assetKey);
      setNotice('Business License uploaded securely. You can now submit your application.');
      await loadApplications();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to upload Business License'));
    } finally {
      setUploadingMedia(false);
    }
  }

  async function handleFallbackAttachLicense(event: FormEvent) {
    event.preventDefault();
    if (!activeApp) return;
    const cleanName = docName.trim() || 'business-license.pdf';
    const generatedKey =
      docKey.trim() ||
      `kyc/private/${activeApp.id.slice(0, 8)}-business-license-${Date.now()}.pdf`;
    setSubmitting(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      await marketplaceApi.attachSellerDocument(activeApp.id, {
        documentType: 'BUSINESS_LICENSE',
        privateAssetKey: generatedKey,
        fileName: cleanName,
        mimeType: cleanName.toLowerCase().endsWith('.png')
          ? 'image/png'
          : cleanName.toLowerCase().endsWith('.jpg') || cleanName.toLowerCase().endsWith('.jpeg')
            ? 'image/jpeg'
            : 'application/pdf',
        byteSize: 204800,
      });
      setDocName('');
      setDocKey('');
      setNotice('Business License reference attached. Click Submit for Verification to finish.');
      await loadApplications();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to attach Business License'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemoveDoc(docId: string) {
    if (!activeApp) return;
    setNotice(null);
    setErrorMessage(null);
    try {
      await marketplaceApi.deleteSellerDocument(activeApp.id, docId);
      setNotice('Business License removed.');
      await loadApplications();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to remove document'));
    }
  }

  async function handleSubmitApplication() {
    if (!activeApp) return;
    setSubmitting(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      await marketplaceApi.submitSellerApplication(activeApp.id);
      setNotice('Your application and Business License have been submitted for admin review.');
      await loadApplications();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to submit application'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePreviewPrivateDoc(mediaAssetId: string) {
    setErrorMessage(null);
    try {
      const signed = await marketplaceApi.getMediaAccessUrl(mediaAssetId);
      window.open(signed.url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to open signed Business License'));
    }
  }

  if (authLoading || !authUser) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  const sidebarItems = buildSellerNav('/seller/onboarding', access);

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'sellerCenter')} items={sidebarItems} />
      <main className="dk-dash-main">
        <DashboardHeaderBar
          eyebrow="SELLER VERIFICATION"
          title={t('sellerOnboarding')}
          subtitle="Fast verification: enter your business info and upload your Business License only."
          user={authUser}
          roleLabel={access?.roles.join(', ') || authUser.accountType}
          onSignOut={signOut}
          extra={<VerifiedBadge label="Business License Only" />}
        />

        {/* 3-Step Visual Progress Tracker */}
        <nav aria-label="Onboarding steps" className="dk-steps-bar">
          {[
            { num: 1, title: 'Business Info' },
            { num: 2, title: 'Business License' },
            { num: 3, title: 'Submit for Review' },
          ].map((step) => {
            const done =
              (step.num === 1 && activeApp !== null) ||
              (step.num === 2 && hasLicenseDoc) ||
              (step.num === 3 &&
                activeApp !== null &&
                !['DRAFT', 'MORE_INFO_REQUIRED'].includes(activeApp.status));
            const active = currentStep === step.num && !done;
            return (
              <div
                key={step.num}
                className="dk-step-item"
                data-done={done ? 'true' : 'false'}
                data-active={active ? 'true' : 'false'}
              >
                <span className="dk-step-circle">
                  {done ? <CheckCircle2 size={15} aria-hidden="true" /> : step.num}
                </span>
                <span className="dk-step-label">{step.title}</span>
              </div>
            );
          })}
        </nav>

        {notice ? (
          <div
            role="status"
            style={{
              padding: '12px 16px',
              borderRadius: 14,
              background: '#EEF7F3',
              border: '1px solid #C9E5D8',
              color: '#0E5A43',
              fontSize: 13.5,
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
              borderRadius: 14,
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              color: '#B91C1C',
              fontSize: 13.5,
              fontWeight: 600,
            }}
          >
            {errorMessage}
          </div>
        ) : null}

        {loadingApplications ? (
          <div className="dk-dash-card" style={{ display: 'grid', gap: 12 }}>
            <Skeleton height={26} width="45%" />
            <Skeleton height={100} />
          </div>
        ) : activeApp ? (
          <div style={{ display: 'grid', gap: 18 }}>
            {/* Status Summary Card */}
            <div className="dk-dash-card" style={{ display: 'grid', gap: 12 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <span
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      background: '#EFF6F3',
                      color: '#0E5A43',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Store size={20} aria-hidden="true" />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 17, fontWeight: 800, color: '#10201B' }}>
                      {activeApp.businessName}
                    </div>
                    <div style={{ fontSize: 13, color: '#5D6F68' }}>
                      {activeApp.legalName} · {activeApp.businessType} · {activeApp.city}, {activeApp.region}
                    </div>
                  </div>
                </div>
                <span
                  className={
                    activeApp.status === 'APPROVED'
                      ? 'dk-badge dk-badge-verified'
                      : 'dk-badge dk-badge-wholesale'
                  }
                >
                  {activeApp.status}
                </span>
              </div>

              {activeApp.reviewNotes ? (
                <div style={{ padding: 12, borderRadius: 12, background: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E', fontSize: 13 }}>
                  <strong>Reviewer note:</strong> {activeApp.reviewNotes}
                </div>
              ) : null}
              {activeApp.rejectionReason ? (
                <div style={{ padding: 12, borderRadius: 12, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 13 }}>
                  <strong>Rejection reason:</strong> {activeApp.rejectionReason}
                </div>
              ) : null}
              {activeApp.business ? (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: '#EEF7F3',
                    color: '#0E5A43',
                    fontSize: 13,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <ShieldCheck size={16} aria-hidden="true" />
                    Approved Business: {activeApp.business.displayName} (
                    {activeApp.business.isPubliclyActive ? 'Publicly Active' : 'Paused'})
                  </span>
                  <Link href="/seller/shop" style={{ color: '#0E5A43', fontWeight: 700, textDecoration: 'none' }}>
                    Manage Storefront →
                  </Link>
                </div>
              ) : null}
            </div>

            {/* Streamlined Business License Upload Card */}
            <div className="dk-dash-card" style={{ display: 'grid', gap: 16 }}>
              <div>
                <h2
                  style={{
                    margin: 0,
                    fontSize: 17,
                    fontWeight: 800,
                    color: '#10201B',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <FileCheck2 size={19} color="#0E5A43" aria-hidden="true" />
                  Business License
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 13.5, color: '#5D6F68' }}>
                  Only your official Business License is required to get verified on Dukaamo.
                </p>
              </div>

              {activeApp.documents.length > 0 ? (
                <div style={{ display: 'grid', gap: 10 }}>
                  {activeApp.documents.map((doc) => (
                    <div
                      key={doc.id}
                      style={{
                        padding: 14,
                        borderRadius: 14,
                        border: '1px solid #D9E8E1',
                        background: '#F8FBFA',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <span
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: 10,
                            background: '#FFFFFF',
                            border: '1px solid #DCE8E2',
                            display: 'grid',
                            placeItems: 'center',
                            color: '#0E5A43',
                            flexShrink: 0,
                          }}
                        >
                          <FileCheck2 size={18} aria-hidden="true" />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 13.5, color: '#10201B', wordBreak: 'break-word' }}>
                            {doc.fileName}
                          </div>
                          <div style={{ fontSize: 12, color: '#5D6F68' }}>
                            Business License · Status: <strong>{doc.reviewStatus}</strong>
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        {doc.mediaAssetId ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              void handlePreviewPrivateDoc(doc.mediaAssetId!);
                            }}
                          >
                            <ExternalLink size={14} aria-hidden="true" />
                            <span>View file</span>
                          </Button>
                        ) : null}
                        {editable ? (
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            aria-label="Remove Business License"
                            onClick={() => void handleRemoveDoc(doc.id)}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {editable ? (
                <div style={{ display: 'grid', gap: 14 }}>
                  <label
                    htmlFor="business-license-file"
                    style={{
                      padding: '28px 20px',
                      borderRadius: 18,
                      border: '2px dashed #8EC4AE',
                      background: '#F4FAF7',
                      display: 'grid',
                      justifyItems: 'center',
                      textAlign: 'center',
                      gap: 10,
                      cursor: uploadingMedia || mediaConfigured === false ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <span
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: 16,
                        background: '#FFFFFF',
                        border: '1px solid #D2E6DD',
                        color: '#0E5A43',
                        display: 'grid',
                        placeItems: 'center',
                        boxShadow: '0 6px 16px rgba(14, 90, 67, 0.08)',
                      }}
                    >
                      <UploadCloud size={24} aria-hidden="true" />
                    </span>
                    <div style={{ fontSize: 15, fontWeight: 700, color: '#10201B' }}>
                      {uploadingMedia ? t('uploadingMedia') : 'Upload your Business License'}
                    </div>
                    <div style={{ fontSize: 13, color: '#5D6F68', maxWidth: 420 }}>
                      {mediaConfigured === false
                        ? 'Cloud file storage is not configured in this local environment yet. Use the reference form below to continue.'
                        : 'Select PDF, PNG, JPG, or WEBP (max 10 MB). Your document is encrypted and only visible to verification admins.'}
                    </div>
                    <input
                      id="business-license-file"
                      type="file"
                      accept=".pdf,image/png,image/jpeg,image/webp"
                      disabled={uploadingMedia || mediaConfigured === false}
                      style={{ maxWidth: '100%', fontSize: 13 }}
                      onChange={(e) => {
                        void handleBusinessLicenseUpload(e.target.files?.[0] ?? null);
                      }}
                    />
                  </label>

                  {/* Friendly fallback only when Cloudinary is not configured */}
                  {mediaConfigured === false ? (
                    <form
                      onSubmit={handleFallbackAttachLicense}
                      style={{
                        display: 'grid',
                        gap: 12,
                        padding: 16,
                        borderRadius: 14,
                        background: '#F8FBFA',
                        border: '1px solid #E2ECE7',
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#10201B' }}>
                        Attach Business License Reference (Local Dev)
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                        <TextField
                          id="license-file-name"
                          label="License File Name"
                          placeholder="my-business-license.pdf"
                          value={docName}
                          onChange={(e) => setDocName(e.target.value)}
                          required
                        />
                        <TextField
                          id="license-ref-note"
                          label="License Reference (optional)"
                          placeholder="Auto-generated if empty"
                          value={docKey}
                          onChange={(e) => setDocKey(e.target.value)}
                        />
                      </div>
                      <div>
                        <button
                          type="submit"
                          className="dk-pill-btn dk-pill-btn-outline"
                          disabled={submitting}
                          style={{ padding: '10px 20px', fontSize: 13.5 }}
                        >
                          Attach Business License
                        </button>
                      </div>
                    </form>
                  ) : null}

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, flexWrap: 'wrap', paddingTop: 4 }}>
                    <button
                      type="button"
                      className="dk-pill-btn dk-pill-btn-primary"
                      onClick={() => void handleSubmitApplication()}
                      disabled={submitting || uploadingMedia || activeApp.documents.length === 0}
                      style={{ minHeight: 46, padding: '0 26px', fontSize: 14.5 }}
                    >
                      <Send size={15} aria-hidden="true" />
                      <span>{t('submitApplication')}</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Editable Business Info Details */}
            {editable ? (
              <form onSubmit={handleUpdateDraft} className="dk-dash-card" style={{ display: 'grid', gap: 14 }}>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#10201B' }}>
                  Business Details
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
                  <TextField
                    id="edit-business-name"
                    label={t('businessNameLabel')}
                    value={businessName}
                    onChange={(event) => setBusinessName(event.target.value)}
                    required
                  />
                  <TextField
                    id="edit-legal-name"
                    label={t('legalNameLabel')}
                    value={legalName}
                    onChange={(event) => setLegalName(event.target.value)}
                    required
                  />
                  <TextField
                    id="edit-contact-phone"
                    label={t('phoneNumber')}
                    value={contactPhone}
                    onChange={(event) => setContactPhone(event.target.value)}
                    required
                  />
                  <TextField
                    id="edit-contact-email"
                    label={t('emailAddress')}
                    value={contactEmail}
                    onChange={(event) => setContactEmail(event.target.value)}
                  />
                  <SelectField
                    id="edit-business-type"
                    label={t('businessTypeLabel')}
                    value={businessType}
                    onChange={(event) => setBusinessType(event.target.value as BusinessType)}
                  >
                    <option value="RETAIL_SHOP">Retail Shop</option>
                    <option value="WHOLESALER">Wholesaler / Supplier</option>
                    <option value="RESTAURANT">Restaurant / Food</option>
                    <option value="MULTI_CHANNEL">Multi-Channel</option>
                  </SelectField>
                  <SelectField
                    id="edit-region"
                    label={t('regionLabel')}
                    value={region}
                    onChange={(event) => {
                      const nextRegion = event.target.value;
                      setRegion(nextRegion);
                      setCity(
                        SOMALIA_REGIONS.find((item) => item.nameEn === nextRegion)?.cities[0] ??
                          'Mogadishu',
                      );
                    }}
                  >
                    {SOMALIA_REGIONS.map((item) => (
                      <option key={item.code} value={item.nameEn}>
                        {item.nameEn}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    id="edit-city"
                    label={t('cityLabel')}
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                  >
                    {availableCities.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </SelectField>
                  <TextField
                    id="edit-address-line"
                    label={t('streetAddressLabel')}
                    value={addressLine}
                    onChange={(event) => setAddressLine(event.target.value)}
                    required
                  />
                  <TextField
                    id="edit-license"
                    label="Business License Number"
                    value={taxIdOrLicenseNo}
                    onChange={(event) => setTaxIdOrLicenseNo(event.target.value)}
                  />
                  <SelectField
                    id="edit-payout"
                    label="Primary Payout Rail"
                    value={payoutChannel}
                    onChange={(event) =>
                      setPayoutChannel(event.target.value as typeof payoutChannel)
                    }
                  >
                    <option value="WAAFIPAY">WaafiPay</option>
                    <option value="EVC_PLUS">EVC Plus</option>
                    <option value="ZAAD">ZAAD</option>
                    <option value="BANK">Bank Transfer</option>
                  </SelectField>
                </div>
                <div>
                  <button
                    type="submit"
                    className="dk-pill-btn dk-pill-btn-outline"
                    disabled={submitting}
                    style={{ padding: '10px 20px', fontSize: 13.5 }}
                  >
                    Save business details
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        ) : (
          <form onSubmit={handleCreateDraft} className="dk-dash-card" style={{ display: 'grid', gap: 18 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#10201B' }}>
                Step 1 — Business Details
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: 13.5, color: '#5D6F68' }}>
                After saving, you will only need to upload your Business License to submit for verification.
              </p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
              <TextField
                id="app-biz-name"
                label={t('businessNameLabel')}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Banadir Wholesale Mart"
                required
              />
              <TextField
                id="app-legal-name"
                label={t('legalNameLabel')}
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                placeholder="Banadir Wholesale Mart LLC"
                required
              />
              <SelectField
                id="app-biz-type"
                label={t('businessTypeLabel')}
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value as BusinessType)}
              >
                <option value="RETAIL_SHOP">Retail Shop</option>
                <option value="WHOLESALER">Wholesaler / Supplier</option>
                <option value="RESTAURANT">Restaurant / Food</option>
                <option value="MULTI_CHANNEL">Multi-Channel</option>
              </SelectField>
              <TextField
                id="app-phone"
                label={t('phoneNumber')}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+252615001122"
                required
              />
              <TextField
                id="app-email"
                label={t('emailAddress')}
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="trade@banadirmart.so"
              />
              <SelectField
                id="app-region"
                label={t('regionLabel')}
                value={region}
                onChange={(e) => {
                  const next = e.target.value;
                  setRegion(next);
                  const found = SOMALIA_REGIONS.find((r) => r.nameEn === next);
                  if (found && found.cities.length > 0) setCity(found.cities[0]);
                }}
              >
                {SOMALIA_REGIONS.map((item) => (
                  <option key={item.code} value={item.nameEn}>
                    {item.nameEn}
                  </option>
                ))}
              </SelectField>
              <SelectField
                id="app-city"
                label={t('cityLabel')}
                value={city}
                onChange={(e) => setCity(e.target.value)}
              >
                {availableCities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </SelectField>
              <TextField
                id="app-address"
                label={t('streetAddressLabel')}
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                placeholder="Maka Al Mukarama Rd, Block 4"
                required
              />
              <TextField
                id="app-license"
                label="Business License Number"
                value={taxIdOrLicenseNo}
                onChange={(e) => setTaxIdOrLicenseNo(e.target.value)}
                placeholder="LIC-SO-2026-001"
              />
              <SelectField
                id="app-payout"
                label="Primary Payout Rail"
                value={payoutChannel}
                onChange={(e) =>
                  setPayoutChannel(e.target.value as 'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'BANK')
                }
              >
                <option value="WAAFIPAY">WaafiPay</option>
                <option value="EVC_PLUS">EVC Plus</option>
                <option value="ZAAD">ZAAD</option>
                <option value="BANK">Bank Transfer</option>
              </SelectField>
            </div>
            <div>
              <button
                type="submit"
                className="dk-pill-btn dk-pill-btn-primary"
                disabled={submitting}
                style={{ minHeight: 46, padding: '0 26px', fontSize: 14.5 }}
              >
                Continue to Business License →
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
