import { useEffect, useRef } from 'react';

/**
 * The «Pro is on» moment: a party popper that squeezes and bursts with confetti once, then rests (Telegram's open-source
 * «Congratulations» sticker, GPL, with its purple stripes in Paziresh24 blue). Played with lottie-web's light SVG player.
 */
const SRC = '/images/pro/pro-party.json';
/** the file loops; this stretch winds up, bursts and settles back on the frame it started from */
const ONCE: [number, number] = [40, 180];

type Lottie = typeof import('lottie-web/build/player/lottie_light').default;
let preload: Promise<[Lottie, unknown]> | null = null;
/** Fetch it while the doctor is still on the gift sheet, so the burst is not late. Safe to call many times. */
export const preloadPartyPopper = () => {
  if (!preload) {
    preload = Promise.all([
      import('lottie-web/build/player/lottie_light').then(m => m.default),
      fetch(SRC).then(r => {
        if (!r.ok) throw new Error(`party popper ${r.status}`);
        return r.json() as Promise<unknown>;
      }),
    ]);
    preload.catch(() => {
      preload = null;
    });
  }
  return preload;
};

export const PartyPopperAnimation = ({ size = 170 }: { size?: number }) => {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let player: { destroy: () => void } | null = null;
    const reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    preloadPartyPopper()
      .then(([lottie, data]) => {
        if (cancelled || !box.current) return;
        const anim = lottie.loadAnimation({
          container: box.current,
          renderer: 'svg',
          loop: false,
          autoplay: false,
          // the player writes into the data it is given
          animationData: structuredClone(data),
        });
        anim.addEventListener('DOMLoaded', () => {
          if (reduce) anim.goToAndStop(ONCE[0], true);
          else anim.playSegments(ONCE, true);
        });
        player = anim;
      })
      // decoration only: the sheet works without it
      .catch(() => undefined);
    return () => {
      cancelled = true;
      player?.destroy();
    };
  }, []);

  return <div ref={box} aria-hidden style={{ width: size, height: size }} />;
};
