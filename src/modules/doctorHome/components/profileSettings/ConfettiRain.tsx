import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Confetti over the whole screen, the way Telegram celebrates a Premium purchase: two bursts shot up from the bottom
 * corners that flutter down past everything (drawn on one canvas above the sheet, below payment/login modals).
 * Fires once after `delay` ms; nothing is drawn with reduced motion.
 */
const COLORS = ['#ff4d6d', '#ff8fab', '#ffd60a', '#ffb703', '#fb8500', '#3861fb', '#5b8cff', '#2ec4b6'];
/** above DsDrawer (900 + level*10), below the payment/login modals (999) */
const LAYER_Z = 950;

type Piece = { x: number; y: number; vx: number; vy: number; w: number; h: number; a: number; va: number; tilt: number; vt: number; c: string };

export const ConfettiRain = ({ delay = 0, count = 160 }: { delay?: number; count?: number }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    el.width = W * dpr;
    el.height = H * dpr;
    ctx.scale(dpr, dpr);

    const shoot = (fromLeft: boolean): Piece => {
      // a wide fan: some fly high and far, some just spill out
      const speed = 9 + Math.random() * 17;
      const angle = -(Math.PI / 2) + (fromLeft ? 1 : -1) * (0.12 + Math.random() * 0.7);
      return {
        x: fromLeft ? -10 + Math.random() * 20 : W + 10 - Math.random() * 20,
        y: H * (0.62 + Math.random() * 0.2),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: 6 + Math.random() * 6,
        h: 9 + Math.random() * 8,
        a: Math.random() * Math.PI,
        va: (Math.random() - 0.5) * 0.3,
        tilt: Math.random() * Math.PI,
        vt: 0.08 + Math.random() * 0.12,
        c: COLORS[Math.floor(Math.random() * COLORS.length)],
      };
    };
    let pieces: Piece[] = [];
    let raf = 0;
    const step = () => {
      ctx.clearRect(0, 0, W, H);
      pieces = pieces.filter(p => p.y < H + 30);
      for (const p of pieces) {
        p.vy += 0.32; // gravity
        p.vx *= 0.985; // air
        p.vy = Math.min(p.vy, 5.5); // flutter down, not drop
        p.x += p.vx + Math.sin(p.tilt) * 0.8;
        p.y += p.vy;
        p.a += p.va;
        p.tilt += p.vt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        // the flip of a paper piece: its width breathes with the tilt
        ctx.scale(Math.cos(p.tilt), 1);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (pieces.length) raf = requestAnimationFrame(step);
    };
    const timer = window.setTimeout(() => {
      pieces = Array.from({ length: count }, (_, i) => shoot(i % 2 === 0));
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [mounted, delay, count]);

  if (!mounted) return null;
  return createPortal(
    <canvas ref={canvas} aria-hidden className="pointer-events-none fixed inset-0 h-full w-full" style={{ zIndex: LAYER_Z }} />,
    document.body,
  );
};
