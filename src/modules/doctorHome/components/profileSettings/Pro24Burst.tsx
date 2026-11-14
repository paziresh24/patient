import { useEffect, useRef, useState } from 'react';
import { ProLogo } from './ProLogo';
import { ProCoinOverlay } from './ProCoinOverlay';

/**
 * The «you are Pro now» moment: the Pro page's metal «پرو» coin pops out of a gold ring with a ring of sparks and settles (the motion of
 * Telegram's Premium star, from its open-source app, GPL, with the star replaced by our coin, laid over it by ProCoinOverlay). Plays once, then hands
 * back to the resting ProLogo. Loaded with lottie-web's light SVG player only when it plays.
 */
const SRC = '/images/pro/pro-24-burst.json';

export const Pro24Burst = ({ className }: { className?: string }) => {
  const box = useRef<HTMLSpanElement>(null);
  const [over, setOver] = useState(false);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setOver(true);
      return;
    }
    let cancelled = false;
    let player: { destroy: () => void } | null = null;
    import('lottie-web/build/player/lottie_light')
      .then(({ default: lottie }) => {
        if (cancelled || !box.current) return;
        const anim = lottie.loadAnimation({ container: box.current, renderer: 'svg', loop: false, autoplay: true, path: SRC });
        anim.addEventListener('complete', () => setOver(true));
        anim.addEventListener('data_failed', () => setOver(true));
        player = anim;
      })
      .catch(() => setOver(true));
    return () => {
      cancelled = true;
      player?.destroy();
    };
  }, []);

  if (over) return <ProLogo className={className} />;
  // the burst's canvas is larger than the logo so the sparks can fly past it
  return (
    <span className={`relative block ${className ?? ''}`}>
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[150%] w-[150%] -translate-x-1/2 -translate-y-1/2">
        <span ref={box} className="absolute inset-0" />
        <ProCoinOverlay stage={box} />
      </span>
    </span>
  );
};
