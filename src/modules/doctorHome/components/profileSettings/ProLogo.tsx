import type { LucideIcon } from 'lucide-react';

import { Pro24Mark } from './Sparkles';

/** Paziresh24's own shape: the rounded hexagon (24×24 box), the body of the Pro logo. */
export const HEX_PATH =
  'M9.23 2.10Q12.00 0.50 14.77 2.10L19.19 4.65Q21.96 6.25 21.96 9.45L21.96 14.55Q21.96 17.75 19.19 19.35L14.77 21.90Q12.00 23.50 9.23 21.90L4.81 19.35Q2.04 17.75 2.04 14.55L2.04 9.45Q2.04 6.25 4.81 4.65Z';

/** The Pro logo: Paziresh24's «24» in honey gold with its sparkles, centred in a square box. */
export const ProLogo = ({ size, className = '' }: { size?: number; className?: string }) => (
  <span
    aria-hidden
    style={size ? { width: size, height: size } : undefined}
    className={`flex shrink-0 items-center justify-center ${className}`}
  >
    <span className="block w-[86%]">
      <Pro24Mark fill />
    </span>
  </span>
);

/** The logo as a settings-row icon (fills its tile like the other row icons). */
export const ProLogoIcon = (() => <ProLogo className="h-full w-full" />) as unknown as LucideIcon;

/**
 * The Pro mark for the gift card: frosted glass on the gold — a light pill with a fine bright edge and the sparkle and
 * «پرو» in cream, readable on the deep gold, rather than an app icon stuck on it.
 */
export const ProCardBadge = () => (
  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-white/15 px-3 py-1 text-[#fff6e0] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_2px_8px_rgba(120,80,10,0.25)] backdrop-blur-md">
    <Pro24Mark height={11} tone="light" />
    <span className="text-[13px] font-black leading-5 tracking-wide [text-shadow:0_1px_1px_rgba(40,25,0,0.35)]">پرو</span>
  </span>
);
