'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, KeyRound, LayoutDashboard, ShieldAlert, Store, XCircle } from 'lucide-react';
import type {
  AccessControlSummary,
  SellerApplicationDto,
  SellerBusinessDetailDto,
  SellerReviewDecision,
  VerificationStatus,
} from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { buildAdminNav } from '../../components/admin-nav';

export default function AdminSellersVerificationPage() {
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState<AccessControlSummary | null>(null);
  const [applications, setApplications] = useState<SellerApplicationDto[]>([]);
  const [businesses, setBusinesses] = useState<SellerBusinessDetailDto[]>([]);
  const [selectedApplication, setSelectedApplication] = useState<SellerApplicationDto | null>(null);
  const [statusFilter, setStatusFilter] = useState<VerificationStatus | ''>('');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    let accessRes: AccessControlSummary;
    try {
      accessRes = await adminApi.getMyAccess();
      setAccess(accessRes);
    } catch {
      setAccess(null);
      setApplications([]);
      setBusinesses([]);
      setLoading(false);
      return;
    }
    if (hasPermission(accessRes, 'sellers.verify')) {
      try {
        const [appRes, bizRes] = await Promise.all([
          adminApi.adminListSellerApplications(statusFilter ? { status: statusFilter } : undefined),
          adminApi.adminListBusinesses({ limit: 50 }),
        ]);
        setApplications(appRes.items);
        setBusinesses(bizRes.items);
      } catch (err) {
        setErrorMessage(extractAdminError(err, 'Failed to load seller verification queue'));
      }
    }
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  async function handleDecision(appId: string, decision: SellerReviewDecision) {
    setErrorMessage(null);
    setNotice(null);
    const note = reviewNotes[appId]?.trim() || undefined;
    try {
      const updated = await adminApi.adminReviewSellerApplication(appId, {
        decision,
        note,
        ...(decision === 'REJECT'
          ? { rejectionReason: note || 'Verification criteria not met' }
          : {}),
      });
      setNotice(`Application ${updated.businessName} moved to ${updated.status}.`);
      await loadQueue();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to apply verification decision'));
    }
  }

  async function handleViewApplication(applicationId: string) {
    setErrorMessage(null);
    try {
      setSelectedApplication(await adminApi.adminGetSellerApplication(applicationId));
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to load seller application details'));
    }
  }

  async function handleToggleVisibility(businessId: string, nextActive: boolean) {
    setErrorMessage(null);
    setNotice(null);
    try {
      const updated = await adminApi.adminUpdateBusinessVisibility(businessId, {
        isPubliclyActive: nextActive,
        reason: nextActive
          ? 'Restored public storefront eligibility'
          : 'Disabled public visibility from Admin Governance',
      });
      setNotice(
        `${updated.displayName} is now ${updated.isPubliclyActive ? 'publicly eligible' : 'hidden from public discovery'}.`,
      );
      await loadQueue();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to update business visibility'));
    }
  }

  async function handleOpenSignedKycDocument(mediaAssetId: string) {
    setErrorMessage(null);
    setNotice(null);
    try {
      const accessUrl = await adminApi.getMediaAccessUrl(mediaAssetId);
      setNotice(
        `Signed private KYC URL generated (expires ${accessUrl.expiresAt ?? 'shortly'}).`,
      );
      window.open(accessUrl.url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to generate signed KYC document URL'));
    }
  }

  const sidebarItems = buildAdminNav('/sellers', access);

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'superAdmin')} items={sidebarItems} />
      <main
        style={{
          flex: 1,
          padding: 'clamp(20px, 3vw, 32px)',
          display: 'grid',
          gap: 24,
          alignContent: 'start',
        }}
      >
        <header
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
              {translate('en', 'sellerVerificationQueue')}
            </h1>
            <p className="dk-caption" style={{ margin: '4px 0 0' }}>
              Verify seller applications, inspect private KYC metadata, and activate approved
              businesses (`sellers.verify`).
            </p>
          </div>
          <VerifiedBadge label="KYC Review" />
        </header>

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

        {loading ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <Skeleton height={24} width="40%" />
            <Skeleton height={90} />
          </div>
        ) : !access ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <div className="dk-h3" style={{ margin: 0 }}>
              Admin Sign-In Required
            </div>
            <Link
              href="/login"
              className="dk-btn dk-btn-primary dk-btn-sm"
              style={{ width: 'fit-content' }}
            >
              {translate('en', 'adminPortalLogin')}
            </Link>
          </div>
        ) : !hasPermission(access, 'sellers.verify') ? (
          <div
            className="dk-card"
            style={{
              padding: 24,
              display: 'grid',
              gap: 12,
              borderColor: '#FECACA',
              background: '#FEF2F2',
            }}
          >
            <div
              className="dk-h3"
              style={{ margin: 0, color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 8 }}
            >
              <ShieldAlert size={18} aria-hidden="true" />
              {translate('en', 'accessDeniedTitle')}
            </div>
            <p className="dk-caption" style={{ margin: 0, color: '#7F1D1D' }}>
              {translate('en', 'accessDeniedBody')} Required permission: <code>sellers.verify</code>
              .
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ maxWidth: 260 }}>
              <SelectField
                id="seller-status-filter"
                label={translate('en', 'verificationStatusLabel')}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as VerificationStatus | '')}
              >
                <option value="">All statuses</option>
                <option value="SUBMITTED">SUBMITTED</option>
                <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                <option value="MORE_INFO_REQUIRED">MORE_INFO_REQUIRED</option>
                <option value="APPROVED">APPROVED</option>
                <option value="REJECTED">REJECTED</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </SelectField>
            </div>

            {applications.length === 0 ? (
              <div className="dk-card" style={{ padding: 24 }}>
                <p className="dk-caption" style={{ margin: 0 }}>
                  {translate('en', 'emptyBody')}
                </p>
              </div>
            ) : (
              applications.map((item) => (
                <div
                  key={item.id}
                  className="dk-card"
                  style={{ padding: 20, display: 'grid', gap: 12 }}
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
                    <div>
                      <div className="dk-h3" style={{ margin: 0 }}>
                        {item.businessName}
                      </div>
                      <div className="dk-caption">
                        {item.legalName} · {item.businessType} · {item.contactPhone} · {item.city},{' '}
                        {item.region}
                      </div>
                    </div>
                    <span
                      className={
                        item.status === 'APPROVED'
                          ? 'dk-badge dk-badge-verified'
                          : 'dk-badge dk-badge-wholesale'
                      }
                    >
                      {item.status}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gap: 6, fontSize: 12, color: '#475569' }}>
                    <div>
                      KYC Documents:{' '}
                      {item.documents
                        .map((d) => `${d.documentType} (${d.privateAssetKey})`)
                        .join(' · ') || 'None'}
                    </div>
                    {item.documents.some((d) => Boolean(d.mediaAssetId)) ? (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {item.documents
                          .filter((d) => Boolean(d.mediaAssetId))
                          .map((d) => (
                            <Button
                              key={d.id}
                              variant="secondary"
                              size="sm"
                              onClick={() => void handleOpenSignedKycDocument(d.mediaAssetId!)}
                            >
                              <ExternalLink size={13} aria-hidden="true" />
                              {translate('en', 'openSignedKyc')} ({d.documentType})
                            </Button>
                          ))}
                      </div>
                    ) : null}
                  </div>

                  <div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        void handleViewApplication(item.id);
                      }}
                    >
                      {selectedApplication?.id === item.id
                        ? 'Refresh details'
                        : 'View full application'}
                    </Button>
                  </div>
                  {selectedApplication?.id === item.id ? (
                    <div className="dk-card" style={{ padding: 14, display: 'grid', gap: 6 }}>
                      <strong>Application details</strong>
                      <span className="dk-caption">
                        Contact: {selectedApplication.contactEmail ?? '—'} ·{' '}
                        {selectedApplication.contactPhone}
                      </span>
                      <span className="dk-caption">
                        Address: {selectedApplication.addressLine}
                        {selectedApplication.district
                          ? `, ${selectedApplication.district}`
                          : ''} · {selectedApplication.city}, {selectedApplication.region}
                      </span>
                      <span className="dk-caption">
                        License/Tax ID: {selectedApplication.taxIdOrLicenseNo ?? '—'} · Payout:{' '}
                        {selectedApplication.payoutChannel}
                      </span>
                      <span className="dk-caption">
                        Review history:{' '}
                        {selectedApplication.history
                          .map((entry) => `${entry.toStatus} (${entry.createdAt})`)
                          .join(' · ') || 'No reviews yet'}
                      </span>
                    </div>
                  ) : null}

                  <TextField
                    id={`note-${item.id}`}
                    label={translate('en', 'reviewNoteLabel')}
                    value={reviewNotes[item.id] ?? ''}
                    onChange={(e) =>
                      setReviewNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Reason or verification note"
                  />

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {item.status === 'SUBMITTED' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleDecision(item.id, 'START_REVIEW')}
                      >
                        Start Review
                      </Button>
                    ) : null}
                    {item.status === 'SUBMITTED' || item.status === 'UNDER_REVIEW' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleDecision(item.id, 'REQUEST_MORE_INFO')}
                      >
                        Request More Info
                      </Button>
                    ) : null}
                    {item.status === 'SUBMITTED' ||
                    item.status === 'UNDER_REVIEW' ||
                    item.status === 'MORE_INFO_REQUIRED' ? (
                      <>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleDecision(item.id, 'APPROVE')}
                        >
                          <CheckCircle2 size={14} aria-hidden="true" />
                          Approve
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDecision(item.id, 'REJECT')}
                        >
                          <XCircle size={14} aria-hidden="true" />
                          Reject
                        </Button>
                      </>
                    ) : null}
                    {item.status === 'APPROVED' ? (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => handleDecision(item.id, 'SUSPEND')}
                      >
                        Suspend
                      </Button>
                    ) : null}
                    {item.status === 'SUSPENDED' ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleDecision(item.id, 'REINSTATE')}
                      >
                        Reinstate
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}

            <section className="dk-card" style={{ padding: 20, display: 'grid', gap: 12 }}>
              <h2 className="dk-h2" style={{ margin: 0 }}>
                Verified Businesses & Public Storefront Eligibility
              </h2>
              <p className="dk-caption" style={{ margin: 0 }}>
                Disabling public visibility immediately hides the seller&apos;s shop or restaurant from public discovery and unpublishes active storefronts.
              </p>
              {businesses.length === 0 ? (
                <p className="dk-caption" style={{ margin: 0 }}>
                  No approved seller businesses yet.
                </p>
              ) : (
                businesses.map((biz) => (
                  <div
                    key={biz.id}
                    className="dk-card"
                    style={{
                      padding: 14,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>
                        {biz.displayName} ({biz.businessType})
                      </div>
                      <div className="dk-caption">
                        {biz.city}, {biz.region} · {biz.verificationStatus} ·{' '}
                        {biz.isPubliclyActive ? 'Publicly Eligible' : 'Hidden from Public'} ·{' '}
                        {biz.shop?.isPublished
                          ? `Shop live (/shops/${biz.shop.slug})`
                          : biz.restaurant?.isPublished
                            ? `Restaurant live (/restaurants/${biz.restaurant.slug})`
                            : 'Storefront unpublished'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {biz.isPubliclyActive ? (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => void handleToggleVisibility(biz.id, false)}
                        >
                          Hide from Public
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => void handleToggleVisibility(biz.id, true)}
                        >
                          Restore Public Eligibility
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
