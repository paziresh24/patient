import classNames from '@/common/utils/classNames';
import { Check } from 'lucide-react';
import { useMemo } from 'react';
import { t } from '../messages';
import type { AppointmentBook } from '../types';
import { toPersianNumber } from '../utils/dates';
import { CALENDAR_STATUS_KEYS, resolveCalendarStatusKey } from '../utils/status';
import type { CalendarStatusKey } from '../utils/status';
import type { CalendarStatusPalette } from '../utils/statusColors';
import { Row, Section, SubScreen } from './ui';

/** Status filter (nelson's popover as a sheet): one checkbox row per status with its count. */
export const FilterSheet = ({
  appointments,
  selected,
  nowSec,
  palettes,
  loading,
  onToggle,
  onClose,
}: {
  appointments: AppointmentBook[];
  selected: ReadonlySet<CalendarStatusKey>;
  nowSec: number;
  palettes: Record<CalendarStatusKey, CalendarStatusPalette>;
  loading: boolean;
  onToggle: (key: CalendarStatusKey) => void;
  onClose: () => void;
}) => {
  const counts = useMemo(() => {
    const result: Record<CalendarStatusKey, number> = { waiting: 0, arrived: 0, completed: 0, noshow: 0 };
    appointments.forEach(book => {
      result[resolveCalendarStatusKey(book, nowSec)] += 1;
    });
    return result;
  }, [appointments, nowSec]);

  return (
    <SubScreen title={t('listFilter', 'title')} onBack={onClose}>
      <Section footer={t('listFilter', 'hint')}>
        {CALENDAR_STATUS_KEYS.map(key => {
          const on = selected.has(key);
          // nelson: while a filter is active the unselected rows are dimmed
          const muted = selected.size > 0 && !on;
          return (
            <Row
              key={key}
              title={
                <span className={classNames('flex items-center gap-2.5', muted && 'opacity-50')}>
                  <span aria-hidden className="h-3 w-3 rounded-full" style={{ backgroundColor: palettes[key].border }} />
                  {t('calendarSidebar', `status_${key}` as 'status_waiting')}
                </span>
              }
              onClick={() => onToggle(key)}
              end={
                <span className="flex items-center gap-3">
                  <span className="text-[14px] tabular-nums text-[#767c86]">{loading ? '·' : toPersianNumber(counts[key])}</span>
                  <span
                    role="checkbox"
                    aria-checked={on}
                    className={classNames(
                      'flex h-[22px] w-[22px] items-center justify-center rounded-full border-[1.5px] transition-colors duration-150',
                      on ? 'border-primary bg-primary text-white' : 'border-[#c4c4c4] bg-white',
                    )}
                  >
                    {on ? <Check size={13} strokeWidth={3} aria-hidden /> : null}
                  </span>
                </span>
              }
            />
          );
        })}
      </Section>
    </SubScreen>
  );
};
