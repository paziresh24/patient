import { useId } from 'react';
import type { LucideIcon } from 'lucide-react';

import { SPARK_PATH } from './Sparkles';

/** Paziresh24's own shape: the rounded hexagon (24×24 box), the body of the Pro logo. */
export const HEX_PATH =
  'M9.23 2.10Q12.00 0.50 14.77 2.10L19.19 4.65Q21.96 6.25 21.96 9.45L21.96 14.55Q21.96 17.75 19.19 19.35L14.77 21.90Q12.00 23.50 9.23 21.90L4.81 19.35Q2.04 17.75 2.04 14.55L2.04 9.45Q2.04 6.25 4.81 4.65Z';

/**
 * The Pro logo: Paziresh24's rounded hexagon in polished gold, with a soft light along its upper edge and a fine
 * bright rim, so Pro reads as the brand's own premium tier rather than a generic sparkle. Drawn, so it stays sharp.
 */
export const ProLogo = ({ size, className = '' }: { size?: number; className?: string }) => {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}-gold`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#f6d98a" />
          <stop offset="45%" stopColor="#dca945" />
          <stop offset="100%" stopColor="#a8731b" />
        </linearGradient>
        <linearGradient id={`${id}-light`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity=".55" />
          <stop offset="55%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <path d={HEX_PATH} />
        </clipPath>
      </defs>
      <path d={HEX_PATH} fill={`url(#${id}-gold)`} />
      <g clipPath={`url(#${id}-clip)`}>
        <ellipse cx="12" cy="4" rx="11" ry="7" fill={`url(#${id}-light)`} />
      </g>
      <path d={HEX_PATH} fill="none" stroke="#fff3cf" strokeOpacity=".7" strokeWidth=".6" />
      {/* a pure white sparkle at its heart */}
      <path
        d="M12 0c.9 6.3 5.7 11.1 12 12-6.3.9-11.1 5.7-12 12-.9-6.3-5.7-11.1-12-12C6.3 11.1 11.1 6.3 12 0Z"
        fill="#fff"
        transform="translate(12 12) scale(.46) translate(-12 -12)"
        style={{ filter: 'drop-shadow(0 0 .6px rgba(120,80,10,.35))' }}
      />
    </svg>
  );
};

/** The logo as a settings-row icon (fills its tile like the other row icons). */
export const ProLogoIcon = (() => <ProLogo className="h-full w-full" />) as unknown as LucideIcon;

/**
 * The Pro mark for the gift card: frosted glass on the gold — a light pill with a fine bright edge and the sparkle and
 * «پرو» in cream, readable on the deep gold, rather than an app icon stuck on it.
 */
export const ProCardBadge = () => (
  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-white/15 px-3 py-1 text-[#fff6e0] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_2px_8px_rgba(120,80,10,0.25)] backdrop-blur-md">
    <svg viewBox="0 0 24 24" width={12} height={12} className="fill-white" aria-hidden>
      <path d={SPARK_PATH} />
    </svg>
    <span className="text-[13px] font-black leading-5 tracking-wide [text-shadow:0_1px_1px_rgba(40,25,0,0.35)]">پرو</span>
  </span>
);
