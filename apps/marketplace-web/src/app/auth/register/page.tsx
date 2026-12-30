'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { ShoppingBag, Store } from 'lucide-react';
import { Button, TextField } from '@dukaamo/ui';
import { translate, type Locale } from '@dukaamo/shared';
import { AuthShell } from '../../../components/auth-shell';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';

export default function RegisterPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('en');
  const [accountType, setAccountType] = useState<'CUSTOMER' | 'SELLER'>('CUSTOMER');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await marketplaceApi.register({
        fullName,
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        password,
        accountType,
        locale,
        clientApp: 'marketplace-web',
      });
      const channel = phone.trim() ? 'PHONE' : 'EMAIL';
      const target = response.user.phone ?? response.user.email ?? '';
      const params = new URLSearchParams({
        channel,
        target,
        ...(response.devOtpPreview ? { preview: response.devOtpPreview } : {}),
      });
      router.push(`/auth/verify?${params.toString()}`);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Registration failed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      locale={locale}
      onLocaleChange={setLocale}
      title={t('signUp')}
      subtitle="Join DUKAAMO to shop wholesale & retail or open your Seller Center."
    >
      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {(['CUSTOMER', 'SELLER'] as const).map((option) => {
            const selected = accountType === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => setAccountType(option)}
                style={{
                  padding: '12px 14px',
                  borderRadius: 12,
                  border: selected ? '2px solid #064E3B' : '1px solid #E2E8F0',
                  background: selected ? '#F0FDF4' : '#FFFFFF',
                  color: '#064E3B',
                  fontWeight: 700,
                  fontSize: 13,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  cursor: 'pointer',
                }}
              >
                {option === 'CUSTOMER' ? <ShoppingBag size={16} /> : <Store size={16} />}
                <span>{option === 'CUSTOMER' ? t('customerRoleOption') : t('sellerRoleOption')}</span>
              </button>
            );
          })}
        </div>

        <TextField
          id="reg-full-name"
          label={t('fullName')}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Hodan Warsame"
          required
        />
        <TextField
          id="reg-email"
          label={t('emailAddress')}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="hodan@dukaamo.so"
        />
        <TextField
          id="reg-phone"
          label={t('phoneNumber')}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+252615001122"
          helperText="Provide email, phone, or both."
        />
        <TextField
          id="reg-password"
          label={t('password')}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Minimum 8 chars (A-Z, a-z, 0-9)"
          required
        />

        {errorMessage ? (
          <div
            role="alert"
            style={{
              padding: '10px 14px',
              borderRadius: 10,
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              color: '#B91C1C',
              fontSize: 13,
              fontWeight: 500,
            }}
          >
            {errorMessage}
          </div>
        ) : null}

        <Button type="submit" variant="accent" size="lg" loading={submitting}>
          {t('signUp')}
        </Button>

        <div style={{ fontSize: 13, textAlign: 'center', color: '#475569' }}>
          Already have an account?{' '}
          <Link href="/auth/login" style={{ color: '#064E3B', fontWeight: 700 }}>
            {t('signIn')}
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
