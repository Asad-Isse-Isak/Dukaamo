import { BadgeCheck, Star } from 'lucide-react';
import { translate, type Locale } from '@dukaamo/shared';

export function DiscountBadge({ percent }: { percent: number }) {
  return <span className="dk-badge dk-badge-discount">-{percent}%</span>;
}

export function ChannelBadge({
  channel,
  locale = 'en',
}: {
  channel: 'retail' | 'wholesale';
  locale?: Locale;
}) {
  const label = channel === 'retail' ? translate(locale, 'retail') : translate(locale, 'wholesale');
  return (
    <span className={channel === 'retail' ? 'dk-badge dk-badge-retail' : 'dk-badge dk-badge-wholesale'}>
      {label}
    </span>
  );
}

export function SponsoredBadge({ locale = 'en' }: { locale?: Locale }) {
  return (
    <span className="dk-badge dk-badge-sponsored">
      {locale === 'so' ? translate('so', 'sponsoredSo') : translate('en', 'sponsored')}
    </span>
  );
}

export function VerifiedBadge({ label }: { label: string }) {
  return (
    <span className="dk-badge dk-badge-verified">
      <BadgeCheck size={14} aria-hidden="true" />
      {label}
    </span>
  );
}

export function Rating({ value, count }: { value: number; count?: number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 600 }}>
      <Star size={14} fill="#F59E0B" color="#F59E0B" aria-hidden="true" />
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{value.toFixed(1)}</span>
      {typeof count === 'number' ? (
        <span style={{ color: '#64748B', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
          ({count.toLocaleString('en-US')})
        </span>
      ) : null}
    </span>
  );
}

export function PriceDisplay({
  amount,
  compareAt,
  currency = 'USD',
}: {
  amount: number;
  compareAt?: number;
  currency?: string;
}) {
  const format = (value: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 8 }}>
      <span className="dk-price">{format(amount)}</span>
      {typeof compareAt === 'number' ? <span className="dk-price-was">{format(compareAt)}</span> : null}
    </span>
  );
}
