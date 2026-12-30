import { brand, colors } from '@dukaamo/design-tokens';

export type LogoVariant = 'emerald' | 'accent' | 'mint' | 'navy' | 'inverted';
export type LogoSize = 'sm' | 'md' | 'lg';

type LogoProps = {
  inverted?: boolean;
  variant?: LogoVariant;
  size?: LogoSize;
  wordmark?: boolean;
  showTagline?: boolean;
};

const sizeMap: Record<LogoSize, { icon: number; title: number; tagline: number }> = {
  sm: { icon: 30, title: 15, tagline: 10 },
  md: { icon: 38, title: 18, tagline: 11 },
  lg: { icon: 48, title: 24, tagline: 12 },
};

function resolveColors(variant: LogoVariant) {
  switch (variant) {
    case 'accent':
      return {
        bag: colors.accentGreen,
        handle: colors.primaryEmerald,
        stripes: colors.accentGreen,
        innerD: colors.white,
        wordmark: colors.primaryEmerald,
        tagline: colors.mutedText,
      };
    case 'mint':
      return {
        bag: colors.softMint,
        handle: colors.primaryEmerald,
        stripes: colors.accentGreen,
        innerD: colors.primaryEmerald,
        wordmark: colors.primaryEmerald,
        tagline: colors.mutedText,
      };
    case 'navy':
      return {
        bag: colors.darkNavy,
        handle: colors.darkNavy,
        stripes: colors.accentGreen,
        innerD: colors.white,
        wordmark: colors.darkNavy,
        tagline: colors.mutedText,
      };
    case 'inverted':
      return {
        bag: colors.white,
        handle: colors.white,
        stripes: colors.accentGreen,
        innerD: colors.primaryEmerald,
        wordmark: colors.white,
        tagline: colors.mintBorder,
      };
    case 'emerald':
    default:
      return {
        bag: colors.primaryEmerald,
        handle: colors.primaryEmerald,
        stripes: colors.accentGreen,
        innerD: colors.white,
        wordmark: colors.primaryEmerald,
        tagline: colors.mutedText,
      };
  }
}

/**
 * Approved DUKAAMO shopping-bag + speed-lines + stylized "D" emblem and wordmark.
 */
export function Logo({
  inverted = false,
  variant,
  size = 'md',
  wordmark = true,
  showTagline = true,
}: LogoProps) {
  const resolvedVariant: LogoVariant = variant ?? (inverted ? 'inverted' : 'emerald');
  const palette = resolveColors(resolvedVariant);
  const dims = sizeMap[size];

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <svg
        width={dims.icon}
        height={dims.icon}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
      >
        {/* Top shopping bag handle */}
        <path
          d="M15.5 11.5V9.5C15.5 6.8 17.7 4.75 20.5 4.75H22.5C25.3 4.75 27.5 6.8 27.5 9.5V11.5"
          stroke={palette.handle}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        {/* Speed motion bars on the left matching reference icon motif */}
        <rect x="3" y="15.5" width="7.5" height="2.6" rx="1.3" fill={palette.stripes} />
        <rect x="5" y="20.5" width="5.5" height="2.6" rx="1.3" fill={palette.stripes} />
        <rect x="3.5" y="25.5" width="7" height="2.6" rx="1.3" fill={palette.stripes} />
        {/* Shopping bag body */}
        <path
          d="M12.5 11.5H31.5C32.9 11.5 34.05 12.55 34.2 13.95L35.4 30.95C35.55 33.15 33.8 35 31.6 35H12.4C10.2 35 8.45 33.15 8.6 30.95L9.8 13.95C9.95 12.55 11.1 11.5 12.5 11.5Z"
          fill={palette.bag}
        />
        {/* Bold stylized "D" inside bag */}
        <path
          d="M16 17.5H21.2C25.1 17.5 27.8 19.9 27.8 23.3C27.8 26.7 25.1 29.1 21.2 29.1H16V17.5ZM19.1 20.2V26.4H21.1C23.1 26.4 24.5 25.15 24.5 23.3C24.5 21.45 23.1 20.2 21.1 20.2H19.1Z"
          fill={palette.innerD}
        />
      </svg>
      {wordmark ? (
        <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
          <span
            style={{
              color: palette.wordmark,
              fontWeight: 800,
              letterSpacing: '-0.03em',
              fontSize: dims.title,
            }}
          >
            {brand.name}
          </span>
          {showTagline ? (
            <span style={{ color: palette.tagline, fontSize: dims.tagline, fontWeight: 500 }}>
              {brand.taglineEn}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
