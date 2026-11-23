import Skeleton from '@/common/components/atom/skeleton';
import { ReactNode, useEffect, useState } from 'react';
import { AvgWaitingItem } from '../api';
import { useCenterName } from '../hooks';
import { faLocale, formatWaitingMinutes, roundWaitingToFiveMinutes, toFaDigits } from '../utils/format';
import { RATE_SUBMETRICS, computeOverallRate } from '../utils/rating';
import { Icon, StarRow, formatScore } from './ui';

/** Star distribution of the reviews the page has loaded (newest first), never the whole history. */
export interface RatingDistribution {
  /** counts[0] = 5 stars … counts[4] = 1 star */
  counts: [number, number, number, number, number];
  sample: number;
}

const WaitingRow = ({ item }: { item: AvgWaitingItem }) => {
  const centerId = item.center_id != null ? String(item.center_id) : undefined;
  const { data: name } = useCenterName(centerId);
  return (
    <li className="flex items-center gap-3 py-3.5">
      <span className="shrink-0 text-slate-400">{Icon.clock}</span>
      <span className="min-w-0 flex-1 truncate text-[15px] text-slate-700">{name ?? (centerId ? `مرکز ${toFaDigits(centerId)}` : 'مرکز')}</span>
      <strong className="shrink-0 text-[15px] font-bold text-slate-900">{formatWaitingMinutes(roundWaitingToFiveMinutes(item.avg_waiting_time))}</strong>
    </li>
  );
};

const DistributionBars = ({ distribution }: { distribution: RatingDistribution }) => {
  const max = Math.max(...distribution.counts, 1);
  return (
    <div className="min-w-0 flex-1 space-y-1.5" aria-label={`توزیع امتیاز ${faLocale(distribution.sample)} نظر اخیر`}>
      {distribution.counts.map((count, index) => (
        <div key={index} className="flex items-center gap-2">
          <span className="w-2.5 text-[11px] font-bold text-slate-500">{toFaDigits(5 - index)}</span>
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100" dir="rtl">
            <span className="block h-full rounded-full bg-amber-500" style={{ width: `${(count / max) * 100}%` }} />
          </span>
        </div>
      ))}
      <p className="pt-0.5 text-left text-[11px] text-slate-400">{faLocale(distribution.sample)} نظر اخیر</p>
    </div>
  );
};

/** Bottom sheet with the three sub-scores; they are not on the page itself (owner 2026-11-23). */
const ScoreDetailsSheet = ({ rate, onClose }: { rate: Record<string, number> | null | undefined; onClose: () => void }) => {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label="جزئیات امتیاز">
      <button type="button" aria-label="بستن" className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-lg rounded-t-3xl bg-white px-5 pb-8 pt-2 shadow-[0_-8px_40px_rgba(23,23,23,0.12)] md:rounded-3xl md:pb-6">
        <div className="mx-auto h-1 w-9 rounded-full bg-slate-200 md:hidden" />
        <p className="mt-4 text-[17px] font-bold text-slate-900">جزئیات امتیاز</p>
        <div className="mt-1 divide-y divide-slate-100">
          {RATE_SUBMETRICS.map(({ key, label }) => {
            const value = Number(rate?.[key]);
            return (
              <div key={key} className="flex items-center gap-3 py-3.5">
                <p className="flex-1 text-[15px] text-slate-700">{label}</p>
                <p className="text-[17px] font-bold text-slate-900">{Number.isFinite(value) ? formatScore(value) : '—'}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface OverviewCardProps {
  rate: Record<string, number> | null | undefined;
  total?: number;
  isLoading: boolean;
  waiting?: AvgWaitingItem[];
  distribution?: RatingDistribution | null;
  strengths?: string[];
  /** The answer-quality row; rendered as the sheet's last section when present. */
  footer?: ReactNode;
}

/** One white sheet: score + recent distribution, what patients praise, waiting time, then the answer-quality row. */
export const OverviewCard = ({ rate, total, isLoading, waiting = [], distribution, strengths = [], footer }: OverviewCardProps) => {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const avg = computeOverallRate(rate);

  return (
    <section className="divide-y divide-slate-100 rounded-3xl bg-white shadow-[0_12px_40px_rgba(23,23,23,0.08)]">
      <div className="p-5">
        <div className="flex items-center gap-5">
          <button type="button" className="shrink-0 text-center" aria-label="جزئیات امتیاز" disabled={avg == null} onClick={() => setDetailsOpen(true)}>
            {isLoading ? (
              <Skeleton w="5rem" h="3rem" rounded="lg" />
            ) : (
              <p className="text-5xl font-bold leading-[1.1] text-slate-900">{avg != null ? formatScore(avg) : '—'}</p>
            )}
            <span className="mt-1 flex justify-center">
              <StarRow value={avg ?? 0} size={14} />
            </span>
            <span className="mt-1 inline-flex items-center gap-0.5 text-xs text-slate-500">
              {total != null ? `${faLocale(total)} نظر` : 'کل نظرات'}
              {avg != null && <span className="[&_svg]:h-3 [&_svg]:w-3">{Icon.chevronLeft}</span>}
            </span>
          </button>
          {distribution && distribution.sample > 0 && <DistributionBars distribution={distribution} />}
        </div>

        {strengths.length > 0 && (
          <>
            <p className="mt-4 text-[13px] font-bold text-slate-700">بیماران بیشتر گفته‌اند</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {strengths.map((item, index) => (
                <span key={index} className="inline-flex min-h-[1.75rem] items-center rounded-2xl border border-secondary/50 px-2.5 py-0.5 text-xs font-medium leading-5 text-secondary">
                  {item}
                </span>
              ))}
            </div>
          </>
        )}
      </div>

      {waiting.length > 0 && (
        <div className="px-5 pb-1 pt-4">
          <p className="text-[15px] font-bold text-slate-900">میانگین زمان انتظار بیماران</p>
          <ul className="divide-y divide-slate-100">
            {waiting.map((item, index) => (
              <WaitingRow key={`${item.center_id ?? index}`} item={item} />
            ))}
          </ul>
        </div>
      )}

      {footer}

      {detailsOpen && <ScoreDetailsSheet rate={rate} onClose={() => setDetailsOpen(false)} />}
    </section>
  );
};
