'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Percent, Plus, Save, ShieldAlert, Trash2 } from 'lucide-react';
import type { CommissionRuleDto } from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { buildAdminNav } from '../../components/admin-nav';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { useAdminAuth } from '../../lib/use-admin-auth';

export default function AdminCommissionsPage() {
  const { loading: authLoading, access, authError } = useAdminAuth();
  const [defaultRate, setDefaultRate] = useState('5');
  const [minPayout, setMinPayout] = useState('10');
  const [rules, setRules] = useState<CommissionRuleDto[]>([]);
  const [ruleLabel, setRuleLabel] = useState('');
  const [ruleScope, setRuleScope] = useState<'CATEGORY' | 'CHANNEL'>('CHANNEL');
  const [ruleTarget, setRuleTarget] = useState('WHOLESALE');
  const [ruleRate, setRuleRate] = useState('3');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = hasPermission(access, 'commissions.manage');

  const load = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await adminApi.getAdminCommissions();
      setDefaultRate(String(data.defaultRatePercent));
      setMinPayout(String(data.minPayoutAmount));
      setRules(data.rules);
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to load commission rules'));
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    if (authLoading || !access) return;
    void load();
  }, [authLoading, access, load]);

  function addRule() {
    if (!ruleLabel.trim() || !ruleTarget.trim()) return;
    const rate = Number(ruleRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 50) return;
    setRules((prev) => [
      ...prev,
      {
        id: `rule-${Date.now()}`,
        label: ruleLabel.trim(),
        scope: ruleScope,
        targetValue: ruleTarget.trim(),
        ratePercent: rate,
        active: true,
      },
    ]);
    setRuleLabel('');
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const saved = await adminApi.updateAdminCommissions({
        defaultRatePercent: Number(defaultRate) || 0,
        minPayoutAmount: Number(minPayout) || 0,
        rules,
      });
      setRules(saved.rules);
      setNotice(`Saved: default commission ${saved.defaultRatePercent}%, min payout $${saved.minPayoutAmount}.`);
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to save commissions'));
    } finally {
      setSaving(false);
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
      <Sidebar title={translate('en', 'superAdmin')} items={buildAdminNav('/commissions', access)} />
      <main className="dk-admin-main">
        <header className="dk-admin-header">
          <div>
            <span className="dk-admin-eyebrow">REVENUE &amp; FEES</span>
            <h1 className="dk-h1" style={{ margin: '4px 0 0' }}>Commissions</h1>
            <p className="dk-caption" style={{ margin: '2px 0 0' }}>
              Configure default marketplace commission percentages and seller payout thresholds.
            </p>
          </div>
        </header>

        {notice ? <div role="status" className="dk-card" style={{ padding: '10px 14px', background: '#ECFDF5', borderColor: '#A7F3D0', color: '#065F46', fontSize: 13, fontWeight: 600 }}>{notice}</div> : null}
        {errorMessage ? <div role="alert" className="dk-card" style={{ padding: '10px 14px', background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>{errorMessage}</div> : null}

        {!canManage ? (
          <div className="dk-card" style={{ padding: 20, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C', display: 'flex', gap: 8, alignItems: 'center' }}>
            <ShieldAlert size={18} aria-hidden="true" /> Required permission: <code>commissions.manage</code>
          </div>
        ) : loading ? (
          <Skeleton height={180} />
        ) : (
          <form onSubmit={handleSave} style={{ display: 'grid', gap: 16 }}>
            <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Percent size={17} color="#0E5A43" aria-hidden="true" /> Global Defaults
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                <TextField id="comm-default" label="Default Commission (%)" value={defaultRate} onChange={(e) => setDefaultRate(e.target.value)} required />
                <TextField id="comm-payout" label="Minimum Seller Payout (USD)" value={minPayout} onChange={(e) => setMinPayout(e.target.value)} required />
              </div>
            </section>

            <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0 }}>Override Rules ({rules.length})</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, alignItems: 'end' }}>
                <TextField id="rule-label" label="Rule Label" value={ruleLabel} onChange={(e) => setRuleLabel(e.target.value)} placeholder="Wholesale discount" />
                <SelectField id="rule-scope" label="Scope" value={ruleScope} onChange={(e) => setRuleScope(e.target.value as 'CATEGORY' | 'CHANNEL')}>
                  <option value="CHANNEL">Channel</option>
                  <option value="CATEGORY">Category</option>
                </SelectField>
                <TextField id="rule-target" label="Target" value={ruleTarget} onChange={(e) => setRuleTarget(e.target.value)} placeholder="WHOLESALE" />
                <TextField id="rule-rate" label="Rate (%)" value={ruleRate} onChange={(e) => setRuleRate(e.target.value)} />
                <Button type="button" variant="secondary" size="sm" onClick={addRule}>
                  <Plus size={14} aria-hidden="true" /> Add Rule
                </Button>
              </div>
              {rules.length > 0 ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  {rules.map((r) => (
                    <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, background: '#F8FBF9', border: '1px solid #E3EDE8' }}>
                      <div style={{ fontSize: 13 }}>
                        <strong>{r.label}</strong> · <code>{r.scope}:{r.targetValue}</code> · <strong>{r.ratePercent}%</strong>
                      </div>
                      <Button type="button" variant="danger" size="sm" onClick={() => setRules((prev) => prev.filter((x) => x.id !== r.id))}>
                        <Trash2 size={13} aria-hidden="true" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="dk-caption">No custom overrides configured. Global default applies to all orders.</div>
              )}
              <div>
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  <Save size={14} aria-hidden="true" /> {saving ? 'Saving…' : 'Save Commission Settings'}
                </Button>
              </div>
            </section>
          </form>
        )}
      </main>
    </div>
  );
}
