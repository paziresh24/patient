import type { LucideIcon } from 'lucide-react';

import { useEffect, useRef, useState } from 'react';
import { Pro24Mark, ProMetalFace } from './Sparkles';

/** Paziresh24's own shape: the rounded hexagon (24×24 box), the body of the Pro logo. */
export const HEX_PATH =
  'M9.23 2.10Q12.00 0.50 14.77 2.10L19.19 4.65Q21.96 6.25 21.96 9.45L21.96 14.55Q21.96 17.75 19.19 19.35L14.77 21.90Q12.00 23.50 9.23 21.90L4.81 19.35Q2.04 17.75 2.04 14.55L2.04 9.45Q2.04 6.25 4.81 4.65Z';

/**
 * The Pro logo: the Pro page's metal «پرو» coin, centred in a square box and as wide as the box allows. Never the bare
 * word — the coin is the mark.
 */
export const ProLogo = ({ size, className = '' }: { size?: number; className?: string }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(size ? size * 0.92 : 0);
  useEffect(() => {
    if (size || !ref.current) return;
    const el = ref.current;
    const measure = () => setWidth(el.clientWidth * 0.92);
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [size]);
  return (
    <span
      ref={ref}
      aria-hidden
      style={size ? { width: size, height: size } : undefined}
      className={`flex shrink-0 items-center justify-center ${className}`}
    >
      {width > 0 && <ProMetalFace width={width} />}
    </span>
  );
};

/** The logo as a settings-row icon (fills its tile like the other row icons). */
export const ProLogoIcon = (() => <ProLogo className="h-full w-full" />) as unknown as LucideIcon;

/**
 * The Pro mark for the gift card: frosted glass on the gold — a light pill with a fine bright edge and «پرو» in cream, readable on the deep gold, rather than an app icon stuck on it.
 */
export const ProCardBadge = () => (
  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-white/15 px-3 py-1 text-[#fff6e0] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_2px_8px_rgba(120,80,10,0.25)] backdrop-blur-md">
    <Pro24Mark height={15} tone="light" />
  </span>
);
