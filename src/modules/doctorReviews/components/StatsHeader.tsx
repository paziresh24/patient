import { useState } from 'react';
import { AvgWaitingItem } from '../api';
import { useCenterName } from '../hooks';
import { faLocale, formatWaitingMinutes, roundWaitingToFiveMinutes, toFaDigits } from '../utils/format';
import { RATE_SUBMETRICS, computeOverallRate } from '../utils/rating';

const WaitingRow = ({ item }: { item: AvgWaitingItem }) => {
  const centerId = item.center_id != null ? String(item.center_id) : undefined;
  const { data: name } = useCenterName(centerId);
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
      <span className="min-w-0 truncate text-slate-700">{name ?? (centerId ? `مرکز ${toFaDigits(centerId)}` : 'مرکز')}</span>
      <span className="flex shrink-0 items-center gap-2">
        <strong className="text-slate-900">{formatWaitingMinutes(roundWaitingToFiveMinutes(item.avg_waiting_time))}</strong>
        {item.feedback_count != null && <span className="text-xs text-slate-500">{faLocale(item.feedback_count)} بازخورد</span>}
      </span>
    </div>
  );
};

interface StatsHeaderProps {
  rate: Record<string, number> | null | undefined;
  total?: number;
  fallbackTotal?: number;
  waiting?: AvgWaitingItem[];
}

export const StatsHeader = ({ rate, total, fallbackTotal, waiting = [] }: StatsHeaderProps) => {
  const [open, setOpen] = useState(false);
  const avg = computeOverallRate(rate);
  const totalLabel = total != null ? faLocale(total) : fallbackTotal != null ? faLocale(fallbackTotal) : '—';

  return (
    <header className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
          <div className="text-2xl font-bold text-slate-900">{totalLabel}</div>
          <div className="mt-1 text-xs text-slate-500">کل نظرات</div>
        </div>
        <div className="relative rounded-2xl border border-slate-200 bg-white p-4 text-center">
          <div className="flex items-center justify-center gap-2">
            <div className="text-2xl font-bold text-slate-900">{avg != null ? toFaDigits(avg.toFixed(1)) : '—'}</div>
            {rate && (
              <button
                type="button"
                aria-label="مشاهده جزئیات امتیاز"
                aria-expanded={open}
                onClick={() => setOpen(value => !value)}
                className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-300 text-xs font-bold text-slate-500"
              >
                i
              </button>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500">میانگین امتیاز</div>
          {open && rate && (
            <div role="tooltip" className="absolute inset-x-2 top-full z-20 mt-2 space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-right shadow-lg">
              <div className="text-xs font-bold text-slate-800">جزئیات امتیاز</div>
              {RATE_SUBMETRICS.map(({ key, label }) => {
                const value = Number(rate[key]);
                return (
                  <div key={key} className="flex items-center justify-between gap-2 text-xs text-slate-600">
                    <span>{label}</span>
                    <strong className="text-slate-900">{Number.isFinite(value) ? toFaDigits(value.toFixed(1)) : '—'}</strong>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {waiting.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-bold text-slate-800">میانگین زمان انتظار اخیر</h2>
          <div className="space-y-2">
            {waiting.map((item, index) => (
              <WaitingRow key={`${item.center_id ?? index}`} item={item} />
            ))}
          </div>
        </section>
      )}
    </header>
  );
};
