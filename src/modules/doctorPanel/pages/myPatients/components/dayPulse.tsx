import { Section } from './ui';
import classNames from '@/common/utils/classNames';
import { ChevronLeft } from 'lucide-react';
import { memo, useMemo } from 'react';
import { t, tf } from '../messages';
import type { AppointmentBook } from '../types';
import { formatClock, toPersianNumber } from '../utils/dates';
import { countDayPulseStatuses, DAY_PULSE_STATUS_CHIPS, findDayPulseFocus, findFirstUnpaidBook } from '../utils/dayPulse';
import { formatBookDisplayName } from '../utils/patient';
import type { CalendarStatusKey } from '../utils/status';

/** «نبض روز»: total, who needs the doctor now / next / overdue, quick status chips and the first unpaid booking. */
export const DayPulse = memo(function DayPulse({
  appointments,
  nowSec,
  selected,
  loading,
  onToggleStatus,
  onJumpToBook,
}: {
  appointments: AppointmentBook[];
  nowSec: number;
  selected: ReadonlySet<CalendarStatusKey>;
  loading: boolean;
  onToggleStatus: (key: CalendarStatusKey) => void;
  onJumpToBook: (bookId: string) => void;
}) {
  const counts = useMemo(() => countDayPulseStatuses(appointments, nowSec), [appointments, nowSec]);
  const focus = useMemo(() => findDayPulseFocus(appointments, nowSec), [appointments, nowSec]);
  const unpaid = useMemo(() => findFirstUnpaidBook(appointments), [appointments]);

  if (!loading && appointments.length === 0) return null;

  const focusName = focus ? formatBookDisplayName(focus.book) : '';
  const focusTime = focus ? formatClock(focus.book.from) : '';
  const kindLabel = focus?.kind === 'now' ? t('dayPulse', 'kindNow') : focus?.kind === 'overdue' ? t('dayPulse', 'kindOverdue') : t('dayPulse', 'kindNext');

  return (
    <Section>
      <section aria-label={t('dayPulse', 'aria')} className="flex flex-col gap-2.5 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <p className="shrink-0 text-[15px] font-medium text-[#222]">
            {loading ? '···' : toPersianNumber(counts.total)} <span className="text-[13px] font-normal text-[#767c86]">{t('today', 'appointmentUnit')}</span>
          </p>
          {focus && !loading ? (
            <button
              type="button"
              onClick={() => onJumpToBook(String(focus.book.id))}
              aria-label={tf('dayPulse', 'focusAria', { kind: kindLabel, name: focusName, time: focusTime })}
              className={classNames(
                'flex min-h-[32px] min-w-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] active:opacity-70',
                focus.kind === 'overdue' ? 'bg-red-50 text-red-700' : focus.kind === 'now' ? 'bg-primary/10 text-primary' : 'bg-amber-50 text-amber-700',
              )}
            >
              <span className="shrink-0 font-medium">{kindLabel}</span>
              <span className="min-w-0 truncate">{focusName}</span>
              <span className="shrink-0 tabular-nums">{focusTime}</span>
              <ChevronLeft size={14} strokeWidth={1.8} className="shrink-0" aria-hidden />
            </button>
          ) : !loading ? (
            <p className="text-[12.5px] text-[#767c86]">{t('dayPulse', 'allDone')}</p>
          ) : (
            <span className="h-7 w-40 animate-pulse rounded-full bg-gray-100" aria-hidden />
          )}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('dayPulse', 'filtersAria')}>
          {DAY_PULSE_STATUS_CHIPS.map(key => {
            const active = selected.has(key);
            const count = counts[key];
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                disabled={loading || count === 0}
                onClick={() => onToggleStatus(key)}
                className={classNames(
                  'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-colors duration-150 disabled:opacity-40',
                  active ? 'bg-primary text-white' : 'bg-gray-100 text-[#222]',
                )}
              >
                <span className="tabular-nums">{toPersianNumber(count)}</span>
                {t('calendarSidebar', `status_${key}` as 'status_waiting')}
              </button>
            );
          })}
          <button
            type="button"
            disabled={loading || !unpaid}
            onClick={() => unpaid && onJumpToBook(String(unpaid.id))}
            aria-label={tf('dayPulse', 'unpaidAria', { count: toPersianNumber(counts.unpaid) })}
            className={classNames(
              'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-colors duration-150 disabled:opacity-40',
              'bg-gray-100 text-[#222]',
            )}
          >
            <span className="tabular-nums">{toPersianNumber(counts.unpaid)}</span>
            {t('today', 'unpaid')}
          </button>
        </div>
      </section>
    </Section>
  );
});
