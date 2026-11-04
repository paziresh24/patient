import moment from 'jalali-moment';
import { CalendarDays, SquarePen, Trash2 } from 'lucide-react';
import { memo } from 'react';
import { PanelRow } from '../../../components/ui';
import type { Vacation } from '../../../apis/vacation';
import { formatDateWithDay, formatTime, formatVacationDuration, isFullDayRange } from '../utils';

/** Same wording as nelson: «روز (تمام روز)», «روز — ساعت تا ساعت», ranges with «تا». */
const describe = (from: number, to: number): { main: string; duration: string } => {
  const sameDay = moment(from * 1000).isSame(moment(to * 1000), 'day');
  const fullDay = isFullDayRange(from, to);
  const duration = formatVacationDuration(from, to);

  if (sameDay) {
    return fullDay
      ? { main: `${formatDateWithDay(from)} (تمام روز)`, duration: '' }
      : { main: `${formatDateWithDay(from)} — ${formatTime(from)} تا ${formatTime(to)}`, duration };
  }
  if (fullDay) return { main: `${formatDateWithDay(from)} تا ${formatDateWithDay(to)}`, duration };
  return { main: `${formatDateWithDay(from)} ${formatTime(from)} تا ${formatDateWithDay(to)} ${formatTime(to)}`, duration };
};

const iconButton = 'flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-150 active:bg-black/[0.06]';

export const VacationList = memo(function VacationList({
  vacations,
  onEdit,
  onDelete,
}: {
  vacations: Vacation[];
  onEdit: (vacation: Vacation) => void;
  onDelete: (vacation: Vacation) => void;
}) {
  if (vacations.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-12 text-[#8a8a8a]">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gray-100">
          <CalendarDays size={28} strokeWidth={1.8} aria-hidden />
        </span>
        <p className="text-[14px]">هیچ تعطیلی ثبت نشده است</p>
      </div>
    );
  }
  return (
    <ul>
      {vacations.map((vacation, index) => {
        const { main, duration } = describe(vacation.from, vacation.to);
        return (
          <li key={`${vacation.from}-${vacation.to}-${index}`} className="border-t border-black/[0.06] first:border-t-0">
            <PanelRow
              icon={CalendarDays}
              title={main}
              subtitle={duration || undefined}
              end={
                <span className="-me-2 flex shrink-0 items-center">
                  <button type="button" aria-label="ویرایش" onClick={() => onEdit(vacation)} className={`${iconButton} text-primary`}>
                    <SquarePen size={19} strokeWidth={1.8} aria-hidden />
                  </button>
                  <button type="button" aria-label="حذف" onClick={() => onDelete(vacation)} className={`${iconButton} text-red-500`}>
                    <Trash2 size={19} strokeWidth={1.8} aria-hidden />
                  </button>
                </span>
              }
            />
          </li>
        );
      })}
    </ul>
  );
});
