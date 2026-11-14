import { useEffect, useId, useRef, useState } from 'react';

/** The four-point sparkle. */
export const SPARK_PATH = 'M12 0c.9 6.3 5.7 11.1 12 12-6.3.9-11.1 5.7-12 12-.9-6.3-5.7-11.1-12-12C6.3 11.1 11.1 6.3 12 0Z';

type Spark = { id: number; x: number; y: number; size: number; duration: number; delay: number };

let nextId = 0;
/** A random place outside the middle band (where the phone or logo sits). */
const place = (clear: number, first = false): Spark => {
  const side = Math.random() < 0.5;
  const span = 50 - clear / 2 - 7; // width of each side band, in % (sparks are placed by their corner)
  const x = side ? 4 + Math.random() * span : 100 - 4 - Math.random() * span;
  return {
    id: nextId++,
    x,
    y: 6 + Math.random() * 80,
    size: 9 + Math.round(Math.random() * 8),
    duration: 1.8 + Math.random() * 1.4,
    // the first round starts staggered, later ones follow on at once
    delay: first ? Math.random() * 2.4 : Math.random() * 0.6,
  };
};

/**
 * Sparks the way Telegram Premium does them: each one grows in, fades out completely, and comes back somewhere else,
 * never over the middle band (`clear`, in % of the width). Still sparks, at rest, for users who ask for reduced motion.
 */
export const SparkField = ({ count = 9, clear = 44, color = '#d9a93c' }: { count?: number; clear?: number; color?: string }) => {
  const [sparks, setSparks] = useState<Spark[]>([]);
  const [still, setStill] = useState(false);
  useEffect(() => {
    setStill(!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    setSparks(Array.from({ length: count }, () => place(clear, true)));
  }, [count, clear]);
  const move = (id: number) => setSparks(list => list.map(s => (s.id === id ? place(clear) : s)));
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <style>{`@keyframes pro-spark { 0% { opacity: 0; transform: scale(.2) rotate(0deg) } 45% { opacity: 1; transform: scale(1) rotate(45deg) } 100% { opacity: 0; transform: scale(.2) rotate(90deg) } }`}</style>
      {sparks.map(s => (
        <svg
          key={s.id}
          viewBox="0 0 24 24"
          width={s.size}
          height={s.size}
          className="absolute"
          style={{
            left: `${s.x}%`,
            top: `${s.y}%`,
            fill: color,
            filter: 'drop-shadow(0 0 4px rgba(240,190,80,0.65))',
            opacity: still ? 0.6 : undefined,
            animation: still ? undefined : `pro-spark ${s.duration}s ease-in-out ${s.delay}s both`,
          }}
          onAnimationEnd={() => move(s.id)}
        >
          <path d={SPARK_PATH} />
        </svg>
      ))}
    </div>
  );
};

/** «پرو» in the site's own font (IRANSansX Black), as outlines: the same heavy word everywhere, no font to load. */
const PRO_MARK_PATH =
  'M0 -22.7C8.8 -24.63 15.67 -26.63 20.6 -28.7C25.53 -30.77 29 -33.23 31 -36.1C29.33 -35.9 27.67 -35.8 26 -35.8C20.87 -35.8 16.32 -36.77 12.35 -38.7C8.38 -40.63 5.6 -43.43 4 -47.1C2.8 -49.7 2.2 -52.8 2.2 -56.4C2.2 -60.67 3.1 -64.9 4.9 -69.1C6.7 -73.3 9.17 -76.73 12.3 -79.4C15.43 -82.07 18.93 -83.4 22.8 -83.4C26.93 -83.4 30.73 -81.67 34.2 -78.2C37.67 -74.73 40.4 -70.1 42.4 -64.3C44.4 -58.5 45.4 -52.2 45.4 -45.4C45.4 -38.73 43.82 -32.73 40.65 -27.4C37.48 -22.07 32.93 -17.62 27 -14.05C21.07 -10.48 14.03 -7.97 5.9 -6.5C5.9 -6.5 0 -22.7 0 -22.7ZM15 -57.8C16.13 -56.67 18.27 -55.75 21.4 -55.05C24.53 -54.35 27.97 -54.03 31.7 -54.1C30.63 -57.97 29.12 -61.1 27.15 -63.5C25.18 -65.9 23.17 -67.1 21.1 -67.1C19.23 -67.1 17.65 -66.28 16.35 -64.65C15.05 -63.02 14.4 -61.37 14.4 -59.7C14.4 -58.97 14.6 -58.33 15 -57.8ZM89.1 -36C87.1 -36 85.3 -36.3 83.7 -36.9C82.9 -30.7 79.93 -25.03 74.8 -19.9C69.67 -14.77 62.9 -10.3 54.5 -6.5C54.5 -6.5 46.6 -22.2 46.6 -22.2C51.07 -24.2 55.18 -26.38 58.95 -28.75C62.72 -31.12 65.72 -33.33 67.95 -35.4C70.18 -37.47 71.3 -39.1 71.3 -40.3C71.3 -42.97 69.23 -50.9 65.1 -64.1C65.1 -64.1 78.6 -69.5 78.6 -69.5C79.6 -66.9 80.37 -64.4 80.9 -62C81.77 -59.4 82.82 -57.55 84.05 -56.45C85.28 -55.35 86.97 -54.8 89.1 -54.8C89.1 -54.8 90.2 -54.8 90.2 -54.8C90.2 -54.8 91.2 -45.4 91.2 -45.4C91.2 -45.4 90.2 -36 90.2 -36C90.2 -36 89.1 -36 89.1 -36ZM88.2 -45.4C88.2 -45.4 89.2 -54.8 89.2 -54.8C89.2 -54.8 100.3 -54.8 100.3 -54.8C106.5 -54.8 110.92 -55.3 113.55 -56.3C116.18 -57.3 117.5 -58.7 117.5 -60.5C117.5 -62.17 115.67 -67.4 112 -76.2C112 -76.2 124.7 -83.2 124.7 -83.2C126.03 -80.4 127.38 -76.65 128.75 -71.95C130.12 -67.25 130.8 -63.03 130.8 -59.3C130.8 -51.83 128.47 -46.08 123.8 -42.05C119.13 -38.02 112.3 -36 103.3 -36C103.3 -36 89.2 -36 89.2 -36ZM98.9 -29C98.9 -29 107.8 -20.1 107.8 -20.1C107.8 -20.1 98.9 -11.4 98.9 -11.4C98.9 -11.4 90.2 -20.1 90.2 -20.1ZM108.6 -15.5C108.6 -15.5 116.3 -7.7 116.3 -7.7C116.3 -7.7 108.6 0 108.6 0C108.6 0 100.9 -7.7 100.9 -7.7ZM118.1 -29C118.1 -29 126.9 -20.1 126.9 -20.1C126.9 -20.1 118.1 -11.4 118.1 -11.4C118.1 -11.4 109.3 -20.1 109.3 -20.1Z';

/** Warm honey gold — friendlier than a brassy one. Shared by the Pro marks. */
export const PRO_GOLD_STOPS: Array<[string, string]> = [
  ['0', '#ffe39a'],
  ['.5', '#f9bd45'],
  ['1', '#ec9a2e'],
];

/**
 * White sparkles that light up one at a time at a random spot of the box, fade, and come back somewhere else — like
 * the mark catching the light. Drawn inside the caller's SVG; nothing for users who ask for reduced motion.
 */
export const RandomTwinkles = ({
  box,
  size,
  count = 3,
  period = 2400,
}: {
  box: { x: number; y: number; w: number; h: number };
  size: number;
  count?: number;
  period?: number;
}) => {
  const id = useId().replace(/:/g, '');
  const pick = () => ({ x: box.x + Math.random() * box.w, y: box.y + Math.random() * box.h, s: 0.6 + Math.random() * 0.6 });
  const [offset] = useState(() => Math.random() * period);
  const [spots, setSpots] = useState(() => Array.from({ length: count }, () => ({ x: -9999, y: -9999, s: 1 })));
  // positions are chosen only in the browser, so the server render and the first client render agree
  useEffect(() => setSpots(Array.from({ length: count }, pick)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const move = (i: number) => setSpots(prev => prev.map((spot, j) => (j === i ? pick() : spot)));
  return (
    <>
      <style>{`@keyframes ${id}-tw { 0%, 70%, 100% { opacity: 0; transform: scale(.1) rotate(0deg) } 80% { opacity: 1; transform: scale(1) rotate(45deg) } 92% { opacity: 0; transform: scale(.25) rotate(80deg) } }
        .${id}-tw { transform-box: fill-box; transform-origin: center; animation: ${id}-tw ${period}ms ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) { .${id}-tw { animation: none; opacity: 0 } }`}</style>
      {spots.map((spot, i) => (
        <g key={i} transform={`translate(${spot.x - (size * spot.s) / 2} ${spot.y - (size * spot.s) / 2}) scale(${(size * spot.s) / 24})`}>
          <path
            className={`${id}-tw`}
            d={SPARK_PATH}
            fill="#fff"
            style={{
              animationDelay: `${-offset - (i * period) / count}ms`,
              filter: 'drop-shadow(0 0 .6px #d97706) drop-shadow(0 0 2px rgba(245,158,11,.9))',
            }}
            onAnimationIteration={() => move(i)}
          />
        </g>
      ))}
    </>
  );
};

/**
 * The little Pro mark beside a Pro feature's name: the word «پرو» in heavy honey gold, with tiny sparkles
 * flashing at random spots on it.
 */
export const Pro24Mark = ({
  height = 12,
  className = '',
  tone = 'gold',
  fill = false,
}: {
  height?: number;
  /** Take the parent's width instead of a fixed height (logos). */
  fill?: boolean;
  className?: string;
  /** `light` for a mark sitting on gold (the gift card, the «پرو» pill). */
  tone?: 'gold' | 'light';
}) => {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="-3 -85.4 136.8 87.4"
      height={fill ? undefined : height}
      width={fill ? '100%' : (height * 136.8) / 87.4}
      className={`shrink-0 overflow-visible ${className}`}
      aria-label="امکان پرو"
      role="img"
    >
      <defs>
        <linearGradient id={`${id}-gold`} x1="0" y1="-84" x2="0" y2="0" gradientUnits="userSpaceOnUse">
          {PRO_GOLD_STOPS.map(([offset, color]) => (
            <stop key={offset} offset={offset} stopColor={color} />
          ))}
        </linearGradient>
      </defs>
      <path d={PRO_MARK_PATH} fill={tone === 'light' ? '#fff8e6' : `url(#${id}-gold)`} />
      <RandomTwinkles box={{ x: 6, y: -79.4, w: 118.8, h: 75.4 }} size={64} count={1} period={4200} />
    </svg>
  );
};

/**
 * The Pro mark next to a member's name (as Telegram puts the Premium star after the name): a small gold capsule with the
 * white «پرو», a glint that sweeps across it every few seconds and one spark twinkling at its corner. Still for
 * reduced-motion users.
 */
export const ProNameBadge = ({ className = '' }: { className?: string }) => (
  <span className={`relative inline-flex ${className}`}>
    <style>{`
      @keyframes pro-glint { 0%, 70% { transform: translateX(-140%) skewX(-20deg) } 100% { transform: translateX(260%) skewX(-20deg) } }
      @keyframes pro-spark { 0%, 55%, 100% { opacity: 0; transform: scale(.3) rotate(0deg) } 70% { opacity: 1; transform: scale(1) rotate(45deg) } 85% { opacity: .2; transform: scale(.6) rotate(90deg) } }
      @media (prefers-reduced-motion: reduce) { .pro-badge-anim { animation: none !important; opacity: 0 } }
    `}</style>
    <span className="relative inline-flex h-[17px] items-center overflow-hidden rounded-full bg-gradient-to-br from-[#f3d27e] via-[#e3ad3f] to-[#c58a1f] px-[7px] shadow-[0_2px_6px_-2px_rgba(184,134,30,0.7)]">
      <Pro24Mark height={11.5} tone="light" />
      <span
        aria-hidden
        className="pro-badge-anim absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent"
        style={{ animation: 'pro-glint 3.6s ease-in-out infinite' }}
      />
    </span>
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="pro-badge-anim absolute -right-1 -top-1.5 h-2 w-2 fill-[#e9b949]"
      style={{ animation: 'pro-spark 3.6s ease-in-out infinite', animationDelay: '1.1s' }}
    >
      <path d={SPARK_PATH} />
    </svg>
  </span>
);

/**
 * The same gold capsule, large, for the top of the Pro page: a 3D tile that leans toward the finger or pointer
 * (perspective tilt with a light that follows), turns a full circle when tapped, and floats gently at rest.
 * Still for reduced-motion users.
 */
/** The entrance plays once a minute at most: a one-minute cookie says it was just seen. */
const PRO_INTRO_COOKIE = 'p24-pro-intro';
const shouldPlayIntro = () => typeof document !== 'undefined' && !document.cookie.split('; ').some(c => c.startsWith(`${PRO_INTRO_COOKIE}=`));

export const ProHeroBadge = ({ className = '' }: { className?: string }) => {
  const [intro] = useState(shouldPlayIntro);
  const [tilt, setTilt] = useState({ x: 0, y: 0, active: false });
  const [spins, setSpins] = useState(0);
  const ref = useRef<HTMLButtonElement>(null);
  // The phone feels it come: three light ticks as it rushes in, one strong blow when it lands, then two soft taps
  // in step with its bounces (pattern = vibrate, pause, vibrate, …; starts 120ms in, the blow lands at ~340ms).
  useEffect(() => {
    if (!intro) return;
    document.cookie = `${PRO_INTRO_COOKIE}=1; max-age=60; path=/; samesite=lax`;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setTimeout(() => navigator.vibrate?.([6, 70, 8, 60, 40, 90, 14, 110, 6]), 120);
    return () => {
      window.clearTimeout(t);
      navigator.vibrate?.(0);
    };
  }, [intro]);
  // Every few seconds while the page is open, the coin turns once by itself (not while a finger leans it, not in a
  // hidden tab, not for reduced-motion users); the first turn waits for the entrance to be over.
  const leaning = useRef(false);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      if (!leaning.current && document.visibilityState === 'visible') setSpins(n => n + 1);
    }, 7000);
    return () => window.clearInterval(id);
  }, []);
  const lean = (clientX: number, clientY: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const px = (clientX - r.left) / r.width - 0.5;
    const py = (clientY - r.top) / r.height - 0.5;
    leaning.current = true;
    setTilt({ x: -py * 26, y: px * 30, active: true });
  };
  return (
    <span
      className={`pro-hero-in relative inline-block [perspective:700px] ${className}`}
      style={{ animation: intro ? 'pro-hero-shake 1s ease-out both' : undefined }}
    >
      <style>{`
        @keyframes pro-hero-float { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-5px) } }
        @keyframes pro-hero-glint { 0%, 60% { transform: translateX(-120%) skewX(-18deg); opacity: 0 } 66% { opacity: 1 } 94% { opacity: 1 } 100% { transform: translateX(220%) skewX(-18deg); opacity: 0 } }
        @keyframes pro-hero-slam {
          0% { transform: translateZ(140px) scale(2.4); opacity: 0; filter: blur(3px); animation-timing-function: cubic-bezier(.55,0,1,.45) }
          18% { opacity: 1 }
          34% { transform: none; filter: blur(0); animation-timing-function: ease-out }
          42% { transform: scale(1.1, .82) }
          56% { transform: scale(.95, 1.07) }
          70% { transform: scale(1.03, .97) }
          84% { transform: scale(.99, 1.01) }
          100% { transform: none; opacity: 1 }
        }
        @keyframes pro-hero-shake {
          0%, 30% { transform: none }
          36% { transform: translate(-5px, 3px) } 44% { transform: translate(4px, -3px) } 52% { transform: translate(-3px, 2px) }
          60% { transform: translate(2px, -1px) } 70%, 100% { transform: none }
        }
        @keyframes pro-hero-flash { 0% { opacity: 0 } 8% { opacity: .95 } 100% { opacity: 0 } }
        @keyframes pro-hero-shadow { 0% { transform: scale(.3); opacity: 0 } 40% { transform: scale(1.25); opacity: .6 } 100% { transform: scale(1); opacity: .4 } }
        @keyframes pro-hero-burst {
          0% { transform: rotate(var(--a)) translateX(14px) scale(.3) rotate(0deg); opacity: 0 }
          15% { opacity: 1 }
          100% { transform: rotate(var(--a)) translateX(var(--d)) scale(1) rotate(160deg); opacity: 0 }
        }
        @media (prefers-reduced-motion: reduce) { .pro-hero-anim, .pro-hero-in { animation: none !important } .pro-hero-tile { transition: none !important } .pro-hero-once { display: none } }
      `}</style>
      {/* the shadow on the ground spreads at the blow */}
      <span
        aria-hidden
        className="pro-hero-in absolute -bottom-4 left-1/2 -ml-[56px] h-3 w-[112px] rounded-[50%] bg-[radial-gradient(closest-side,rgba(120,80,10,0.55),transparent)]"
        style={intro ? { animation: 'pro-hero-shadow 1s ease-out .3s both' } : { opacity: 0.4 }}
      />
      {/* sparks thrown out by the blow */}
      {intro && (
      <span aria-hidden className="pro-hero-once pointer-events-none absolute left-1/2 top-1/2">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => (
          <svg
            key={a}
            viewBox="0 0 24 24"
            className="absolute -ml-1.5 -mt-1.5 h-3 w-3 fill-[#e9b949]"
            style={
              {
                '--a': `${a + (i % 2 ? 12 : -8)}deg`,
                '--d': `${i % 2 ? 80 : 100}px`,
                animation: 'pro-hero-burst .9s cubic-bezier(.15,.7,.3,1) .33s both',
              } as React.CSSProperties
            }
          >
            <path d={SPARK_PATH} />
          </svg>
        ))}
      </span>
      )}
      <span
        className="pro-hero-in block [transform-style:preserve-3d]"
        style={{ animation: intro ? 'pro-hero-slam 1s both' : undefined }}
      >
      <span className="pro-hero-anim block" style={{ animation: `pro-hero-float 4s ease-in-out ${intro ? '1s' : '0s'} infinite` }}>
        <button
          ref={ref}
          type="button"
          aria-label="پرو"
          onPointerMove={e => lean(e.clientX, e.clientY)}
          onPointerLeave={() => {
            leaning.current = false;
            setTilt({ x: 0, y: 0, active: false });
          }}
          onPointerUp={() => {
            leaning.current = false;
            setTilt({ x: 0, y: 0, active: false });
          }}
          onClick={() => {
            setSpins(n => n + 1);
            navigator.vibrate?.(10);
          }}
          className="pro-hero-tile relative block [transform-style:preserve-3d]"
          style={{
            transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y + spins * 360}deg)`,
            transition: tilt.active
              ? 'transform 80ms linear'
              : 'transform 900ms cubic-bezier(.2,1.4,.4,1)',
          }}
        >
          {/* the depth: a darker copy behind gives the capsule its edge */}
          <span
            aria-hidden
            className="absolute inset-0 translate-y-[6px] rounded-full bg-gradient-to-b from-[#7a4f08] to-[#3f2803] [transform:translateZ(-12px)]"
          />
          {/* bevelled rim: a thin ring of polished gold around the face */}
          <span
            className="relative block rounded-full p-[3px] shadow-[0_20px_34px_-14px_rgba(120,80,10,0.85)] [backface-visibility:hidden] [transform:translateZ(0)]"
            style={{
              background: `linear-gradient(${150 + tilt.y * 4}deg, #fffbe6 0%, #c79a2e 22%, #fff3c4 46%, #8c5d0a 70%, #f6dc8c 100%)`,
            }}
          >
            <span
              className="relative flex h-[60px] items-center overflow-hidden rounded-full px-[26px]"
              style={{
                // polished gold: sharp light and dark bands that slide as the tile leans, like a reflection on metal
                background: `linear-gradient(${115 + tilt.y * 5 - tilt.x * 3}deg, #f9e3a0 0%, #e8bb52 18%, #b07a16 36%, #d9a63c 50%, #f2cf74 60%, #c99128 74%, #8f600c 88%, #d8a845 100%)`,
                boxShadow: 'inset 0 2px 1px rgba(255,255,255,0.75), inset 0 -3px 4px rgba(90,55,0,0.55)',
              }}
            >
              {/* the flash of the blow */}
              {intro && <span
                aria-hidden
                className="pro-hero-once absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(255,252,235,1),rgba(255,240,190,0.4)_45%,transparent_75%)]"
                style={{ animation: 'pro-hero-flash .6s ease-out .33s both' }}
              />}
              {/* brushed texture */}
              <span
                aria-hidden
                className="absolute inset-0 opacity-[0.15] mix-blend-overlay"
                style={{ background: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.35) 0 1px, rgba(0,0,0,0.12) 1px 2px, transparent 2px 4px)' }}
              />
              {/* the word stamped into the metal: a light lower edge and a dark upper edge */}
              <span className="relative" style={{ filter: 'drop-shadow(0 1.2px 0 rgba(255,246,210,0.9)) drop-shadow(0 -1px 0 rgba(95,58,0,0.55))' }}>
                <Pro24Mark height={30} tone="light" />
              </span>
              {/* a hot spot that follows the lean */}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-full mix-blend-screen"
                style={{
                  background: `radial-gradient(ellipse at ${50 + tilt.y * 1.6}% ${30 - tilt.x * 1.8}%, rgba(255,255,255,${tilt.active ? 0.55 : 0.25}) 0%, transparent 50%)`,
                  transition: 'background 120ms linear',
                }}
              />
              <span
                aria-hidden
                className="pro-hero-anim absolute -inset-y-2 left-0 w-3/5 mix-blend-soft-light"
                style={{
                  background: 'linear-gradient(90deg, transparent 0%, rgba(255,250,230,0.25) 30%, rgba(255,250,230,0.6) 50%, rgba(255,250,230,0.25) 70%, transparent 100%)',
                  filter: 'blur(6px)',
                  animation: 'pro-hero-glint 6s ease-in-out infinite',
                }}
              />
            </span>
          </span>
          {/* the back of the coin, so the word reads right while it turns */}
          <span
            aria-hidden className="absolute inset-0 block rounded-full p-[3px] [backface-visibility:hidden] [transform:rotateY(180deg)]"
            style={{
              background: `linear-gradient(${150 + tilt.y * 4}deg, #fffbe6 0%, #c79a2e 22%, #fff3c4 46%, #8c5d0a 70%, #f6dc8c 100%)`,
            }}
          >
            <span
              className="relative flex h-[60px] items-center overflow-hidden rounded-full px-[26px]"
              style={{
                // polished gold: sharp light and dark bands that slide as the tile leans, like a reflection on metal
                background: `linear-gradient(${115 + tilt.y * 5 - tilt.x * 3}deg, #f9e3a0 0%, #e8bb52 18%, #b07a16 36%, #d9a63c 50%, #f2cf74 60%, #c99128 74%, #8f600c 88%, #d8a845 100%)`,
                boxShadow: 'inset 0 2px 1px rgba(255,255,255,0.75), inset 0 -3px 4px rgba(90,55,0,0.55)',
              }}
            >
              {/* brushed texture */}
              <span
                aria-hidden
                className="absolute inset-0 opacity-[0.15] mix-blend-overlay"
                style={{ background: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.35) 0 1px, rgba(0,0,0,0.12) 1px 2px, transparent 2px 4px)' }}
              />
              {/* the word stamped into the metal: a light lower edge and a dark upper edge */}
              <span className="relative" style={{ filter: 'drop-shadow(0 1.2px 0 rgba(255,246,210,0.9)) drop-shadow(0 -1px 0 rgba(95,58,0,0.55))' }}>
                <Pro24Mark height={30} tone="light" />
              </span>
              {/* a hot spot that follows the lean */}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-full mix-blend-screen"
                style={{
                  background: `radial-gradient(ellipse at ${50 + tilt.y * 1.6}% ${30 - tilt.x * 1.8}%, rgba(255,255,255,${tilt.active ? 0.55 : 0.25}) 0%, transparent 50%)`,
                  transition: 'background 120ms linear',
                }}
              />
              <span
                aria-hidden
                className="pro-hero-anim absolute -inset-y-2 left-0 w-3/5 mix-blend-soft-light"
                style={{
                  background: 'linear-gradient(90deg, transparent 0%, rgba(255,250,230,0.25) 30%, rgba(255,250,230,0.6) 50%, rgba(255,250,230,0.25) 70%, transparent 100%)',
                  filter: 'blur(6px)',
                  animation: 'pro-hero-glint 6s ease-in-out infinite',
                }}
              />
            </span>
          </span>
        </button>
      </span>
      </span>
    </span>
  );
};

/** Size of the metal capsule face at scale 1 (rim included): the Pro page badge without its tilt and motion. */
export const PRO_METAL_FACE = { w: 105, h: 66 };

/**
 * The polished-gold capsule of the Pro page (rim, metal bands, brushed texture, the stamped «پرو», a slow glint), still,
 * at any width: the gift box and the «you are Pro now» moment show this same coin rather than a flat drawing of it.
 */
export const ProMetalFace = ({ width = PRO_METAL_FACE.w, className = '' }: { width?: number; className?: string }) => {
  const scale = width / PRO_METAL_FACE.w;
  return (
    <span
      aria-hidden
      className={`relative block shrink-0 ${className}`}
      style={{ width, height: PRO_METAL_FACE.h * scale }}
    >
      <style>{`@keyframes pro-metal-glint { 0%, 60% { transform: translateX(-120%) skewX(-18deg); opacity: 0 } 66% { opacity: 1 } 94% { opacity: 1 } 100% { transform: translateX(220%) skewX(-18deg); opacity: 0 } }
        @media (prefers-reduced-motion: reduce) { .pro-metal-anim { animation: none !important; opacity: 0 } }`}</style>
      <span
        className="absolute left-0 top-0 block origin-top-left"
        style={{ width: PRO_METAL_FACE.w, height: PRO_METAL_FACE.h, transform: `scale(${scale})` }}
      >
        <span
          className="relative block rounded-full p-[3px] shadow-[0_14px_24px_-12px_rgba(120,80,10,0.85)]"
          style={{ background: 'linear-gradient(150deg, #fffbe6 0%, #c79a2e 22%, #fff3c4 46%, #8c5d0a 70%, #f6dc8c 100%)' }}
        >
          <span
            className="relative flex h-[60px] items-center justify-center overflow-hidden rounded-full"
            style={{
              background:
                'linear-gradient(115deg, #f9e3a0 0%, #e8bb52 18%, #b07a16 36%, #d9a63c 50%, #f2cf74 60%, #c99128 74%, #8f600c 88%, #d8a845 100%)',
              boxShadow: 'inset 0 2px 1px rgba(255,255,255,0.75), inset 0 -3px 4px rgba(90,55,0,0.55)',
            }}
          >
            <span
              className="absolute inset-0 opacity-[0.15] mix-blend-overlay"
              style={{ background: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.35) 0 1px, rgba(0,0,0,0.12) 1px 2px, transparent 2px 4px)' }}
            />
            <span className="relative" style={{ filter: 'drop-shadow(0 1.2px 0 rgba(255,246,210,0.9)) drop-shadow(0 -1px 0 rgba(95,58,0,0.55))' }}>
              <Pro24Mark height={30} tone="light" />
            </span>
            <span
              className="pointer-events-none absolute inset-0 rounded-full mix-blend-screen"
              style={{ background: 'radial-gradient(ellipse at 50% 30%, rgba(255,255,255,0.25) 0%, transparent 50%)' }}
            />
            <span
              className="pro-metal-anim absolute -inset-y-2 left-0 w-3/5 mix-blend-soft-light"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(255,250,230,0.25) 30%, rgba(255,250,230,0.6) 50%, rgba(255,250,230,0.25) 70%, transparent 100%)',
                filter: 'blur(6px)',
                animation: 'pro-metal-glint 6s ease-in-out infinite',
              }}
            />
          </span>
        </span>
      </span>
    </span>
  );
};
