import { Wheel } from '@/common/components/settings/timeWheelSheet';
import { Check, ChevronDown, Undo2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { bsT } from '../messages';
import { toFaDigits } from '../utils';

/** «برگرد به پیش‌فرض»: shown only while the doctor's own value overrides the service default. */
export const ResetButton = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={bsT('chatLifecycle', 'resetField')}
    title={bsT('chatLifecycle', 'resetField')}
    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#8a8a8a] transition-colors duration-150 active:bg-black/[0.06]"
  >
    <Undo2 size={18} strokeWidth={1.8} aria-hidden />
  </button>
);

/** Nelson's wheel rows carry the unit: «۵ روز» / «۶ ساعت». */
const formatWheelValue = (unit: 'days' | 'hours', item: string | number) => bsT('chatLifecycle', unit === 'days' ? 'valueWithDays' : 'valueWithHours', { value: toFaDigits(item) });

const NumberSheet = ({ title, items, value, unit, onConfirm, onClose }: { title: string; items: number[]; value: number; unit: 'days' | 'hours'; onConfirm: (value: number) => void; onClose: () => void }) => {
  const [selected, setSelected] = useState(String(value));
  // Nelson locks the page scroll while the wheel sheet is open.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[2147483000] flex flex-col justify-end" role="presentation">
      <button type="button" aria-label={bsT('common', 'close')} onClick={onClose} className="absolute inset-0 animate-[wheelFade_200ms_ease-out] bg-black/35" />
      <div role="dialog" aria-label={title} className="relative animate-[wheelUp_280ms_ease-out] rounded-t-2xl bg-white pb-[max(8px,env(safe-area-inset-bottom))] shadow-[0_-8px_32px_rgba(0,0,0,0.15)]">
        <div className="grid grid-cols-[44px_1fr_44px] items-center gap-2 border-b border-black/[0.06] px-3.5 py-2.5" dir="ltr">
          <button type="button" aria-label={bsT('common', 'close')} onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-[#767c86] active:scale-95">
            <X className="h-4 w-4" strokeWidth={2} aria-hidden />
          </button>
          <span className="text-center text-[18px] font-bold text-[#222]" dir="rtl">
            {title}
          </span>
          <button
            type="button"
            aria-label={bsT('common', 'confirm')}
            onClick={() => {
              onConfirm(Number(selected));
              onClose();
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-white active:scale-95"
          >
            <Check className="h-4 w-4" strokeWidth={2} aria-hidden />
          </button>
        </div>
        <div className="flex items-center justify-center px-4 pb-3 pt-2" dir="ltr">
          <Wheel items={items.map(String)} value={selected} label={title} onChange={setSelected} format={item => formatWheelValue(unit, item)} />
        </div>
      </div>
    </div>,
    document.body,
  );
};

/** Nelson's number wheel: a select-like box that opens a wheel in a bottom sheet (✕ / ✓). */
export const WheelField = ({
  value,
  min,
  max,
  unit,
  onChange,
  onReset,
}: {
  value: number | null;
  min: number;
  max: number;
  unit: 'days' | 'hours';
  onChange: (value: number) => void;
  onReset?: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const title = bsT('chatLifecycle', unit === 'days' ? 'wheelTitleDays' : 'wheelTitleHours');
  const items = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const current = value == null ? min : Math.min(max, Math.max(min, value));
  return (
    <div className="flex items-center gap-1">
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="flex h-11 min-w-0 flex-1 items-center justify-between rounded-xl bg-gray-100 px-4 text-[15px] font-medium tabular-nums text-[#222] transition-colors duration-150 active:bg-gray-200">
        <span>{value == null ? bsT('chatLifecycle', 'summaryHoursFallback') : formatWheelValue(unit, current)}</span>
        <ChevronDown size={18} strokeWidth={1.8} className="text-[#8a8a8a]" aria-hidden />
      </button>
      {onReset && <ResetButton onClick={onReset} />}
      {open && <NumberSheet title={title} items={items} value={current} unit={unit} onConfirm={onChange} onClose={() => setOpen(false)} />}
    </div>
  );
};
