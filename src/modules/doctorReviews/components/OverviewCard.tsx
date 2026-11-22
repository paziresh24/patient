import Skeleton from '@/common/components/atom/skeleton';
import { AvgWaitingItem } from '../api';
import { useCenterName } from '../hooks';
import { faLocale, formatWaitingMinutes, roundWaitingToFiveMinutes, toFaDigits } from '../utils/format';
import { RATE_SUBMETRICS, computeOverallRate } from '../utils/rating';
import { Icon, Panel, StarRow, formatScore } from './ui';

const WaitingRow = ({ item }: { item: AvgWaitingItem }) => {
  const centerId = item.center_id != null ? String(item.center_id) : undefined;
  const { data: name } = useCenterName(centerId);
  return (
    <li className="flex items-center justify-between gap-3 py-2.5 text-sm">
      <span className="min-w-0 truncate text-slate-600">{name ?? (centerId ? `مرکز ${toFaDigits(centerId)}` : 'مرکز')}</span>
      <span className="flex shrink-0 items-baseline gap-2">
        <strong className="font-bold text-slate-900">{formatWaitingMinutes(roundWaitingToFiveMinutes(item.avg_waiting_time))}</strong>
        {item.feedback_count != null && <span className="text-xs text-slate-400">{faLocale(item.feedback_count)} بازخورد</span>}
      </span>
    </li>
  );
};

interface OverviewCardProps {
  rate: Record<string, number> | null | undefined;
  total?: number;
  isLoading: boolean;
  waiting?: AvgWaitingItem[];
}

/** Score at a glance (Google/Airbnb pattern): big average + stars + count, then each sub-score as a bar. */
export const OverviewCard = ({ rate, total, isLoading, waiting = [] }: OverviewCardProps) => {
  const avg = computeOverallRate(rate);

  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:gap-8">
        <div className="flex shrink-0 items-center gap-4 sm:flex-col sm:items-center sm:gap-1.5 sm:text-center">
          {isLoading ? (
            <Skeleton w="5rem" h="3rem" rounded="lg" />
          ) : (
            <div className="text-[2.75rem] font-black leading-none tracking-tight text-slate-900">{avg != null ? formatScore(avg) : '—'}</div>
          )}
          <div className="flex flex-col gap-1 sm:items-center">
            <StarRow value={avg ?? 0} size={18} />
            <span className="text-xs text-slate-500">{total != null ? `${faLocale(total)} نظر` : 'کل نظرات'}</span>
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-3 border-t border-slate-100 pt-4 sm:border-r sm:border-t-0 sm:pr-8 sm:pt-0">
          <div className="text-xs font-bold text-slate-500">جزئیات امتیاز</div>
          {RATE_SUBMETRICS.map(({ key, label }) => {
            const value = Number(rate?.[key]);
            const ok = Number.isFinite(value);
            return (
              <div key={key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="min-w-0 truncate text-slate-600">{label}</span>
                  <strong className="shrink-0 text-slate-900">{ok ? formatScore(value) : '—'}</strong>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" dir="rtl">
                  <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: ok ? `${(value / 5) * 100}%` : '0%' }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {waiting.length > 0 && (
        <div className="border-t border-slate-100 bg-slate-50/60 px-5 pb-2 pt-4">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
            <span className="text-slate-400">{Icon.clock}</span>
            میانگین زمان انتظار اخیر
          </div>
          <ul className="divide-y divide-slate-100">
            {waiting.map((item, index) => (
              <WaitingRow key={`${item.center_id ?? index}`} item={item} />
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
};
