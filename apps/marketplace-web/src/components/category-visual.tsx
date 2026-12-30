'use client';

import { useState } from 'react';
import {
  Coffee,
  Hammer,
  Home,
  LayoutGrid,
  Package,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Sun,
  Utensils,
  Wrench,
} from 'lucide-react';
import type { CategoryDto } from '@dukaamo/types';

export function CategoryIcon({ slug, size = 34 }: { slug?: string | null; size?: number }) {
  const value = (slug ?? '').toLowerCase();
  if (value.includes('electronic') || value.includes('phone') || value.includes('mobile')) {
    return <Smartphone size={size} strokeWidth={1.65} aria-hidden="true" />;
  }
  if (value.includes('solar') || value.includes('power')) {
    return <Sun size={size} strokeWidth={1.65} aria-hidden="true" />;
  }
  if (value.includes('cloth') || value.includes('textile') || value.includes('fabric') || value.includes('shirt')) {
    return <Shirt size={size} strokeWidth={1.65} aria-hidden="true" />;
  }
  if (value.includes('grocer') || value.includes('rice') || value.includes('flour') || value.includes('sugar') || value.includes('oil')) {
    return <ShoppingBasket size={size} strokeWidth={1.65} aria-hidden="true" />;
  }
  if (value.includes('beverage') || value.includes('tea') || value.includes('coffee') || value.includes('drink') || value.includes('juice')) {
    return <Coffee size={size} strokeWidth={1.65} aria-hidden="true" />;
  }
  if (value.includes('household') || value.includes('kitchen') || value.includes('clean') || value.includes('detergent')) {
    return <Home size={size} strokeWidth={1.65} aria-hidden="true" />;
  }
  if (value.includes('personal') || value.includes('care') || value.includes('soap') || value.includes('skin')) {
    return <Sparkles size={size} strokeWidth={1.65} aria-hidden="true" />;
  }
  if (value.includes('build') || value.includes('cement') || value.includes('construct')) {
    return <Hammer size={size} strokeWidth={1.65} aria-hidden="true" />;
  }
  if (value.includes('tool') || value.includes('hardware')) {
    return <Wrench size={size} strokeWidth={1.65} aria-hidden="true" />;
  }
  if (value.includes('food') || value.includes('restaurant') || value.includes('meal')) {
    return <Utensils size={size} strokeWidth={1.65} aria-hidden="true" />;
  }
  return <LayoutGrid size={size} strokeWidth={1.65} aria-hidden="true" />;
}

export function CategoryVisual({ category }: { category: CategoryDto }) {
  const [imgFailed, setImgFailed] = useState(false);
  const maybeUrl =
    category.iconAssetKey && /^https?:\/\//i.test(category.iconAssetKey)
      ? category.iconAssetKey
      : null;

  if (maybeUrl && !imgFailed) {
    return (
      <img
        src={maybeUrl}
        alt={category.nameEn}
        onError={() => setImgFailed(true)}
        style={{ width: '68%', height: '68%', objectFit: 'contain' }}
      />
    );
  }

  return (
    <span
      style={{
        width: 68,
        height: 68,
        borderRadius: 20,
        background: '#FFFFFF',
        border: '1px solid #E2ECE7',
        boxShadow: '0 8px 20px rgba(14, 90, 67, 0.08)',
        display: 'grid',
        placeItems: 'center',
        color: '#0E5A43',
      }}
    >
      <CategoryIcon slug={category.slug} size={32} />
    </span>
  );
}

export function ProductFallbackVisual({ categorySlug }: { categorySlug?: string | null }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: 'linear-gradient(145deg, #F4F9F7 0%, #E7F2ED 100%)',
        display: 'grid',
        placeItems: 'center',
        color: '#0E5A43',
      }}
    >
      <span
        style={{
          width: 64,
          height: 64,
          borderRadius: 18,
          background: '#FFFFFF',
          border: '1px solid #DCE8E2',
          display: 'grid',
          placeItems: 'center',
          boxShadow: '0 8px 20px rgba(14, 90, 67, 0.07)',
        }}
      >
        {categorySlug ? (
          <CategoryIcon slug={categorySlug} size={28} />
        ) : (
          <Package size={28} strokeWidth={1.6} aria-hidden="true" />
        )}
      </span>
    </div>
  );
}
