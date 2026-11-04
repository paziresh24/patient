import classNames from '@/common/utils/classNames';
import { RowSwitch } from '@/modules/doctorHome/components/profileSettings/chatSettingsUi';
import { CalendarDays, Copy, Plus, Trash2 } from 'lucide-react';
import { PanelIcon, PanelTextButton } from '../../../components/ui';
import { WorkhourDateException, dateExceptionRowKey, formatDateExceptionTimeRange, formatDateExceptionTitle } from '../dateExceptions';
import { EditableSlot, getDayName, getEndTimeOptions, getStartTimeOptions, slotDurationMinutes } from '../helpers';
import { toFaNumber } from '../jalali';
import { TimePill } from './controls';

export const countDaySlots = (slots: EditableSlot[], day: number, duration: number) =>
  slots.reduce((sum, slot) => {
    if (slot.day !== day) return sum;
    const span = slotDurationMinutes(slot.from, slot.to);
    return sum + (span > 0 ? Math.floor(span / duration) : 0);
  }, 0);

const timeOptions = (list: string[]) => list.map(time => ({ value: time, label: toFaNumber(time) }));

export interface DaySectionProps {
  day: number;
  /** slots of this day with their index in the full list */
  slots: { slot: EditableSlot; index: number }[];
  duration: number;
  on: boolean;
  total: number;
  overlapping: ReadonlySet<number>;
  exceptions: WorkhourDateException[];
  canManageExceptions: boolean;
  /** no office service: the calendar button is shown but disabled, as in nelson */
  exceptionDisabled?: boolean;
  deletingKeys: ReadonlySet<string>;
  onToggle: (on: boolean) => void;
  onUpdateSlot: (index: number, patch: Partial<EditableSlot>) => void;
  onRemoveSlot: (index: number) => void;
  onAddSlot: () => void;
  onCopy: () => void;
  onAddException: () => void;
  onDeleteException: (exception: WorkhourDateException) => void;
}

/** One weekday card, laid out like nelson's workhour row: switch + name + total badge + calendar button, slot rows, add/copy buttons. */
export const DaySection = ({
  day,
  slots,
  duration,
  on,
  total,
  overlapping,
  exceptions,
  canManageExceptions,
  exceptionDisabled,
  deletingKeys,
  onToggle,
  onUpdateSlot,
  onRemoveSlot,
  onAddSlot,
  onCopy,
  onAddException,
  onDeleteException,
}: DaySectionProps) => {
  const name = getDayName(day);
  const showExceptions = on && canManageExceptions && exceptions.length > 0;
  const showTotalWrap = on && (total > 0 || canManageExceptions);
  const isEmpty = slots.length === 0 && exceptions.length === 0;
  return (
    <section className="overflow-hidden rounded-2xl bg-white">
      <div className="flex min-h-[56px] items-center gap-3 px-4 py-3">
        <span className="flex min-w-0 flex-1 items-center gap-3">
          <RowSwitch checked={on} label={name} onChange={onToggle} />
          <span className={classNames('text-[15px] font-medium transition-colors duration-150', on ? 'text-[#222]' : 'text-[#8a8f98]')}>{name}</span>
        </span>
        {showTotalWrap && (
          <span className="flex items-center gap-1">
            {total > 0 && <span className="rounded-full bg-primary/5 px-2.5 py-0.5 text-[11.5px] font-medium text-primary">مجموع : {toFaNumber(total)} نوبت</span>}
            {canManageExceptions && (
              <button
                type="button"
                aria-label="ساعت خاص برای یک تاریخ"
                title="ساعت خاص برای یک تاریخ"
                disabled={exceptionDisabled}
                onClick={onAddException}
                className="flex h-11 w-11 items-center justify-center rounded-full text-primary transition-colors duration-150 active:bg-gray-100 disabled:opacity-45"
              >
                <CalendarDays className="h-5 w-5" strokeWidth={1.8} aria-hidden />
              </button>
            )}
          </span>
        )}
        {on && isEmpty && (
          <PanelTextButton icon={Plus} onClick={onAddSlot}>
            افزودن بازه
          </PanelTextButton>
        )}
      </div>
      {on && !isEmpty && (
        <div className="flex flex-col">
          {slots.map(({ slot, index }) => (
            <div key={index} className={classNames('border-t border-black/[0.06] px-4 py-3', overlapping.has(index) && 'bg-red-50/60')}>
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#767c86]">
                <span>از</span>
                <TimePill
                  label="از ساعت"
                  value={slot.from || '00:00'}
                  options={timeOptions(getStartTimeOptions(duration))}
                  onChange={from => onUpdateSlot(index, { from })}
                />
                <span>تا</span>
                <TimePill
                  label="تا ساعت"
                  value={slot.to || '00:00'}
                  options={timeOptions(getEndTimeOptions(slot.from, duration))}
                  onChange={to => onUpdateSlot(index, { to })}
                />
                <button
                  type="button"
                  aria-label="حذف این بازه"
                  title="حذف این بازه"
                  onClick={() => onRemoveSlot(index)}
                  className="ms-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-red-500 transition-colors duration-150 active:bg-red-50"
                >
                  <Trash2 className="h-5 w-5" strokeWidth={1.8} aria-hidden />
                </button>
              </div>
              {overlapping.has(index) && <p className="mt-1.5 text-[12px] leading-5 text-red-500">همپوشانی با بازهٔ دیگر — این بازه را حذف یا ویرایش کنید.</p>}
            </div>
          ))}
          {showExceptions &&
            exceptions.map(exception => {
              const key = dateExceptionRowKey(exception);
              const deleting = deletingKeys.has(key);
              return (
                <div key={key} className="flex min-h-[56px] items-center gap-3 border-t border-black/[0.06] py-2 pe-2 ps-4">
                  <PanelIcon icon={CalendarDays} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium leading-6 text-[#222] [overflow-wrap:anywhere]">{formatDateExceptionTitle(exception)}</span>
                    <span className="block text-[12.5px] leading-5 text-[#767c86]">{formatDateExceptionTimeRange(exception.from, exception.to)}</span>
                  </span>
                  {deleting ? (
                    <span className="m-3 h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[#b0b0b0] border-t-transparent" aria-label="در حال حذف" />
                  ) : (
                    <button
                      type="button"
                      aria-label="حذف ساعت خاص"
                      onClick={() => onDeleteException(exception)}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-red-500 transition-colors duration-150 active:bg-red-50"
                    >
                      <Trash2 className="h-5 w-5" strokeWidth={1.8} aria-hidden />
                    </button>
                  )}
                </div>
              );
            })}
          <div className="flex items-center border-t border-black/[0.06] px-2">
            <span className="flex min-w-0 flex-1 justify-center">
              <PanelTextButton icon={Plus} onClick={onAddSlot}>
                افزودن بازه
              </PanelTextButton>
            </span>
            {slots.length > 0 && (
              <span className="flex min-w-0 flex-1 justify-center">
                <PanelTextButton icon={Copy} onClick={onCopy}>
                  تکرار برای دیگر روزها
                </PanelTextButton>
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
