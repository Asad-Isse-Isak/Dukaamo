'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Headset, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { useMarketplaceChrome } from './marketplace-chrome';

type Slide = {
  id: string;
  badgeEn: string;
  badgeSo: string;
  titleTopEn: string;
  titleAccentEn: string;
  titleTopSo: string;
  titleAccentSo: string;
  descEn: string;
  descSo: string;
  ctaLabelEn: string;
  ctaLabelSo: string;
  ctaHref: string;
  image: string;
  imageAlt: string;
};

const SLIDES: Slide[] = [
  {
    id: 'marketplace',
    badgeEn: 'New Arrival',
    badgeSo: 'Suuqaaga Cusub',
    titleTopEn: 'Your market,',
    titleAccentEn: 'within reach.',
    titleTopSo: 'Suuqaaga,',
    titleAccentSo: 'Doorashadaada.',
    descEn:
      'Discover electronics, groceries, clothing, and wholesale supplies from verified sellers across Somalia.',
    descSo:
      'Ka hel qalabka elektaroonigga, raashinka, dharka, iyo alaabta jumlada ee iibiyeyaal la xaqiijiyay.',
    ctaLabelEn: 'Discover the collection',
    ctaLabelSo: 'Sahami alaabta',
    ctaHref: '/products',
    image: '/images/hero-marketplace.jpg',
    imageAlt: 'Curated modern electronics and accessories on a studio pedestal',
  },
  {
    id: 'wholesale',
    badgeEn: 'Bulk Savings',
    badgeSo: 'Qiimo-dhimis Jumlo',
    titleTopEn: 'Wholesale prices,',
    titleAccentEn: 'direct from suppliers.',
    titleTopSo: 'Qiimaha jumlada,',
    titleAccentSo: 'toos uga hel.',
    descEn:
      'Source cartons, fabrics, and everyday essentials directly from trusted Somali distributors with tiered pricing.',
    descSo:
      'Toos uga dalbo kartoomada, dharka, iyo alaabta muhiimka ah qaybiyeyaal la aamini karo.',
    ctaLabelEn: 'Explore wholesale',
    ctaLabelSo: 'Eeg suuqa jumlada',
    ctaHref: '/wholesale',
    image: '/images/hero-wholesale.jpg',
    imageAlt: 'Wholesale shopping bags, home essentials, and lifestyle items',
  },
  {
    id: 'shops',
    badgeEn: 'Verified Network',
    badgeSo: 'Iibiyeyaal la Xaqiijiyay',
    titleTopEn: 'Trusted shops',
    titleAccentEn: 'and local kitchens.',
    titleTopSo: 'Dukaamo la aamini karo',
    titleAccentSo: 'iyo maqaayado.',
    descEn:
      'Browse KYC-verified retail shops, wholesale depots, and popular restaurants with fast WaafiPay checkout.',
    descSo:
      'Ka dukaameyso dukaamo la xaqiijiyay iyo maqaayadaha caanka ah oo leh lacag-bixin ammaan ah.',
    ctaLabelEn: 'Browse shops',
    ctaLabelSo: 'Eeg dukaamooyinka',
    ctaHref: '/shops',
    image: '/images/promo-deals.jpg',
    imageAlt: 'Modern electronics and curated marketplace goods on a bright desk',
  },
];

export function HomeHeroCarousel() {
  const { locale, t } = useMarketplaceChrome();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [paused]);

  const slide = SLIDES[activeIndex];
  const goPrev = () => setActiveIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % SLIDES.length);

  return (
    <div
      className="dk-hero-box"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Background Studio Photo */}
      <img
        key={slide.id}
        src={slide.image}
        alt={slide.imageAlt}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center right',
          display: 'block',
        }}
      />

      {/* Soft Left Scrim for Crisp Text Contrast on Every Screen Size */}
      <div aria-hidden="true" className="dk-hero-scrim" />

      {/* Slide Content */}
      <div className="dk-hero-content">
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            width: 'fit-content',
            padding: '6px 14px',
            borderRadius: 999,
            background: 'rgba(255, 255, 255, 0.9)',
            border: '1px solid #D8E6DF',
            color: '#0E5A43',
            fontSize: 12,
            fontWeight: 700,
            boxShadow: '0 4px 12px rgba(14, 90, 67, 0.06)',
          }}
        >
          <Sparkles size={13} aria-hidden="true" />
          {locale === 'so' ? slide.badgeSo : slide.badgeEn}
        </span>

        <h1
          style={{
            margin: 0,
            fontSize: 'clamp(34px, 4.6vw, 52px)',
            fontWeight: 800,
            lineHeight: 1.08,
            letterSpacing: '-0.03em',
            color: '#10201B',
          }}
        >
          {locale === 'so' ? slide.titleTopSo : slide.titleTopEn}
          <br />
          <span style={{ color: '#0E5A43' }}>
            {locale === 'so' ? slide.titleAccentSo : slide.titleAccentEn}
          </span>
        </h1>

        <p
          style={{
            margin: 0,
            maxWidth: 440,
            fontSize: 'clamp(14.5px, 1.3vw, 16px)',
            lineHeight: 1.55,
            color: '#3F534C',
          }}
        >
          {locale === 'so' ? slide.descSo : slide.descEn}
        </p>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 4 }}>
          <Link
            href={slide.ctaHref}
            className="dk-pill-btn dk-pill-btn-primary"
            style={{ padding: '14px 26px', fontSize: 14.5 }}
          >
            <span>{locale === 'so' ? slide.ctaLabelSo : slide.ctaLabelEn}</span>
            <ChevronRight size={17} aria-hidden="true" />
          </Link>
        </div>

        {/* Inline Mini Trust Row matching reference hero */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px 24px',
            marginTop: 12,
            paddingTop: 4,
          }}
        >
          {[
            { icon: <Truck size={18} strokeWidth={1.8} aria-hidden="true" />, title: t('fastDelivery'), sub: t('fastDeliverySub') },
            { icon: <ShieldCheck size={18} strokeWidth={1.8} aria-hidden="true" />, title: t('securePayments'), sub: t('securePaymentsSub') },
            { icon: <Headset size={18} strokeWidth={1.8} aria-hidden="true" />, title: t('support247'), sub: t('support247Sub') },
          ].map((item) => (
            <div key={item.title} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ color: '#0E5A43', display: 'grid', placeItems: 'center' }}>{item.icon}</span>
              <div style={{ lineHeight: 1.25 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#10201B' }}>{item.title}</div>
                <div style={{ fontSize: 11, color: '#5D6F68' }}>{item.sub}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Left / Right Circular Carousel Arrows */}
      <button
        type="button"
        onClick={goPrev}
        aria-label="Previous slide"
        className="dk-circle-arrow dk-hero-arrow dk-hero-arrow-prev"
      >
        <ChevronLeft size={19} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={goNext}
        aria-label="Next slide"
        className="dk-circle-arrow dk-hero-arrow dk-hero-arrow-next"
      >
        <ChevronRight size={19} aria-hidden="true" />
      </button>

      {/* Bottom Pagination Dots */}
      <div
        role="tablist"
        aria-label="Hero slides"
        style={{
          position: 'absolute',
          bottom: 18,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 3,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}
      >
        {SLIDES.map((s, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={`Slide ${idx + 1}: ${s.titleTopEn} ${s.titleAccentEn}`}
              onClick={() => setActiveIndex(idx)}
              style={{
                width: active ? 24 : 8,
                height: 8,
                borderRadius: 999,
                border: 0,
                padding: 0,
                cursor: 'pointer',
                background: active ? '#0E5A43' : 'rgba(14, 90, 67, 0.25)',
                transition: 'width 200ms ease, background-color 200ms ease',
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
