'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, ShieldCheck, Wifi } from 'lucide-react';
import type { AdminWaafipaySettingsDto, WaafipayEnvMode, WaafipayTestResultDto } from '@dukaamo/types';
import { Button, SelectField, TextField } from '@dukaamo/ui';
import { adminApi, extractAdminError } from '../lib/admin-auth-client';

const SANDBOX_URL = 'https://sandbox.waafipay.com/asm';
const LIVE_URL = 'https://api.waafipay.net/asm';

export function WaafipaySettingsCard({ canManage }: { canManage: boolean }) {
  const [settings, setSettings] = useState<AdminWaafipaySettingsDto | null>(null);
  const [mode, setMode] = useState<WaafipayEnvMode>('sandbox');
  const [baseUrl, setBaseUrl] = useState(SANDBOX_URL);
  const [merchantUid, setMerchantUid] = useState('');
  const [apiUserId, setApiUserId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [sandboxSimulationEnabled, setSandboxSimulationEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<WaafipayTestResultDto | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getAdminWaafipaySettings();
      setSettings(data);
      setMode(data.mode);
      setBaseUrl(data.baseUrl);
      setMerchantUid(data.merchantUid);
      setApiUserId(data.apiUserId);
      setSandboxSimulationEnabled(data.sandboxSimulationEnabled);
      setApiKey('');
      setWebhookSecret('');
    } catch (err) {
      setError(extractAdminError(err, 'Unable to load WaafiPay settings'));
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  function handleModeChange(nextMode: WaafipayEnvMode) {
    setMode(nextMode);
    if (nextMode === 'live' && baseUrl === SANDBOX_URL) {
      setBaseUrl(LIVE_URL);
      setSandboxSimulationEnabled(false);
    } else if (nextMode === 'sandbox' && baseUrl === LIVE_URL) {
      setBaseUrl(SANDBOX_URL);
      setSandboxSimulationEnabled(true);
    }
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    setTestResult(null);
    try {
      const saved = await adminApi.updateAdminWaafipaySettings({
        mode,
        baseUrl: baseUrl.trim(),
        merchantUid: merchantUid.trim(),
        apiUserId: apiUserId.trim(),
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}),
        sandboxSimulationEnabled: mode === 'sandbox' ? sandboxSimulationEnabled : false,
      });
      setSettings(saved);
      setApiKey('');
      setWebhookSecret('');
      setNotice(
        `WaafiPay settings saved (${saved.mode.toUpperCase()} mode · ${saved.configured ? 'Credentials saved' : 'Simulation ready'}).`,
      );
    } catch (err) {
      setError(extractAdminError(err, 'Failed to save WaafiPay settings'));
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setError(null);
    setTestResult(null);
    try {
      setTestResult(await adminApi.testAdminWaafipaySettings());
    } catch (err) {
      setError(extractAdminError(err, 'Connection test failed'));
    } finally {
      setTesting(false);
    }
  }

  if (!canManage) return null;

  return (
    <section
      className="dk-card"
      style={{
        padding: 'clamp(16px, 2.5vw, 24px)',
        display: 'grid',
        gap: 16,
        borderColor: '#CBE0D6',
        background: '#FFFFFF',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'grid', gap: 4 }}>
          <h2
            className="dk-h3"
            style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8, color: '#10201B' }}
          >
            <KeyRound size={18} color="#0E5A43" aria-hidden="true" />
            WaafiPay Gateway Settings
          </h2>
          <p className="dk-caption" style={{ margin: 0 }}>
            Enter WaafiPay sandbox or live merchant credentials here. API keys and webhook secrets
            are encrypted at rest (AES-256-GCM) and never returned in plain text.
          </p>
        </div>

        {settings ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span
              className="dk-badge"
              style={{
                background: settings.mode === 'sandbox' ? '#FEF3C7' : '#ECFDF5',
                color: settings.mode === 'sandbox' ? '#92400E' : '#065F46',
                border:
                  settings.mode === 'sandbox' ? '1px solid #FDE68A' : '1px solid #A7F3D0',
                fontWeight: 700,
              }}
            >
              {settings.mode === 'sandbox' ? 'SANDBOX MODE' : 'LIVE MODE'}
            </span>
            <span
              className="dk-badge"
              style={{
                background: settings.configured ? '#ECFDF5' : '#F1F5F9',
                color: settings.configured ? '#065F46' : '#475569',
                fontWeight: 700,
              }}
            >
              {settings.configured ? 'Credentials Saved' : 'No Credentials Yet'}
            </span>
          </div>
        ) : null}
      </div>

      {notice ? (
        <div
          role="status"
          style={{
            padding: '10px 14px',
            borderRadius: 10,
            background: '#ECFDF5',
            border: '1px solid #A7F3D0',
            color: '#065F46',
            fontSize: 13,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <CheckCircle2 size={15} aria-hidden="true" />
          {notice}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
            borderRadius: 10,
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#B91C1C',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      ) : null}

      {testResult ? (
        <div
          role="status"
          style={{
            padding: '10px 14px',
            borderRadius: 10,
            background: testResult.ok ? '#ECFDF5' : '#FFFBEB',
            border: testResult.ok ? '1px solid #A7F3D0' : '1px solid #FDE68A',
            color: testResult.ok ? '#065F46' : '#92400E',
            fontSize: 13,
          }}
        >
          <strong>{testResult.reachable ? 'Endpoint reachable:' : 'Unreachable:'}</strong>{' '}
          {testResult.message}
        </div>
      ) : null}

      {loading ? (
        <div className="dk-caption" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Loader2 size={15} aria-hidden="true" /> Loading WaafiPay configuration...
        </div>
      ) : (
        <form onSubmit={handleSave} style={{ display: 'grid', gap: 14 }}>
          <div
            style={{
              display: 'grid',
              gap: 12,
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            }}
          >
            <SelectField
              id="waafi-mode"
              label="Environment Mode"
              value={mode}
              onChange={(e) => handleModeChange(e.target.value as WaafipayEnvMode)}
            >
              <option value="sandbox">Sandbox (Testing)</option>
              <option value="live">Live (Production)</option>
            </SelectField>

            <TextField
              id="waafi-base-url"
              label="API Endpoint URL"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={mode === 'live' ? LIVE_URL : SANDBOX_URL}
            />

            <TextField
              id="waafi-merchant-uid"
              label="Merchant UID"
              value={merchantUid}
              onChange={(e) => setMerchantUid(e.target.value)}
              placeholder="M091XXXX"
            />

            <TextField
              id="waafi-api-user-id"
              label="API User ID"
              value={apiUserId}
              onChange={(e) => setApiUserId(e.target.value)}
              placeholder="1000XXX"
            />

            <TextField
              id="waafi-api-key"
              type="password"
              label={`API Key${settings?.hasApiKey ? ` (saved: ${settings.apiKeyMasked})` : ''}`}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={settings?.hasApiKey ? 'Leave blank to keep saved key' : 'API-XXXXXXXX'}
            />

            <TextField
              id="waafi-webhook-secret"
              type="password"
              label={`Webhook Secret${settings?.hasWebhookSecret ? ` (saved: ${settings.webhookSecretMasked})` : ''}`}
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              placeholder={
                settings?.hasWebhookSecret
                  ? 'Leave blank to keep saved secret'
                  : 'Optional HMAC secret'
              }
            />
          </div>

          {mode === 'sandbox' ? (
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                padding: '12px 14px',
                borderRadius: 12,
                background: '#FFFBEB',
                border: '1px solid #FDE68A',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={sandboxSimulationEnabled}
                onChange={(e) => setSandboxSimulationEnabled(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span style={{ display: 'grid', gap: 2 }}>
                <strong style={{ fontSize: 13, color: '#92400E' }}>
                  Enable Sandbox Test Confirmation (Web &amp; Mobile)
                </strong>
                <span style={{ fontSize: 12, color: '#78350F' }}>
                  Allows buyers to simulate Approve / Decline / Cancel in Sandbox mode so you can
                  test the complete Order → Payment → Escrow → Ledger flow even before entering real
                  WaafiPay merchant credentials. Automatically disabled in Live mode.
                </span>
              </span>
            </label>
          ) : null}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              paddingTop: 6,
            }}
          >
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Button type="submit" variant="primary" size="sm" disabled={saving}>
                <ShieldCheck size={14} aria-hidden="true" />
                {saving ? 'Saving...' : 'Save WaafiPay Settings'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={testing}
                onClick={() => void handleTest()}
              >
                <Wifi size={14} aria-hidden="true" />
                {testing ? 'Testing...' : 'Test Connection'}
              </Button>
            </div>
            <span className="dk-caption" style={{ margin: 0 }}>
              Webhook callback: <code>{settings?.webhookPath ?? '/api/v1/payments/webhooks/waafipay'}</code>
              {settings?.updatedAt ? ` · Updated ${settings.updatedAt.slice(0, 10)}` : ''}
            </span>
          </div>
        </form>
      )}
    </section>
  );
}
