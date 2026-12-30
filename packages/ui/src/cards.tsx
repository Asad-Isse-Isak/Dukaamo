'use client';

import type { ReactNode } from 'react';
import { MapPin, ShoppingCart, Store, UtensilsCrossed } from 'lucide-react';
import type { Locale } from '@dukaamo/shared';
import { ChannelBadge, DiscountBadge, PriceDisplay, Rating, SponsoredBadge, VerifiedBadge } from './badges';
import { Button } from './button';

export function CategoryCard({
  label,
  icon,
  active = false,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'grid',
        justifyItems: 'center',
        gap: 8,
        minWidth: 100,
        padding: 12,
        borderRadius: 16,
        border: active ? '1px solid #10B981' : '1px solid #E2E8F0',
        background: active ? '#F0FDF4' : '#FFFFFF',
        cursor: onClick ? 'pointer' : 'default',
        boxShadow: '0 4px 14px rgba(15, 23, 42, 0.04)',
      }}
    >
      <span
        style={{
          width: 64,
          height: 64,
          borderRadius: 16,
          background: '#F0FDF4',
          display: 'grid',
          placeItems: 'center',
          color: '#064E3B',
        }}
      >
        {icon}
      </span>
      <span style={{ fontSize: 13, fontWeight: 600, color: '#0F172A' }}>{label}</span>
    </button>
  );
}

export function ProductCard({
  title,
  channel,
  price,
  compareAt,
  discountPercent,
  rating,
  reviewCount,
  imageLabel,
  imageUrl,
  sponsored = false,
  locale = 'en',
  onAddToCart,
}: {
  title: string;
  channel: 'retail' | 'wholesale';
  price: number;
  compareAt?: number;
  discountPercent?: number;
  rating: number;
  reviewCount?: number;
  imageLabel: string;
  imageUrl?: string | null;
  sponsored?: boolean;
  locale?: Locale;
  onAddToCart?: () => void;
}) {
  return (
    <article className="dk-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, height: '100%' }}>
      <div
        style={{
          height: 148,
          borderRadius: 12,
          background: '#F8FAFC',
          border: '1px solid #E2E8F0',
          display: imageUrl ? 'block' : 'grid',
          placeItems: 'center',
          color: '#064E3B',
          fontWeight: 600,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={title}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        ) : (
          imageLabel
        )}
        {typeof discountPercent === 'number' ? (
          <span style={{ position: 'absolute', top: 8, right: 8 }}>
            <DiscountBadge percent={discountPercent} />
          </span>
        ) : null}
        {sponsored ? (
          <span style={{ position: 'absolute', top: 8, left: 8 }}>
            <SponsoredBadge locale={locale} />
          </span>
        ) : null}
      </div>
      <h3
        style={{
          margin: 0,
          fontSize: 15,
          fontWeight: 600,
          color: '#0F172A',
          lineHeight: '20px',
          minHeight: 40,
          overflow: 'hidden',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
        }}
      >
        {title}
      </h3>
      <PriceDisplay amount={price} compareAt={compareAt} />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <ChannelBadge channel={channel} locale={locale} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
        <Rating value={rating} count={reviewCount} />
        <Button
          variant="primary"
          size="sm"
          style={{ width: 38, padding: 0 }}
          aria-label={`Add ${title}`}
          onClick={onAddToCart}
        >
          <ShoppingCart size={16} aria-hidden="true" />
        </Button>
      </div>
    </article>
  );
}

export function ShopCard({
  name,
  category,
  city,
  rating,
  verifiedLabel,
  logoUrl,
  sponsored = false,
  locale = 'en',
}: {
  name: string;
  category: string;
  city?: string;
  rating?: number;
  verifiedLabel?: string;
  logoUrl?: string | null;
  sponsored?: boolean;
  locale?: Locale;
}) {
  return (
    <article className="dk-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 176 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: '#064E3B',
            color: '#FFFFFF',
            display: 'grid',
            placeItems: 'center',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          {logoUrl ? (
            <img src={logoUrl} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <Store size={22} aria-hidden="true" />
          )}
        </div>
        {sponsored ? <SponsoredBadge locale={locale} /> : null}
      </div>
      <div>
        <h3
          style={{
            margin: 0,
            fontSize: 16,
            color: '#0F172A',
            lineHeight: '21px',
            minHeight: 42,
            overflow: 'hidden',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
          }}
        >
          {name}
        </h3>
        <p style={{ margin: '4px 0 0', color: '#64748B', fontSize: 13 }}>{category}</p>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
        {verifiedLabel ? <VerifiedBadge label={verifiedLabel} /> : null}
        {typeof rating === 'number' ? <Rating value={rating} /> : null}
      </div>
      {city ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#64748B', fontSize: 12 }}>
          <MapPin size={13} aria-hidden="true" />
          {city}
        </span>
      ) : null}
    </article>
  );
}

export function RestaurantCard({
  name,
  area,
  rating,
  verifiedLabel,
  imageUrl,
  sponsored = false,
  locale = 'en',
}: {
  name: string;
  area: string;
  rating?: number;
  verifiedLabel?: string;
  imageUrl?: string | null;
  sponsored?: boolean;
  locale?: Locale;
}) {
  return (
    <article className="dk-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 210 }}>
      <div
        style={{
          height: 120,
          borderRadius: 12,
          background: '#064E3B',
          color: '#FFFFFF',
          display: imageUrl ? 'block' : 'grid',
          placeItems: 'center',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {imageUrl ? (
          <img src={imageUrl} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        ) : (
          <UtensilsCrossed size={24} aria-hidden="true" />
        )}
        {sponsored ? (
          <span style={{ position: 'absolute', top: 8, left: 8 }}>
            <SponsoredBadge locale={locale} />
          </span>
        ) : null}
      </div>
      <div>
        <h3
          style={{
            margin: 0,
            fontSize: 16,
            color: '#0F172A',
            lineHeight: '21px',
            minHeight: 42,
            overflow: 'hidden',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
          }}
        >
          {name}
        </h3>
        <p style={{ margin: '4px 0 0', color: '#64748B', fontSize: 13 }}>{area}</p>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
        {verifiedLabel ? <VerifiedBadge label={verifiedLabel} /> : null}
        {typeof rating === 'number' ? <Rating value={rating} /> : null}
      </div>
    </article>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  trend,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  trend?: string;
  icon?: ReactNode;
}) {
  return (
    <article className="dk-card" style={{ padding: 18, display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <p style={{ margin: 0, color: '#64748B', fontSize: 13, fontWeight: 500 }}>{label}</p>
        {icon ? (
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: '#F0FDF4',
              color: '#064E3B',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p className="dk-price" style={{ margin: 0, fontSize: 26 }}>
        {value}
      </p>
      {trend ? <p style={{ margin: 0, color: '#059669', fontSize: 12, fontWeight: 600 }}>{trend}</p> : null}
      {hint ? <p style={{ margin: 0, color: '#94A3B8', fontSize: 12 }}>{hint}</p> : null}
    </article>
  );
}
