import { useEffect, useState } from 'react';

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
