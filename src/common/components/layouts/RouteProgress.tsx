import { useRouter } from 'next/router';
import { useEffect, useRef, type CSSProperties } from 'react';

type Props = {
  color?: string;
  height?: number;
  /** Kept for API compatibility with the old nprogress version; there is no spinner. */
  showSpinner?: boolean;
  /** Fraction the bar jumps to on start (0..1). */
  minimum?: number;
};

/**
 * Top route-change progress bar, driven only by CSS `transform`/`opacity` (compositor).
 *
 * Replaces nprogress, which on every trickle step ran JS and read `offsetWidth` — a forced
 * synchronous layout of the whole page. On the mobile search page that cost ~500ms of main
 * thread at CPU ×4, right while the new page was trying to render (docs/performance.md §۳.۳).
 * Here the JS only flips a data attribute on start/done; the "trickle" is a CSS animation.
 */
export default function RouteProgress({ color = '#3861fb', height = 2, minimum = 0.3 }: Props) {
  const router = useRouter();
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const setState = (state: 'idle' | 'loading' | 'done') => {
      if (barRef.current) barRef.current.dataset.state = state;
    };
    const start = () => {
      clearTimeout(idleTimer);
      // Re-applying the attribute from a non-loading state restarts the CSS animation.
      if (barRef.current?.dataset.state !== 'loading') setState('loading');
    };
    const done = () => {
      if (barRef.current?.dataset.state !== 'loading') return;
      setState('done');
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => setState('idle'), 600);
    };

    router.events.on('routeChangeStart', start);
    router.events.on('routeChangeComplete', done);
    router.events.on('routeChangeError', done);
    return () => {
      clearTimeout(idleTimer);
      router.events.off('routeChangeStart', start);
      router.events.off('routeChangeComplete', done);
      router.events.off('routeChangeError', done);
    };
  }, [router.events]);

  return (
    <div
      ref={barRef}
      className="route-progress"
      data-state="idle"
      aria-hidden
      style={
        {
          '--route-progress-color': color,
          '--route-progress-height': `${height}px`,
          '--route-progress-min': minimum,
        } as CSSProperties
      }
    />
  );
}
