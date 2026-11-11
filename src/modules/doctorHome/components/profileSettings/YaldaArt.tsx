/**
 * Seasonal touches for the gift period, which ends on Yalda night: a pomegranate (Yalda's own symbol) and a few
 * slow snowflakes. Decorative only; motion is skipped for users who ask for reduced motion.
 */
export const YALDA_MOTION = `
@keyframes yalda-float { 0%,100% { transform: translateY(0) rotate(-4deg) } 50% { transform: translateY(-5px) rotate(3deg) } }
@keyframes yalda-snow { 0% { transform: translateY(-12px); opacity: 0 } 15% { opacity: .9 } 100% { transform: translateY(150px); opacity: 0 } }
@keyframes yalda-seed { 0% { transform: translate(0,0) scale(.4); opacity: 0 } 25% { opacity: 1 } 100% { transform: translate(var(--x),var(--y)) scale(1); opacity: 0 } }
@keyframes yalda-pop { 0% { transform: scale(.4); opacity: 0 } 70% { transform: scale(1.08); opacity: 1 } 100% { transform: none } }
@media (prefers-reduced-motion: reduce) { .yalda-anim { animation: none !important } }
`;

export const Pomegranate = ({ size = 56, className = '' }: { size?: number; className?: string }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden className={className}>
    <defs>
      <radialGradient id="yalda-pom" cx="38%" cy="38%" r="70%">
        <stop offset="0%" stopColor="#ff7a6e" />
        <stop offset="55%" stopColor="#d72845" />
        <stop offset="100%" stopColor="#8e1027" />
      </radialGradient>
    </defs>
    <path d="M38 15c6-8 15-8 19-6-3 7-11 10-19 6Z" fill="#5aa857" />
    <path d="M25 17l1.5-8 3.5 5 2-7 2 7 3.5-5L39 17Z" fill="#a3162e" />
    <circle cx="32" cy="38" r="22" fill="url(#yalda-pom)" />
    <ellipse cx="23" cy="30" rx="6.5" ry="4" fill="#fff" opacity=".35" transform="rotate(-35 23 30)" />
  </svg>
);

const FLAKES = [
  { left: '12%', delay: '0s', dur: '7s', size: 10 },
  { left: '28%', delay: '2.4s', dur: '8s', size: 7 },
  { left: '70%', delay: '1.1s', dur: '7.5s', size: 9 },
  { left: '86%', delay: '3.6s', dur: '8.5s', size: 7 },
  { left: '50%', delay: '5s', dur: '9s', size: 6 },
];

/** A light snowfall across the top of a section. */
export const Snowfall = () => (
  <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-40 overflow-hidden">
    {FLAKES.map(flake => (
      <svg
        key={flake.left}
        viewBox="0 0 24 24"
        width={flake.size}
        height={flake.size}
        className="yalda-anim absolute top-0 stroke-[#a9c4e4]"
        style={{ left: flake.left, animation: `yalda-snow ${flake.dur} linear ${flake.delay} infinite` }}
        fill="none"
        strokeWidth={2.4}
        strokeLinecap="round"
      >
        <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" />
      </svg>
    ))}
  </div>
);

const SEEDS = [
  ['-46px', '-30px'],
  ['46px', '-30px'],
  ['-54px', '10px'],
  ['54px', '10px'],
  ['-30px', '40px'],
  ['30px', '40px'],
  ['0px', '-52px'],
  ['0px', '50px'],
];

/** Pomegranate seeds bursting out once, for the moment Pro is switched on. */
export const SeedBurst = () => (
  <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
    {SEEDS.map(([x, y]) => (
      <span
        key={x + y}
        className="yalda-anim absolute -ml-[4px] -mt-[5px] h-[10px] w-[8px] rounded-full bg-[#d72845]"
        style={{ ['--x' as string]: x, ['--y' as string]: y, animation: 'yalda-seed .9s ease-out .15s both' }}
      />
    ))}
  </span>
);
