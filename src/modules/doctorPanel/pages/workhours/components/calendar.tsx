import classNames from '@/common/utils/classNames';
import moment from 'jalali-moment';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { JALALI_MONTHS, JALALI_WEEK_DAYS, momentDayToJalaliIndex, toFaNumber } from '../jalali';

const dayStartOf = (timestamp: number) => Math.floor(moment(timestamp * 1000).startOf('day').valueOf() / 1000);

/** Official holidays (API rows with a unix or Jalali date) -> day-start unix mapped to the holiday title, like nelson's national holidays map. */
export const buildHolidayTitleByDay = (holidays: ReadonlyArray<{ date: string | number; title?: string }>): Map<number, string> => {
  const map = new Map<number, string>();
  holidays.forEach(holiday => {
    let ts: number;
    if (typeof holiday.date === 'number') ts = holiday.date;
    else {
      const parsed = parseInt(holiday.date, 10);
      if (!Number.isNaN(parsed)) ts = parsed;
      else {
        const m = moment(holiday.date, 'jYYYY/jMM/jDD');
        if (!m.isValid()) return;
        ts = Math.floor(m.valueOf() / 1000);
      }
    }
    const day = dayStartOf(ts);
    if (!map.has(day)) map.set(day, typeof holiday.title === 'string' ? holiday.title.trim() : '');
  });
  return map;
};

interface JalaliCalendarProps {
  /** selected range (a single day has from === to) */
  value: { from: number; to: number } | null;
  /** first tap of a range, waiting for the end tap */
  rangeStart?: number | null;
  allowRange?: boolean;
  minDate?: number;
  /** day-start unix of days that already have a special-hours record */
  markedDays?: ReadonlySet<number>;
  /** day-start unix of official holidays (shown red like Fridays) */
  holidays?: ReadonlyMap<number, string>;
  /** Jalali weekday column (0 = شنبه) tinted like nelson's «روز X» focus */
  highlightWeekdayIndex?: number;
  onSelect: (range: { from: number; to: number }) => void;
  onRangeStartChange?: (timestamp: number | null) => void;
}

/** Jalali month grid; with `allowRange` the first tap starts a range and the second ends it (same day twice = one day). */
export const JalaliCalendar = memo(({ value, rangeStart = null, allowRange = false, minDate, markedDays, holidays, highlightWeekdayIndex, onSelect, onRangeStartChange }: JalaliCalendarProps) => {
  const [viewMonth, setViewMonth] = useState(() => moment((value?.from ?? Date.now() / 1000) * 1000));
  const todayStart = useMemo(() => dayStartOf(Math.floor(Date.now() / 1000)), []);

  const cells = useMemo(() => {
    const monthStart = viewMonth.clone().startOf('jMonth');
    const result: Array<number | null> = [];
    for (let i = 0; i < momentDayToJalaliIndex(monthStart.day()); i += 1) result.push(null);
    for (let day = 1; day <= viewMonth.jDaysInMonth(); day += 1) {
      result.push(Math.floor(monthStart.clone().jDate(day).startOf('day').valueOf() / 1000));
    }
    return result;
  }, [viewMonth]);

  const edges = rangeStart != null ? { from: rangeStart, to: rangeStart } : value ? { from: dayStartOf(value.from), to: dayStartOf(value.to) } : null;

  const handleClick = (ts: number) => {
    if (minDate != null && ts < minDate) return;
    if (!allowRange) {
      onSelect({ from: ts, to: ts });
      return;
    }
    if (rangeStart == null) {
      onRangeStartChange?.(ts);
      return;
    }
    onSelect({ from: Math.min(rangeStart, ts), to: Math.max(rangeStart, ts) });
    onRangeStartChange?.(null);
  };

  const navButton = 'flex h-11 w-11 items-center justify-center rounded-full text-[#8a8a8a] active:bg-black/[0.06]';

  return (
    <div className="select-none px-2 pb-3 pt-2" dir="rtl">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button type="button" aria-label="ماه قبل" className={navButton} onClick={() => setViewMonth(m => m.clone().subtract(1, 'jMonth'))}>
          <ChevronRight className="h-5 w-5" strokeWidth={1.8} aria-hidden />
        </button>
        <p className="flex-1 text-center text-[15px] font-medium text-[#222]">
          {JALALI_MONTHS[viewMonth.jMonth()]} {toFaNumber(viewMonth.jYear())}
        </p>
        <button type="button" aria-label="ماه بعد" className={navButton} onClick={() => setViewMonth(m => m.clone().add(1, 'jMonth'))}>
          <ChevronLeft className="h-5 w-5" strokeWidth={1.8} aria-hidden />
        </button>
      </div>
      <div className="mb-1 grid grid-cols-7 text-center">
        {JALALI_WEEK_DAYS.map((label, index) => (
          <span key={label} className={classNames('py-1 text-[11px] font-medium', index === 6 ? 'text-red-500' : 'text-[#8a8a8a]', index === highlightWeekdayIndex && 'rounded-t-lg bg-primary/10 font-semibold !text-primary')}>
            {label}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((ts, index) => {
          if (ts === null) return <span key={`e${index}`} />;
          const disabled = minDate != null && ts < minDate;
          const selected = edges != null && (ts === edges.from || ts === edges.to);
          const middle = edges != null && ts > edges.from && ts < edges.to;
          const friday = moment(ts * 1000).day() === 5 || !!holidays?.has(ts);
          const dimmed = highlightWeekdayIndex != null && momentDayToJalaliIndex(moment(ts * 1000).day()) !== highlightWeekdayIndex;
          return (
            <button
              key={ts}
              type="button"
              disabled={disabled}
              onClick={() => handleClick(ts)}
              className={classNames(
                'relative mx-auto flex h-10 w-10 items-center justify-center rounded-full text-[14px] transition-colors duration-150',
                disabled && 'text-[#c4c4c4]',
                !disabled && !selected && dimmed && 'opacity-60',
                !disabled && !selected && (friday ? 'text-red-500' : 'text-[#222]'),
                middle && 'rounded-none bg-primary/10',
                selected && 'bg-primary text-white',
                !selected && !middle && ts === todayStart && 'ring-1 ring-primary/40',
                !selected && !middle && highlightWeekdayIndex != null && momentDayToJalaliIndex(moment(ts * 1000).day()) === highlightWeekdayIndex && 'bg-primary/5',
              )}
            >
              {toFaNumber(moment(ts * 1000).jDate())}
              {markedDays?.has(ts) && (
                <span aria-hidden className={classNames('absolute bottom-1 h-1 w-1 rounded-full', selected ? 'bg-white' : 'bg-primary')} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
});
JalaliCalendar.displayName = 'JalaliCalendar';
