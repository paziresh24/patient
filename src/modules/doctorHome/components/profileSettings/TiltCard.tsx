import { useEffect, useRef } from 'react';

const MAX = 11; // degrees
const EASE = 0.12; // how quickly the card catches up with the hand, per frame

/**
 * A card that answers the hand: it tilts in 3D toward the pointer (hover or drag) and with the phone itself as it is
 * moved. Motion runs on one animation frame loop that eases toward the target
 * and writes the transform straight to the element (no re-render per move), so it stays smooth. It comes in with a
 * turn, like a card being handed over. Everything stays still for users who ask for reduced motion.
 */
export const TiltCard = ({ className, children }: { className: string; children: React.ReactNode }) => {
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = card.current;
    if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const target = { rx: 0, ry: 0 };
    const now = { rx: 0, ry: 0 };
    let pointer = false;
    let frame = 0;

    const loop = () => {
      now.rx += (target.rx - now.rx) * EASE;
      now.ry += (target.ry - now.ry) * EASE;
      el.style.transform = `rotateX(${now.rx.toFixed(2)}deg) rotateY(${now.ry.toFixed(2)}deg)`;
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    const follow = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      pointer = true;
      target.rx = (0.5 - py) * 2 * MAX;
      target.ry = (px - 0.5) * 2 * MAX;
    };
    const rest = () => {
      pointer = false;
      target.rx = 0;
      target.ry = 0;
    };
    // the phone's own tilt (Android gives it straight away; iOS only after a permission, so there touch is enough)
    let base: { beta: number; gamma: number } | null = null;
    const orient = (e: DeviceOrientationEvent) => {
      if (pointer || e.beta === null || e.gamma === null) return;
      base ??= { beta: e.beta, gamma: e.gamma };
      const clamp = (v: number) => Math.max(-MAX, Math.min(MAX, v));
      target.rx = clamp((base.beta - e.beta) * 0.6);
      target.ry = clamp((e.gamma - base.gamma) * 0.6);
    };

    el.addEventListener('pointermove', follow);
    el.addEventListener('pointerdown', follow);
    el.addEventListener('pointerleave', rest);
    el.addEventListener('pointerup', rest);
    el.addEventListener('pointercancel', rest);
    window.addEventListener('deviceorientation', orient);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', follow);
      el.removeEventListener('pointerdown', follow);
      el.removeEventListener('pointerleave', rest);
      el.removeEventListener('pointerup', rest);
      el.removeEventListener('pointercancel', rest);
      window.removeEventListener('deviceorientation', orient);
    };
  }, []);

  return (
    <div className="pro-anim w-full [perspective:1000px]" style={{ animation: 'pro-card-in 1s cubic-bezier(.16,1,.3,1) both' }}>
      <style>{`@keyframes pro-card-in { from { opacity: 0; transform: translate3d(0,36px,0) rotateY(-32deg) rotateX(14deg) scale(.92) } 60% { opacity: 1 } to { opacity: 1; transform: none } } @media (prefers-reduced-motion: reduce) { .pro-anim { animation: none !important } }`}</style>
      <div ref={card} className={className} style={{ transformStyle: 'preserve-3d', willChange: 'transform', touchAction: 'pan-y' }}>
        {children}
      </div>
    </div>
  );
};
