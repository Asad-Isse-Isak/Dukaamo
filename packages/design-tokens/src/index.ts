/**
 * DUKAAMO Emerald Premium tokens.
 * Source of truth for web and mobile. Do not introduce a second brand palette.
 */

export const colors = {
  primaryEmerald: '#064E3B',
  accentGreen: '#10B981',
  softMint: '#F0FDF4',
  darkNavy: '#0F172A',
  neutralGray: '#CBD5E1',
  white: '#FFFFFF',
  background: '#F8FAFC',
  success: '#059669',
  warning: '#D97706',
  error: '#DC2626',
  information: '#0284C7',
  disabled: '#94A3B8',
  surface: '#FFFFFF',
  border: '#E2E8F0',
  mutedText: '#64748B',
  primaryText: '#0F172A',
  secondaryText: '#475569',
  inverseText: '#FFFFFF',
  mintBorder: '#A7F3D0',
  dangerSurface: '#FEF2F2',
  warningSurface: '#FFFBEB',
  infoSurface: '#F0F9FF',
} as const;

export const typography = {
  fontFamily: 'Inter, system-ui, sans-serif',
  display: { size: 40, weight: 700, lineHeight: 1.15 },
  h1: { size: 32, weight: 700, lineHeight: 1.25 },
  h2: { size: 24, weight: 600, lineHeight: 1.3 },
  h3: { size: 18, weight: 600, lineHeight: 1.35 },
  body: { size: 16, weight: 400, lineHeight: 1.5 },
  caption: { size: 12, weight: 500, lineHeight: 1.4 },
  label: { size: 14, weight: 500, lineHeight: 1.4 },
  financial: { size: 16, weight: 700, lineHeight: 1.3, variantNumeric: 'tabular-nums' },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  '2xl': 48,
  '3xl': 64,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const shadows = {
  card: '0 8px 24px rgba(15, 23, 42, 0.06)',
  popover: '0 12px 32px rgba(15, 23, 42, 0.12)',
} as const;

export const breakpoints = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
} as const;

export const zIndex = {
  base: 0,
  sticky: 20,
  drawer: 40,
  modal: 50,
  toast: 60,
} as const;

export const brand = {
  name: 'DUKAAMO',
  taglineEn: 'Your Market. Your Choice.',
  taglineSo: 'Suuqaaga, Doorashadaada',
} as const;

export const cssVariables: Record<string, string> = {
  '--dk-primary': colors.primaryEmerald,
  '--dk-accent': colors.accentGreen,
  '--dk-mint': colors.softMint,
  '--dk-navy': colors.darkNavy,
  '--dk-gray': colors.neutralGray,
  '--dk-white': colors.white,
  '--dk-bg': colors.background,
  '--dk-success': colors.success,
  '--dk-warning': colors.warning,
  '--dk-error': colors.error,
  '--dk-info': colors.information,
  '--dk-disabled': colors.disabled,
  '--dk-surface': colors.surface,
  '--dk-border': colors.border,
  '--dk-muted': colors.mutedText,
  '--dk-text-primary': colors.primaryText,
  '--dk-text-secondary': colors.secondaryText,
  '--dk-mint-border': colors.mintBorder,
  '--dk-danger-surface': colors.dangerSurface,
  '--dk-warning-surface': colors.warningSurface,
  '--dk-info-surface': colors.infoSurface,
  '--dk-radius-sm': `${radii.sm}px`,
  '--dk-radius-md': `${radii.md}px`,
  '--dk-radius-lg': `${radii.lg}px`,
  '--dk-radius-xl': `${radii.xl}px`,
  '--dk-shadow-card': shadows.card,
  '--dk-shadow-popover': shadows.popover,
  '--dk-font': typography.fontFamily,
};

export type ColorToken = keyof typeof colors;
