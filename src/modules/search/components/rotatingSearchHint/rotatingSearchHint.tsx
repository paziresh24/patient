import useApplication from '@/common/hooks/useApplication';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

/**
 * Animated placeholder for the search box: cycles example keywords
 * («متخصص قلب» → «میگرن» → «ریزش مو دارم» …) like Digikala/SnappFood search bars.
 *
 * Rendered as an overlay inside the input's `position: relative` box; the
 * native placeholder stays in the DOM for screen readers and is only hidden
 * visually (see PlasmicSearchInput.module.css). Hidden while focused (CSS
 * :focus-within) or when the box has text.
 *
 * App only (installed PWA / Android app shell, or the /apphome page): the website
 * keeps production's placeholder untouched, by product decision 2026-10-01.
 */
/**
 * Bare keywords, interleaved: specialty → disease → everyday phrase (semantic search
 * understands those). No doctor or hospital names — that would read as promotion.
 * Every item is ≤110px at 16px, so it fits the 130px box on 320px phones.
 */
export const SEARCH_HINT_EXAMPLES = [
  'متخصص قلب',
  'میگرن',
  'ریزش مو دارم',
  'زنان و زایمان',
  'دیابت',
  'درد قفسه سینه',
  'چشم‌پزشک',
  'تیروئید',
  'سرفه‌های طولانی',
  'متخصص اطفال',
  'کمردرد',
  'تب بچه',
  'روانپزشک',
  'آلرژی فصلی',
  'سردرد مداوم',
];

const INTERVAL_MS = 2500;

export const RotatingSearchHint = ({ hidden: hiddenProp }: { hidden?: boolean }) => {
  const isApplication = useApplication();
  const { pathname } = useRouter() ?? {};
  const hidden = hiddenProp || !(isApplication || pathname === '/apphome');
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (hidden) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const id = window.setInterval(() => setIndex(i => (i + 1) % SEARCH_HINT_EXAMPLES.length), INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [hidden]);

  if (hidden) return null;

  return (
    <span
      aria-hidden="true"
      data-search-hint
      className="absolute inset-0 flex items-center overflow-hidden pointer-events-none select-none whitespace-nowrap text-slate-400"
    >
      {/* key re-mounts the word so the slide-up animation replays on every change */}
      <span key={index} className="inline-block animate-search-hint">
        {SEARCH_HINT_EXAMPLES[index]}
      </span>
    </span>
  );
};

export default RotatingSearchHint;
