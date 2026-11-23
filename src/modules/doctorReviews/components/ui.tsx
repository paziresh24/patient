import classNames from '@/common/utils/classNames';
import { ReactNode } from 'react';
import { toFaDigits } from '../utils/format';

/** One surface for every block of the page: white, soft border, rounded like the rest of the panel. */
export const Panel = ({ children, className, as: Tag = 'section' }: { children: ReactNode; className?: string; as?: 'section' | 'article' | 'div' }) => (
  <Tag className={classNames('rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]', className)}>{children}</Tag>
);

const STAR_PATH = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z';

/** Five stars filled to `value` (partial last star), RTL-safe. */
export const StarRow = ({ value, size = 16 }: { value: number; size?: number }) => (
  <span className="inline-flex items-center gap-0.5" dir="ltr" aria-hidden>
    {[0, 1, 2, 3, 4].map(index => {
      const fill = Math.max(0, Math.min(1, value - index));
      return (
        <span key={index} className="relative inline-block" style={{ width: size, height: size }}>
          <svg viewBox="0 0 24 24" width={size} height={size} className="absolute inset-0 text-slate-200" fill="currentColor">
            <path d={STAR_PATH} />
          </svg>
          <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
            <svg viewBox="0 0 24 24" width={size} height={size} className="text-amber-400" fill="currentColor">
              <path d={STAR_PATH} />
            </svg>
          </span>
        </span>
      );
    })}
  </span>
);

export const scoreTone = (value: number) =>
  value >= 4 ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : value >= 3 ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-rose-50 text-rose-700 ring-rose-200';

export const formatScore = (value: number) => toFaDigits(value.toFixed(1)).replace('.', '٫');

/**
 * Score on a review card: a bold number with one star, no box (owner 2026-11-23: the solid pill «خیلی تو چشمه»;
 * before that the tinted pill was too faint). Red only below the private threshold.
 */
export const ScorePill = ({ value }: { value: number }) => {
  const low = value < 3.5;
  return (
    <span
      className={classNames('inline-flex shrink-0 items-center gap-1 text-[15px] font-bold', low ? 'text-red-600' : 'text-slate-900')}
      aria-label={`امتیاز ${toFaDigits(value.toFixed(1))} از ۵`}
    >
      <svg viewBox="0 0 24 24" width={14} height={14} fill="currentColor" className={low ? 'text-red-500' : 'text-amber-500'} aria-hidden>
        <path d={STAR_PATH} />
      </svg>
      {formatScore(value)}
    </span>
  );
};

export const Icon = {
  clock: (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  ),
  lock: (
    <svg viewBox="0 0 24 24" width={12} height={12} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  ),
  reply: (
    <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 15a4 4 0 0 1-4 4H7l-4 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
    </svg>
  ),
  more: (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="currentColor" aria-hidden>
      <circle cx="12" cy="5" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="12" cy="19" r="1.8" />
    </svg>
  ),
  moreHorizontal: (
    <svg viewBox="0 0 24 24" width={16} height={16} fill="currentColor" aria-hidden>
      <circle cx="5" cy="12" r="1.9" />
      <circle cx="12" cy="12" r="1.9" />
      <circle cx="19" cy="12" r="1.9" />
    </svg>
  ),
  chevronLeft: (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M15 18l-6-6 6-6" />
    </svg>
  ),
  chat: (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <path d="M8 10h.01M12 10h.01M16 10h.01" />
    </svg>
  ),
};

/** Closes a popover when the user taps anywhere else. */
export { useOutsideClick } from './useOutsideClick';
