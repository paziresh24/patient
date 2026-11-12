import { useEffect, useState } from 'react';

type Piece = { dx: number; dy: number; fall: number; rot: number; w: number; h: number; color: string; delay: number; dur: number };

const COLORS = ['#f2c14e', '#3861fb', '#ff6b8b', '#2ec4a6', '#ffffff', '#d99a2b', '#8b5cf6', '#ffd166'];

/**
 * The welcome moment after Pro turns on: a single burst of coloured paper confetti from the card, falling away as it fades.
 * Pure decoration, once; nothing for users who ask for reduced motion.
 */
export const ConfettiBurst = ({ count = 34 }: { count?: number }) => {
  // random, so made on the client only (no server/client mismatch)
  const [pieces, setPieces] = useState<Piece[]>([]);
  useEffect(() => {
    setPieces(
      Array.from({ length: count }, (_, i) => {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const dist = 150 + Math.random() * 110;
        return {
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist * 0.75 - 30,
          fall: 60 + Math.random() * 70,
          rot: Math.round(Math.random() * 540 - 270),
          w: 6 + Math.round(Math.random() * 3),
          h: 10 + Math.round(Math.random() * 6),
          color: COLORS[i % COLORS.length],
          delay: Math.random() * 0.12,
          dur: 1.1 + Math.random() * 0.5,
        };
      }),
    );
  }, [count]);
  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 z-10">
      <style>{`@keyframes pro-confetti { 0% { opacity: 1; transform: translate(0,0) rotate(0) scale(.6) } 55% { opacity: 1; transform: translate(var(--dx), var(--dy)) rotate(calc(var(--rot) * .6)) rotateX(360deg) scale(1) } 100% { opacity: 0; transform: translate(var(--dx), calc(var(--dy) + var(--fall))) rotate(var(--rot)) rotateX(720deg) scale(1) } } @media (prefers-reduced-motion: reduce) { .pro-confetti { display: none } }`}</style>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="pro-confetti absolute"
          style={
            {
              'width': p.w,
              'height': p.h,
              'borderRadius': 1.5,
              'marginLeft': -p.w / 2,
              'marginTop': -p.h / 2,
              'background': p.color,
              'boxShadow': p.color === '#ffffff' ? '0 0 0 .5px rgba(0,0,0,.08)' : undefined,
              '--dx': `${p.dx}px`,
              '--dy': `${p.dy}px`,
              '--fall': `${p.fall}px`,
              '--rot': `${p.rot}deg`,
              'animation': `pro-confetti ${p.dur}s cubic-bezier(.15,.7,.3,1) ${p.delay}s both`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
};
