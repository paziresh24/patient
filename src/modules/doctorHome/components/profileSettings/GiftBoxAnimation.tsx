import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ProCoinOverlay } from './ProCoinOverlay';

/**
 * A gift box (based on Telegram Web's open-source gift animation, GPL) restyled for Paziresh24: brand blue, the
 * Paziresh24 logo printed on the box, and the Pro page's metal «پرو» coin in place of the star (laid over the animation, see ProCoinOverlay). Played with lottie-web's
 * light SVG player, loaded only when the sheet opens. Plays once and rests on its last frame; `replay` changes to play
 * it again (after activation). Once it has played, a tap squashes the box and bursts it open again.
 *
 * The sheet clips its content, but the balloons and confetti should fly past its edge. So the picture is drawn in a
 * fixed layer on the page (above the sheet, below payment/login modals) that follows an empty placeholder in the
 * sheet every frame; the placeholder keeps the layout and takes the tap.
 */
const SRC = '/images/pro/gift-box-p24.json';
/** the frame just before the lid pops: a tap replays from here, not the whole wrapped-box intro */
const BURST_FROM = 60;
/** above DsDrawer (900 + level*10), below the payment/login modals (999) */
const LAYER_Z = 950;

type Lottie = typeof import('lottie-web/build/player/lottie_light').default;
let preload: Promise<[Lottie, unknown]> | null = null;
/**
 * Start fetching the player and the box (≈90KB gzipped) before the sheet opens — call it the moment the doctor heads
 * for the gift — so the box is there when the sheet comes up instead of a blank space. Safe to call many times.
 */
export const preloadGiftBox = () => {
  if (!preload) {
    preload = Promise.all([
      import('lottie-web/build/player/lottie_light').then(m => m.default),
      fetch(SRC).then(r => {
        if (!r.ok) throw new Error(`gift box ${r.status}`);
        return r.json() as Promise<unknown>;
      }),
    ]);
    // a failed attempt may be retried by the next call
    preload.catch(() => {
      preload = null;
    });
  }
  return preload;
};

type Player = {
  goToAndPlay: (frame: number, isFrame?: boolean) => void;
  isPaused: boolean;
  destroy: () => void;
};

export const GiftBoxAnimation = ({ size = 180, replay = 0 }: { size?: number; replay?: number }) => {
  const slot = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // the player's own node (it empties it on destroy), apart from the metal coin laid over it
  const stage = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const anim = useRef<Player | null>(null);
  const reduce = useRef(false);

  useEffect(() => setMounted(true), []);

  // keep the floating layer on the placeholder while the sheet slides, drags or scrolls
  useEffect(() => {
    if (!mounted) return;
    let raf = 0;
    let last = '';
    const follow = () => {
      const r = slot.current?.getBoundingClientRect();
      if (r && box.current) {
        const pos = `${Math.round(r.left * 10) / 10},${Math.round(r.top * 10) / 10}`;
        if (pos !== last) {
          last = pos;
          box.current.style.left = `${r.left}px`;
          box.current.style.top = `${r.top}px`;
        }
      }
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(raf);
  }, [mounted]);

  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    reduce.current = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    preloadGiftBox()
      .then(([lottie, data]) => {
        if (cancelled || !stage.current) return;
        const player = lottie.loadAnimation({
          container: stage.current,
          renderer: 'svg',
          loop: false,
          autoplay: !reduce.current,
          // the player writes into the data it is given, so each box gets its own copy
          animationData: structuredClone(data),
        });
        // without motion, show the open box with the coin out
        if (reduce.current) player.addEventListener('DOMLoaded', () => player.goToAndStop(player.totalFrames - 1, true));
        anim.current = player;
      })
      // the picture is decoration: if the player cannot load, the sheet works without it
      .catch(() => undefined);
    return () => {
      cancelled = true;
      anim.current?.destroy();
      anim.current = null;
    };
  }, [mounted]);

  useEffect(() => {
    if (replay) anim.current?.goToAndPlay(0, true);
  }, [replay]);

  const poke = () => {
    const player = anim.current;
    if (!player || reduce.current || !player.isPaused) return;
    box.current?.animate?.(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.06, 0.9)', offset: 0.3 },
        { transform: 'scale(0.96, 1.06)', offset: 0.6 },
        { transform: 'scale(1)' },
      ],
      { duration: 380, easing: 'ease-out' },
    );
    navigator.vibrate?.(12);
    player.goToAndPlay(BURST_FROM, true);
  };

  return (
    <div
      ref={slot}
      aria-hidden
      onClick={poke}
      className="cursor-pointer select-none [-webkit-tap-highlight-color:transparent]"
      style={{ width: size, height: size }}
    >
      {mounted
        ? createPortal(
            <div
              ref={box}
              aria-hidden
              className="pointer-events-none fixed"
              style={{ width: size, height: size, left: -9999, top: 0, zIndex: LAYER_Z }}
            >
              <div ref={stage} className="absolute inset-0" />
              <ProCoinOverlay stage={stage} />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
};
