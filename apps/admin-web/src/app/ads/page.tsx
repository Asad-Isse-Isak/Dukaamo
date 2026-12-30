'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Megaphone, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import type { AdCampaignDto, AdPlacement } from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { buildAdminNav } from '../../components/admin-nav';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { useAdminAuth } from '../../lib/use-admin-auth';

export default function AdminAdsPage() {
  const { loading: authLoading, access, authError } = useAdminAuth();
  const [items, setItems] = useState<AdCampaignDto[]>([]);
  const [title, setTitle] = useState('');
  const [placement, setPlacement] = useState<AdPlacement>('HOME_BANNER');
  const [targetUrl, setTargetUrl] = useState('/products');
  const [budgetUsd, setBudgetUsd] = useState('100');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = hasPermission(access, 'ads.manage');

  const load = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      setItems(await adminApi.listAdminAds());
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to load ad campaigns'));
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    if (authLoading || !access) return;
    void load();
  }, [authLoading, access, load]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const created = await adminApi.createAdminAd({
        title: title.trim(),
        placement,
        targetUrl: targetUrl.trim(),
        budgetUsd: Number(budgetUsd) || 0,
        status: 'ACTIVE',
      });
      setTitle('');
      setNotice(`Campaign "${created.title}" created.`);
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to create campaign'));
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(ad: AdCampaignDto) {
    const next = ad.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    try {
      await adminApi.updateAdminAd(ad.id, { status: next });
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to update campaign'));
    }
  }

  async function remove(ad: AdCampaignDto) {
    try {
      await adminApi.deleteAdminAd(ad.id);
      setNotice(`Campaign "${ad.title}" deleted.`);
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to delete campaign'));
    }
  }

  if (authLoading || !access) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#F5F9F7', color: '#0E5A43', fontSize: 14, fontWeight: 600 }}>
        {authError ?? 'Verifying admin session…'}
      </main>
    );
  }

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'superAdmin')} items={buildAdminNav('/ads', access)} />
      <main className="dk-admin-main">
        <header className="dk-admin-header">
          <div>
            <span className="dk-admin-eyebrow">ADVERTISING</span>
            <h1 className="dk-h1" style={{ margin: '4px 0 0' }}>Ad Campaigns</h1>
            <p className="dk-caption" style={{ margin: '2px 0 0' }}>
              Manage sponsored placements across hero banners, search results, and categories.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </Button>
        </header>

        {notice ? <div role="status" className="dk-card" style={{ padding: '10px 14px', background: '#ECFDF5', borderColor: '#A7F3D0', color: '#065F46', fontSize: 13, fontWeight: 600 }}>{notice}</div> : null}
        {errorMessage ? <div role="alert" className="dk-card" style={{ padding: '10px 14px', background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>{errorMessage}</div> : null}

        {!canManage ? (
          <div className="dk-card" style={{ padding: 20, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C', display: 'flex', gap: 8, alignItems: 'center' }}>
            <ShieldAlert size={18} aria-hidden="true" /> Required permission: <code>ads.manage</code>
          </div>
        ) : (
          <div className="dk-admin-split">
            <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0 }}>New Campaign</h2>
              <form onSubmit={handleCreate} style={{ display: 'grid', gap: 10 }}>
                <TextField id="ad-title" label="Campaign Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Holiday Wholesale Banner" required />
                <SelectField id="ad-placement" label="Placement" value={placement} onChange={(e) => setPlacement(e.target.value as AdPlacement)}>
                  <option value="HOME_HERO">Home Hero</option>
                  <option value="HOME_BANNER">Home Banner</option>
                  <option value="SEARCH_TOP">Search Top</option>
                  <option value="CATEGORY_SPOTLIGHT">Category Spotlight</option>
                </SelectField>
                <TextField id="ad-url" label="Target URL" value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} required />
                <TextField id="ad-budget" label="Budget (USD)" value={budgetUsd} onChange={(e) => setBudgetUsd(e.target.value)} />
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  <Plus size={14} aria-hidden="true" /> {saving ? 'Creating…' : 'Launch Campaign'}
                </Button>
              </form>
            </section>

            <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0 }}>Campaigns ({items.length})</h2>
              {loading ? (
                <Skeleton height={160} />
              ) : items.length === 0 ? (
                <div className="dk-caption">No ad campaigns created yet.</div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {items.map((ad) => (
                    <div key={ad.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 14px', borderRadius: 12, background: '#F8FBF9', border: '1px solid #E3EDE8' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Megaphone size={14} color="#0E5A43" aria-hidden="true" />
                          <strong>{ad.title}</strong>
                          <span className="dk-badge" style={{ background: ad.status === 'ACTIVE' ? '#ECFDF5' : '#F1F5F9', color: ad.status === 'ACTIVE' ? '#065F46' : '#475569' }}>
                            {ad.status}
                          </span>
                        </div>
                        <div className="dk-caption" style={{ marginTop: 2 }}>
                          {ad.placement.replace(/_/g, ' ')} · Budget ${ad.budgetUsd} · {ad.targetUrl}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <Button variant="secondary" size="sm" onClick={() => void toggleStatus(ad)}>
                          {ad.status === 'ACTIVE' ? 'Pause' : 'Activate'}
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => void remove(ad)}>
                          <Trash2 size={13} aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
