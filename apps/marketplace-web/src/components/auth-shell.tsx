'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Globe, ShieldCheck } from 'lucide-react';
import { Logo } from '@dukaamo/ui';
import { isLocale, translate, type Locale } from '@dukaamo/shared';

export function AuthShell({
  locale,
  onLocaleChange,
  title,
  subtitle,
  children,
}: {
  locale: Locale;
  onLocaleChange: (next: Locale) => void;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  return (
    <main
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(160deg, #EEF5F2 0%, #FFFFFF 48%, #F4F9F7 100%)',
        fontFamily: 'var(--font-inter), Inter, system-ui, sans-serif',
      }}
    >
      <header
        style={{
          background: 'rgba(255, 255, 255, 0.92)',
          backdropFilter: 'blur(10px)',
          borderBottom: '1px solid #E5EFEA',
        }}
      >
        <div
          className="dk-marketplace-container"
          style={{
            minHeight: 72,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <Link href="/" style={{ textDecoration: 'none' }}>
            <Logo size="sm" showTagline={false} />
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Link
              href="/"
              style={{
                fontSize: 13.5,
                fontWeight: 600,
                color: '#2C3E37',
                textDecoration: 'none',
              }}
            >
              {t('home')}
            </Link>
            <label className="dk-store-lang" title={t('language')}>
              <Globe size={13} aria-hidden="true" />
              <select
                aria-label={t('language')}
                value={locale}
                onChange={(e) => {
                  if (isLocale(e.target.value)) onLocaleChange(e.target.value);
                }}
              >
                <option value="en">EN</option>
                <option value="so">SO</option>
              </select>
            </label>
          </div>
        </div>
      </header>

      <section style={{ maxWidth: 480, margin: '0 auto', padding: '48px 20px 72px' }}>
        <div
          style={{
            padding: 'clamp(26px, 4vw, 38px)',
            borderRadius: 24,
            display: 'grid',
            gap: 22,
            background: '#FFFFFF',
            border: '1px solid #E2ECE7',
            boxShadow: '0 20px 48px rgba(13, 46, 37, 0.07)',
          }}
        >
          <div style={{ display: 'grid', gap: 8 }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                width: 'fit-content',
                padding: '5px 12px',
                borderRadius: 999,
                background: '#EEF6F2',
                border: '1px solid #D2E5DC',
                color: '#0E5A43',
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              <ShieldCheck size={13} aria-hidden="true" />
              {t('securePayments')} · {t('accountSecurity')}
            </span>
            <h1
              style={{
                margin: '4px 0 0',
                fontSize: 'clamp(26px, 3vw, 32px)',
                fontWeight: 800,
                letterSpacing: '-0.025em',
                color: '#10201B',
              }}
            >
              {title}
            </h1>
            <p style={{ margin: 0, fontSize: 14, color: '#536760', lineHeight: 1.5 }}>
              {subtitle}
            </p>
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
