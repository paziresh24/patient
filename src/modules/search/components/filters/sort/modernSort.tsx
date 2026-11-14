import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import classNames from '@/common/utils/classNames';

export interface PillOption {
  label: string;
  value: string;
}

/** One compact «label: value ▾» pill with a small menu (desktop, only with ?filter_sheet_navid=1). */
const PillSelect = ({ label, options, value, onChange }: { label: string; options: PillOption[]; value?: string; onChange: (value: string) => void }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = options.find(o => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className={classNames(
          'h-[34px] ps-3 pe-2.5 rounded-xl border bg-white inline-flex items-center gap-1.5 text-sm whitespace-nowrap transition-colors',
          open ? 'border-primary' : 'border-slate-200 hover:border-slate-300',
        )}
      >
        <span className="text-slate-500">{label}</span>
        <span className="font-bold text-[#222]">{current?.label ?? '—'}</span>
        <ChevronDown size={15} strokeWidth={2.2} className={classNames('text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <ul role="listbox" className="absolute start-0 top-full z-30 mt-1.5 min-w-[11rem] overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-[0_8px_24px_rgba(16,24,40,0.12)]">
          {options.map(o => {
            const active = o.value === value;
            return (
              <li key={o.value} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (!active) onChange(o.value);
                  }}
                  className={classNames('flex w-full items-center justify-between gap-6 px-3 py-2 text-sm text-right transition-colors hover:bg-slate-50', active ? 'font-bold text-primary' : 'text-slate-800')}
                >
                  {o.label}
                  {active && <Check size={15} strokeWidth={2.4} aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export const ModernSort = ({
  sortOptions,
  sortValue,
  onSort,
  freeturnOptions,
  freeturnValue,
  onFreeturn,
}: {
  sortOptions: PillOption[];
  sortValue?: string;
  onSort: (v: string) => void;
  freeturnOptions: PillOption[];
  freeturnValue?: string;
  onFreeturn: (v: string) => void;
}) => (
  <div className="flex items-center gap-2" data-testid="modern-sort">
    <PillSelect label="مرتب‌سازی:" options={sortOptions} value={sortValue} onChange={onSort} />
    <PillSelect label="نزدیک‌ترین نوبت:" options={freeturnOptions} value={freeturnValue} onChange={onFreeturn} />
  </div>
);

export default ModernSort;
