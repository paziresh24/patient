import { useEffect, useRef, useState } from 'react';
import { BuildingIcon, FilterIcon, TickIcon, VideoIcon } from './icons';
import { MENU, MENU_ITEM } from './styles';
import { hasActiveMenuFilter } from '../utils/filters';
import { toFaDigits } from '../utils/format';
import type { ReviewFilters } from '../types';

const CHIP = 'flex-none min-h-[40px] rounded-full px-4 text-sm';
const chipClass = (on: boolean) => `${CHIP} ${on ? 'bg-[#e5edfe] font-bold text-primary' : 'bg-[#f8f9fa] text-[#6c757d]'}`;

interface FilterBarProps {
  filters: ReviewFilters;
  onChange: (next: ReviewFilters) => void;
  /** null while the reply lookups are still running. */
  unansweredCount: number | null;
}

export const FilterBar = ({ filters, onChange, unansweredCount }: FilterBarProps) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = hasActiveMenuFilter(filters);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => !ref.current?.contains(event.target as Node) && setOpen(false);
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const set = (patch: Partial<ReviewFilters>) => onChange({ ...filters, ...patch });
  const typeBtn = (on: boolean) =>
    `grid min-h-[40px] place-items-center rounded-full ${on ? 'bg-[#e5edfe] text-primary' : 'bg-transparent text-[#6c757d]'}`;
  const check = (label: string, on: boolean, toggle: () => void) => (
    <button type="button" role="menuitemcheckbox" aria-checked={on} onClick={toggle} className={`${MENU_ITEM} ${on ? 'font-bold text-primary' : 'text-[#2b2f33]'}`}>
      <span>{label}</span>
      <span className={on ? 'opacity-100' : 'opacity-0'}>
        <TickIcon />
      </span>
    </button>
  );

  return (
    <div className="relative flex items-center gap-2" ref={ref}>
      <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none]" role="toolbar" aria-label="فیلتر نظرات">
        <button type="button" aria-pressed={filters.answer === 'all'} onClick={() => set({ answer: 'all' })} className={chipClass(filters.answer === 'all')}>
          همه
        </button>
        <button type="button" aria-pressed={filters.answer === 'unanswered'} onClick={() => set({ answer: 'unanswered' })} className={chipClass(filters.answer === 'unanswered')}>
          بدون پاسخ{unansweredCount != null ? ` (${toFaDigits(unansweredCount)})` : ''}
        </button>
      </div>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="فیلترهای بیشتر"
        data-active={active || undefined}
        onClick={() => setOpen(value => !value)}
        className={`relative grid h-10 w-10 flex-none place-items-center rounded-full ${active || open ? 'bg-[#eff4ff] text-primary' : 'bg-[#f8f9fa] text-[#6c757d]'}`}
      >
        <FilterIcon />
        {active && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-primary" aria-hidden />}
      </button>
      {open && (
        <div role="menu" className={`${MENU} left-0 top-full mt-2 min-w-[12rem]`}>
          <div className="mb-1 grid grid-cols-2 gap-1 rounded-full bg-[#f8f9fa] p-1" role="group" aria-label="نوع مرکز">
            <button type="button" aria-pressed={filters.online} aria-label="ویزیت آنلاین" title="ویزیت آنلاین" onClick={() => set({ online: !filters.online })} className={typeBtn(filters.online)}>
              <VideoIcon size={22} />
            </button>
            <button type="button" aria-pressed={filters.inPerson} aria-label="حضوری" title="حضوری" onClick={() => set({ inPerson: !filters.inPerson })} className={typeBtn(filters.inPerson)}>
              <BuildingIcon size={22} />
            </button>
          </div>
          {check('امتیاز پایین', filters.lowRating, () => set({ lowRating: !filters.lowRating }))}
          {check('دارای متن', filters.withText, () => set({ withText: !filters.withText }))}
        </div>
      )}
    </div>
  );
};
