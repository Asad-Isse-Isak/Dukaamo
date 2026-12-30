'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, ShieldAlert, Tag, Trash2 } from 'lucide-react';
import type { PromotionDto } from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { buildAdminNav } from '../../components/admin-nav';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { useAdminAuth } from '../../lib/use-admin-auth';

export default function AdminPromotionsPage() {
  const { loading: authLoading, access, authError } = useAdminAuth();
  const [items, setItems] = useState<PromotionDto[]>([]);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [discountValue, setDiscountValue] = useState('10');
  const [minOrderAmount, setMinOrderAmount] = useState('0');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = hasPermission(access, 'promotions.manage');

  const load = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      setItems(await adminApi.listAdminPromotions());
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to load promotions'));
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
      const created = await adminApi.createAdminPromotion({
        code: code.trim().toUpperCase(),
        title: title.trim(),
        discountType,
        discountValue: Number(discountValue) || 1,
        minOrderAmount: Number(minOrderAmount) || 0,
        active: true,
      });
      setCode('');
      setTitle('');
      setNotice(`Promotion "${created.code}" created.`);
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to create promotion'));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: PromotionDto) {
    setErrorMessage(null);
    try {
      await adminApi.updateAdminPromotion(item.id, { active: !item.active });
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to update promotion'));
    }
  }

  async function remove(item: PromotionDto) {
    setErrorMessage(null);
    try {
      await adminApi.deleteAdminPromotion(item.id);
      setNotice(`Promotion "${item.code}" deleted.`);
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to delete promotion'));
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
      <Sidebar title={translate('en', 'superAdmin')} items={buildAdminNav('/promotions', access)} />
      <main className="dk-admin-main">
        <header className="dk-admin-header">
          <div>
            <span className="dk-admin-eyebrow">MARKETING &amp; DISCOUNTS</span>
            <h1 className="dk-h1" style={{ margin: '4px 0 0' }}>Promotions &amp; Coupons</h1>
            <p className="dk-caption" style={{ margin: '2px 0 0' }}>
              Create coupon codes, percentage discounts, and minimum order promotions.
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
            <ShieldAlert size={18} aria-hidden="true" /> Required permission: <code>promotions.manage</code>
          </div>
        ) : (
          <div className="dk-admin-split">
            <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0 }}>Create Promotion</h2>
              <form onSubmit={handleCreate} style={{ display: 'grid', gap: 10 }}>
                <TextField id="promo-code" label="Coupon Code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="RAMADAN10" required />
                <TextField id="promo-title" label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="10% off orders" required />
                <SelectField id="promo-type" label="Discount Type" value={discountType} onChange={(e) => setDiscountType(e.target.value as 'PERCENT' | 'FIXED')}>
                  <option value="PERCENT">Percentage (%)</option>
                  <option value="FIXED">Fixed Amount (USD)</option>
                </SelectField>
                <TextField id="promo-val" label="Discount Value" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} required />
                <TextField id="promo-min" label="Minimum Order (USD)" value={minOrderAmount} onChange={(e) => setMinOrderAmount(e.target.value)} />
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  <Plus size={14} aria-hidden="true" /> {saving ? 'Saving…' : 'Create Promotion'}
                </Button>
              </form>
            </section>

            <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0 }}>Active &amp; Saved Promotions ({items.length})</h2>
              {loading ? (
                <Skeleton height={160} />
              ) : items.length === 0 ? (
                <div className="dk-caption">No promotions created yet.</div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {items.map((p) => (
                    <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 14px', borderRadius: 12, background: '#F8FBF9', border: '1px solid #E3EDE8' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Tag size={14} color="#0E5A43" aria-hidden="true" />
                          <strong>{p.code}</strong>
                          <span className="dk-badge" style={{ background: p.active ? '#ECFDF5' : '#F1F5F9', color: p.active ? '#065F46' : '#475569' }}>
                            {p.active ? 'Active' : 'Paused'}
                          </span>
                        </div>
                        <div className="dk-caption" style={{ marginTop: 2 }}>
                          {p.title} · {p.discountType === 'PERCENT' ? `${p.discountValue}% off` : `$${p.discountValue} off`} · Min ${p.minOrderAmount}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <Button variant="secondary" size="sm" onClick={() => void toggleActive(p)}>
                          {p.active ? 'Pause' : 'Activate'}
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => void remove(p)}>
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
