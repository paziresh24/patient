import useApplication from '@/common/hooks/useApplication';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

/**
 * Animated placeholder for the search box: types example keywords letter by
 * letter with a blinking caret, holds, erases, then types the next one — the
 * box "shows" what a person could type, like Airbnb/Google app search bars.
 *
 * Rendered as an overlay inside the input's `position: relative` box; the
 * native placeholder stays in the DOM for screen readers and is only hidden
 * visually (see PlasmicSearchInput.module.css). Hidden while focused (CSS
 * :focus-within) or when the box has text. With reduced motion the keywords
 * just switch, without typing.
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

export const TYPE_MS = 90;
export const ERASE_MS = 40;
export const HOLD_MS = 1600;
export const GAP_MS = 350;
const REDUCED_MOTION_SWITCH_MS = 2500;

type Phase = 'typing' | 'holding' | 'erasing';

export const RotatingSearchHint = ({ hidden: hiddenProp }: { hidden?: boolean }) => {
  const isApplication = useApplication();
  const { pathname } = useRouter() ?? {};
  const hidden = hiddenProp || !(isApplication || pathname === '/apphome');

  const [index, setIndex] = useState(0);
  const [length, setLength] = useState(0);
  const [phase, setPhase] = useState<Phase>('typing');
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    setReducedMotion(!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  }, []);

  const word = SEARCH_HINT_EXAMPLES[index];

  useEffect(() => {
    if (hidden) return;

    if (reducedMotion) {
      const id = window.setTimeout(() => setIndex(i => (i + 1) % SEARCH_HINT_EXAMPLES.length), REDUCED_MOTION_SWITCH_MS);
      return () => window.clearTimeout(id);
    }

    let delay: number;
    let step: () => void;
    if (phase === 'typing') {
      delay = TYPE_MS;
      step = () => (length < word.length ? setLength(length + 1) : setPhase('holding'));
    } else if (phase === 'holding') {
      delay = HOLD_MS;
      step = () => setPhase('erasing');
    } else {
      delay = length > 0 ? ERASE_MS : GAP_MS;
      step = () => {
        if (length > 0) return setLength(length - 1);
        setIndex(i => (i + 1) % SEARCH_HINT_EXAMPLES.length);
        setPhase('typing');
      };
    }
    const id = window.setTimeout(step, delay);
    return () => window.clearTimeout(id);
  }, [hidden, reducedMotion, phase, length, word, index]);

  if (hidden) return null;

  return (
    <span
      aria-hidden="true"
      data-search-hint
      className="absolute inset-0 flex items-center overflow-hidden pointer-events-none select-none whitespace-nowrap text-slate-400"
    >
      {reducedMotion ? word : word.slice(0, length)}
      {/* caret: solid while typing/erasing, blinks while the word is held */}
      {!reducedMotion && (
        <span
          className={`inline-block w-px h-[1.1em] ms-0.5 bg-slate-400 ${phase === 'holding' ? 'animate-search-caret' : ''}`}
        />
      )}
    </span>
  );
};

export default RotatingSearchHint;
