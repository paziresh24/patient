import { Section } from './ui';
import classNames from '@/common/utils/classNames';
import moment from 'jalali-moment';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getMonthGridCells, jalaliWeekDaysShort } from '../utils/calendar';
import { dayStartTimestamp, getTodayStart, jalaliMonths, toPersianNumber } from '../utils/dates';

const navButton = 'flex h-11 w-11 items-center justify-center rounded-full text-primary active:bg-black/[0.06]';

/** Month grid date picker (Jalali) in a white settings card; marks holidays and Fridays. */
export const JalaliPicker = ({
  selectedDate,
  onSelect,
  holidayTitleByDay,
  minDate,
  markedDays,
}: {
  selectedDate: number | null;
  onSelect: (dayTs: number) => void;
  holidayTitleByDay?: ReadonlyMap<number, string>;
  minDate?: number;
  /** days that get a small dot (they have appointments) */
  markedDays?: ReadonlySet<number>;
}) => {
  const [view, setView] = useState(() => (selectedDate ? moment(selectedDate * 1000) : moment()));
  useEffect(() => {
    if (!selectedDate) return;
    const next = moment(selectedDate * 1000);
    setView(prev => (prev.isSame(next, 'jMonth') ? prev : next));
  }, [selectedDate]);

  const today = useMemo(() => getTodayStart(), []);
  const cells = useMemo(() => getMonthGridCells(view.jYear(), view.jMonth() + 1), [view]);

  return (
    <Section>
      <div className="select-none px-3 pb-3 pt-2" dir="rtl">
        <div className="mb-2 flex items-center justify-between gap-2">
          <button type="button" aria-label="ماه قبل" className={navButton} onClick={() => setView(m => m.clone().subtract(1, 'jMonth'))}>
            <ChevronRight size={20} strokeWidth={1.8} aria-hidden />
          </button>
          <p className="flex-1 text-center text-[15px] font-medium text-[#222]">
            {jalaliMonths[view.jMonth()]} {toPersianNumber(view.jYear())}
          </p>
          <button type="button" aria-label="ماه بعد" className={navButton} onClick={() => setView(m => m.clone().add(1, 'jMonth'))}>
            <ChevronLeft size={20} strokeWidth={1.8} aria-hidden />
          </button>
        </div>
        <div className="mb-1 grid grid-cols-7 text-center">
          {jalaliWeekDaysShort.map((label, index) => (
            <span key={label} className={classNames('py-1 text-[11.5px] font-medium', index === 6 ? 'text-red-500' : 'text-[#8a8a8a]')}>
              {label}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {cells.map((ts, index) => {
            if (ts === null) return <span key={`e${index}`} />;
            const disabled = minDate != null && ts < minDate;
            const holiday = holidayTitleByDay?.has(ts) || index % 7 === 6;
            const selected = selectedDate != null && dayStartTimestamp(selectedDate) === ts;
            return (
              <button
                key={ts}
                type="button"
                disabled={disabled}
                onClick={() => onSelect(ts)}
                title={holidayTitleByDay?.get(ts) || undefined}
                className={classNames(
                  'relative mx-auto flex h-10 w-10 items-center justify-center rounded-full text-[14.5px] transition-colors duration-150',
                  disabled && 'cursor-not-allowed text-[#c4c4c4] opacity-60',
                  !disabled && !selected && (holiday ? 'text-red-500' : 'text-[#222]'),
                  selected && 'bg-primary text-white',
                  !selected && ts === today && 'ring-1 ring-primary/50',
                )}
              >
                {toPersianNumber(moment(ts * 1000).jDate())}
                {markedDays?.has(ts) && !selected ? (
                  <span aria-hidden className="absolute bottom-1 h-1 w-1 rounded-full bg-primary" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </Section>
  );
};
