import { useEffect, useRef, type RefObject } from 'react';
import { PRO_METAL_FACE, ProMetalFace } from './Sparkles';

/**
 * Lays the real metal Pro coin over the place a lottie animation keeps for it (its layer named `pro-coin-anchor`, drawn
 * invisible), following that place every frame — position, size and fade — so the coin pops, bounces and settles with
 * the animation while looking exactly like the Pro page's badge. Hidden while the anchor is not on stage.
 */
export const ProCoinOverlay = ({ stage }: { stage: RefObject<HTMLElement> }) => {
  const coin = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const follow = () => {
      const host = stage.current;
      const el = coin.current;
      const anchor = host?.querySelector<SVGGraphicsElement>('#pro-coin-anchor');
      if (host && el) {
        const r = anchor?.getBoundingClientRect();
        if (!r || r.width < 1) {
          el.style.opacity = '0';
        } else {
          const h = host.getBoundingClientRect();
          const scale = r.width / PRO_METAL_FACE.w;
          const x = r.left - h.left;
          const y = r.top - h.top + (r.height - PRO_METAL_FACE.h * scale) / 2;
          el.style.opacity = anchor ? getComputedStyle(anchor).opacity : '1';
          el.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
        }
      }
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(raf);
  }, [stage]);
  return (
    <span ref={coin} aria-hidden className="pointer-events-none absolute left-0 top-0 origin-top-left" style={{ opacity: 0 }}>
      <ProMetalFace />
    </span>
  );
};
