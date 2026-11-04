import classNames from '@/common/utils/classNames';
import moment from 'jalali-moment';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import { JALALI_MONTHS, JALALI_WEEK_DAYS, momentDayToJalaliIndex, toFaNumber } from '../utils';

interface JalaliCalendarProps {
  selectedDate: number | null;
  selectedDateRange?: { from: number; to: number } | null;
  onDateSelect: (timestamp: number) => void;
  onDateRangeSelect?: (range: { from: number; to: number }) => void;
  onRangeStartChange?: (timestamp: number | null) => void;
  /** day-start unix -> holiday title */
  holidayTitleByDay?: ReadonlyMap<number, string>;
  minDate?: number;
  allowRangeSelection?: boolean;
  /** nelson's «امروز» button under the calendar */
  showTodayButton?: boolean;
  /** rendered between the day grid and the «امروز» button (nelson's hint / summary / holiday box) */
  extra?: ReactNode;
}

const dayStartOf = (timestamp: number) => Math.floor(moment(timestamp * 1000).startOf('day').valueOf() / 1000);

export const JalaliCalendar = ({
  selectedDate,
  selectedDateRange,
  onDateSelect,
  onDateRangeSelect,
  onRangeStartChange,
  holidayTitleByDay,
  minDate,
  allowRangeSelection = false,
  showTodayButton = false,
  extra,
}: JalaliCalendarProps) => {
  const [viewMonth, setViewMonth] = useState(() => (selectedDate ? moment(selectedDate * 1000) : moment()));
  const [rangeStart, setRangeStart] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);

  useEffect(() => {
    if (!selectedDate) return;
    const next = moment(selectedDate * 1000);
    setViewMonth(prev => (prev.isSame(next, 'jMonth') ? prev : next));
  }, [selectedDate]);

  const todayStart = useMemo(() => dayStartOf(Math.floor(Date.now() / 1000)), []);

  const cells = useMemo(() => {
    const monthStart = viewMonth.clone().startOf('jMonth');
    const daysInMonth = viewMonth.jDaysInMonth();
    const result: Array<number | null> = [];
    for (let i = 0; i < momentDayToJalaliIndex(monthStart.day()); i++) result.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      result.push(Math.floor(monthStart.clone().jDate(day).startOf('day').valueOf() / 1000));
    }
    return result;
  }, [viewMonth]);

  const isDisabled = (ts: number) => minDate != null && ts < minDate;
  const isHoliday = (ts: number) => holidayTitleByDay?.has(ts) || moment(ts * 1000).day() === 5;

  const rangeEdges = (): { from: number; to: number } | null => {
    if (!allowRangeSelection) return null;
    if (rangeStart != null) {
      if (hovered == null) return { from: rangeStart, to: rangeStart };
      return { from: Math.min(rangeStart, hovered), to: Math.max(rangeStart, hovered) };
    }
    if (selectedDateRange) return { from: dayStartOf(selectedDateRange.from), to: dayStartOf(selectedDateRange.to) };
    return null;
  };
  const edges = rangeEdges();

  const handleClick = (ts: number) => {
    if (isDisabled(ts)) return;
    if (allowRangeSelection && onDateRangeSelect) {
      if (rangeStart == null) {
        setRangeStart(ts);
        onRangeStartChange?.(ts);
        return;
      }
      onDateRangeSelect({ from: Math.min(rangeStart, ts), to: Math.max(rangeStart, ts) });
      setRangeStart(null);
      setHovered(null);
      onRangeStartChange?.(null);
      return;
    }
    onDateSelect(ts);
  };

  const goToday = () => {
    if (isDisabled(todayStart)) return;
    setRangeStart(null);
    setHovered(null);
    onRangeStartChange?.(null);
    setViewMonth(moment());
    onDateSelect(todayStart);
  };

  const monthLabel = `${JALALI_MONTHS[viewMonth.jMonth()]} ${toFaNumber(viewMonth.jYear())}`;
  const navButton = 'flex h-11 w-11 items-center justify-center rounded-full text-[#8a8a8a] active:bg-black/[0.06]';

  return (
    <div className="select-none px-2 pb-3 pt-2" dir="rtl">
      <div className="mb-2 flex items-center justify-between gap-2">
        <button type="button" aria-label="ماه قبل" className={navButton} onClick={() => setViewMonth(m => m.clone().subtract(1, 'jMonth'))}>
          <ChevronRight className="h-5 w-5" strokeWidth={1.8} aria-hidden />
        </button>
        <p className="flex-1 text-center text-[15px] font-medium text-[#222]">{monthLabel}</p>
        <button type="button" aria-label="ماه بعد" className={navButton} onClick={() => setViewMonth(m => m.clone().add(1, 'jMonth'))}>
          <ChevronLeft className="h-5 w-5" strokeWidth={1.8} aria-hidden />
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7 text-center">
        {JALALI_WEEK_DAYS.map((label, index) => (
          <span key={label} className={classNames('py-1 text-[11px] font-medium', index === 6 ? 'text-red-400' : 'text-[#8a8a8a]')}>
            {label}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((ts, index) => {
          if (ts === null) return <span key={`e${index}`} />;
          const disabled = isDisabled(ts);
          const holiday = isHoliday(ts);
          const isEdge = edges != null && (ts === edges.from || ts === edges.to);
          const isMiddle = edges != null && ts > edges.from && ts < edges.to;
          const isSingle =
            !edges && selectedDate != null && dayStartOf(selectedDate) === ts && !(allowRangeSelection && selectedDateRange);
          const selected = isEdge || isSingle;
          const hasSpan = edges != null && edges.from !== edges.to;
          // the soft band runs behind the days; RTL: «from» is on the right (start side)
          const band = hasSpan && (isMiddle ? 'bg-primary/10' : ts === edges!.from ? 'rounded-s-full bg-primary/10' : ts === edges!.to ? 'rounded-e-full bg-primary/10' : '');
          return (
            <div key={ts} className={classNames('flex h-11 items-center justify-center', band)}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => handleClick(ts)}
                onMouseEnter={() => allowRangeSelection && rangeStart != null && !disabled && setHovered(ts)}
                onMouseLeave={() => setHovered(null)}
                title={holidayTitleByDay?.get(ts) || undefined}
                className={classNames(
                  'flex h-10 w-10 items-center justify-center rounded-full text-[14px] transition-colors duration-150',
                  disabled && 'cursor-not-allowed text-[#c4c4c4]',
                  !disabled && !selected && (holiday ? 'text-red-500' : 'text-[#222]'),
                  selected && 'bg-primary font-medium text-white',
                  !selected && ts === todayStart && 'ring-1 ring-primary',
                )}
              >
                {toFaNumber(moment(ts * 1000).jDate())}
              </button>
            </div>
          );
        })}
      </div>

      {extra}

      {showTodayButton && (
        <div className="mt-2 flex justify-center">
          <button type="button" onClick={goToday} className="h-9 rounded-full bg-gray-100 px-5 text-[13px] font-medium text-primary transition-colors duration-150 active:bg-gray-200">
            امروز
          </button>
        </div>
      )}
    </div>
  );
};

export default JalaliCalendar;
