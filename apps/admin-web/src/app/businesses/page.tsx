'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, Eye, EyeOff, RefreshCw, ShieldAlert } from 'lucide-react';
import type { BusinessSummaryDto } from '@dukaamo/types';
import { Button, Sidebar, Skeleton, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { buildAdminNav } from '../../components/admin-nav';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { useAdminAuth } from '../../lib/use-admin-auth';

export default function AdminBusinessesPage() {
  const { loading: authLoading, access, authError } = useAdminAuth();
  const [businesses, setBusinesses] = useState<BusinessSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const canVerify = hasPermission(access, 'sellers.verify');

  const load = useCallback(async () => {
    if (!canVerify) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await adminApi.adminListBusinesses({ limit: 100 });
      setBusinesses(res.items);
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to load verified businesses'));
    } finally {
      setLoading(false);
    }
  }, [canVerify]);

  useEffect(() => {
    if (authLoading || !access) return;
    void load();
  }, [authLoading, access, load]);

  async function toggleVisibility(biz: BusinessSummaryDto) {
    setErrorMessage(null);
    setNotice(null);
    try {
      await adminApi.adminUpdateBusinessVisibility(biz.id, {
        isPubliclyActive: !biz.isPubliclyActive,
      });
      setNotice(`${biz.displayName} is now ${!biz.isPubliclyActive ? 'visible publicly' : 'hidden'}.`);
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to update business visibility'));
    }
  }

  if (authLoading || !access) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#F5F9F7', color: '#0E5A43', fontSize: 14, fontWeight: 600 }}>
        {authError ?? 'Verifying admin session…'}
      </main>
    );
  }

  const filtered = search.trim()
    ? businesses.filter(
        (b) =>
          b.displayName.toLowerCase().includes(search.toLowerCase()) ||
          b.legalName.toLowerCase().includes(search.toLowerCase()) ||
          b.city.toLowerCase().includes(search.toLowerCase()),
      )
    : businesses;

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'superAdmin')} items={buildAdminNav('/businesses', access)} />
      <main className="dk-admin-main">
        <header className="dk-admin-header">
          <div>
            <span className="dk-admin-eyebrow">STOREFRONT GOVERNANCE</span>
            <h1 className="dk-h1" style={{ margin: '4px 0 0' }}>Verified Businesses</h1>
            <p className="dk-caption" style={{ margin: '2px 0 0' }}>
              Manage public visibility for approved Shops, Wholesalers, and Restaurants.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <VerifiedBadge label={`${businesses.length} Businesses`} />
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw size={14} aria-hidden="true" />
              Refresh
            </Button>
          </div>
        </header>

        {notice ? (
          <div role="status" className="dk-card" style={{ padding: '10px 14px', background: '#ECFDF5', borderColor: '#A7F3D0', color: '#065F46', fontSize: 13, fontWeight: 600 }}>
            {notice}
          </div>
        ) : null}
        {errorMessage ? (
          <div role="alert" className="dk-card" style={{ padding: '10px 14px', background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>
            {errorMessage}
          </div>
        ) : null}

        {!canVerify ? (
          <div className="dk-card" style={{ padding: 20, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C', display: 'flex', gap: 8, alignItems: 'center' }}>
            <ShieldAlert size={18} aria-hidden="true" /> Required permission: <code>sellers.verify</code>
          </div>
        ) : (
          <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 14 }}>
            <input
              className="dk-input"
              placeholder="Search business name or city…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ maxWidth: 340 }}
            />
            {loading ? (
              <Skeleton height={160} />
            ) : filtered.length === 0 ? (
              <div className="dk-caption" style={{ padding: 16 }}>No businesses found.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="dk-table" style={{ width: '100%', minWidth: 640 }}>
                  <thead>
                    <tr>
                      <th>Business</th>
                      <th>Type</th>
                      <th>Location</th>
                      <th>KYC Status</th>
                      <th>Visibility</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((biz) => (
                      <tr key={biz.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Building2 size={15} color="#0E5A43" aria-hidden="true" />
                            <div>
                              <div style={{ fontWeight: 700, color: '#10201B' }}>{biz.displayName}</div>
                              <div className="dk-caption">{biz.legalName}</div>
                            </div>
                          </div>
                        </td>
                        <td>{biz.businessType.replace(/_/g, ' ')}</td>
                        <td>{biz.city}, {biz.region}</td>
                        <td><span className="dk-badge dk-badge-verified">{biz.verificationStatus}</span></td>
                        <td>
                          <span
                            className="dk-badge"
                            style={{
                              background: biz.isPubliclyActive ? '#ECFDF5' : '#F1F5F9',
                              color: biz.isPubliclyActive ? '#065F46' : '#475569',
                              fontWeight: 700,
                            }}
                          >
                            {biz.isPubliclyActive ? 'Public' : 'Hidden'}
                          </span>
                        </td>
                        <td>
                          <Button variant="secondary" size="sm" onClick={() => void toggleVisibility(biz)}>
                            {biz.isPubliclyActive ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
                            {biz.isPubliclyActive ? 'Hide' : 'Publish'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
