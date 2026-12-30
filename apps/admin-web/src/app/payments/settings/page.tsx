'use client';

import Link from 'next/link';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Sidebar } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { buildAdminNav } from '../../../components/admin-nav';
import { WaafipaySettingsCard } from '../../../components/waafipay-settings-card';
import { useAdminAuth } from '../../../lib/use-admin-auth';

export default function AdminWaafipaySettingsPage() {
  const { loading, access, authError } = useAdminAuth();

  if (loading || !access) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#F5F9F7', color: '#0E5A43', fontSize: 14, fontWeight: 600 }}>
        {authError ?? 'Verifying admin session…'}
      </main>
    );
  }

  const canManage = hasPermission(access, 'payments.manage');

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'superAdmin')} items={buildAdminNav('/payments/settings', access)} />
      <main className="dk-admin-main">
        <header className="dk-admin-header">
          <div>
            <span className="dk-admin-eyebrow">PAYMENT GATEWAY CONFIGURATION</span>
            <h1 className="dk-h1" style={{ margin: '4px 0 0' }}>WaafiPay Settings</h1>
            <p className="dk-caption" style={{ margin: '2px 0 0' }}>
              Configure Sandbox or Live credentials for EVC Plus, ZAAD, Sahal &amp; WaafiPay.
            </p>
          </div>
          <Link href="/payments" className="dk-btn dk-btn-secondary dk-btn-sm">
            <ArrowLeft size={14} aria-hidden="true" />
            Back to Payments
          </Link>
        </header>

        {canManage ? (
          <WaafipaySettingsCard canManage />
        ) : (
          <div className="dk-card" style={{ padding: 20, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C', display: 'flex', gap: 8, alignItems: 'center' }}>
            <ShieldAlert size={18} aria-hidden="true" /> Required permission: <code>payments.manage</code>
          </div>
        )}
      </main>
    </div>
  );
}
