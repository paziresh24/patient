import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { memo } from 'react';
import { t, tf } from '../messages';
import { useMyPatients } from '../myPatientsContext';
import { formatJalaliDay, toPersianNumber } from '../utils/dates';
import classNames from '@/common/utils/classNames';

const DAY = 86400;

/** «امروز، ۳ آبان» / «۳ آبان» (nelson's compact label). */
const compactLabel = (ts: number, isToday: boolean): string => {
  const [day, month] = formatJalaliDay(ts).split(' ');
  return isToday ? tf('dateNav', 'todayWithDate', { day, month }) : `${day} ${month}`;
};

/** List mode only: prev/next day around the tappable date (calendar icon opens the month picker). */
export const DateNavCard = memo(function DateNavCard() {
  const { selectedDate, setSelectedDate, isViewingToday, holidayTitleByDay, openScreen, loadingBooks, centersReady } = useMyPatients();
  const loading = !centersReady || loadingBooks;
  const holidayTitle = holidayTitleByDay.get(selectedDate);
  const isHoliday = holidayTitleByDay.has(selectedDate);

  const arrow =
    'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-primary transition-colors duration-150 active:bg-gray-200 disabled:opacity-50';
  return (
    <div className="flex items-center gap-1 rounded-2xl bg-white px-3 py-2.5">
      <button
        type="button"
        aria-label={t('dateNav', 'prevDay')}
        disabled={loading}
        onClick={() => setSelectedDate(selectedDate - DAY)}
        className={arrow}
      >
        <ChevronRight size={20} strokeWidth={1.8} aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => openScreen('date')}
        disabled={loading}
        aria-busy={loading}
        aria-label={t('dateNav', 'monthCalendar')}
        className="flex min-w-0 flex-1 flex-col items-center justify-center min-h-[44px] rounded-xl py-0.5 transition-colors duration-150 active:bg-gray-50"
      >
        <span className="flex items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/5 text-primary" aria-hidden>
            <CalendarDays size={18} strokeWidth={1.8} />
          </span>
          <span className={classNames('truncate text-[15px] font-medium leading-6', isHoliday ? 'text-red-500' : 'text-[#222]')}>
            {toPersianNumber(compactLabel(selectedDate, isViewingToday))}
          </span>
        </span>
        {isHoliday && holidayTitle ? <span className="truncate text-[12px] leading-5 text-red-500">{holidayTitle}</span> : null}
      </button>
      <button
        type="button"
        aria-label={t('dateNav', 'nextDay')}
        disabled={loading}
        onClick={() => setSelectedDate(selectedDate + DAY)}
        className={arrow}
      >
        <ChevronLeft size={20} strokeWidth={1.8} aria-hidden />
      </button>
    </div>
  );
});
