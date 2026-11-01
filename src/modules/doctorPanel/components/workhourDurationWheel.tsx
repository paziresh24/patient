import { Wheel } from '@/common/components/settings/timeWheelSheet';
import classNames from '@/common/utils/classNames';
import { ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

const toFa = (value: string | number) => String(value).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

/** One-wheel «مدت ویزیت دلخواه» sheet (minutes) with ✕ / ✓ like nelson's duration wheel; mounted only while open. */
const DurationWheelBody = ({ title, value, options, onConfirm, onClose }: { title: string; value: number; options: number[]; onConfirm: (value: number) => void; onClose: () => void }) => {
  const items = useMemo(() => options.map(String), [options]);
  const [picked, setPicked] = useState(items.includes(String(value)) ? String(value) : items[0]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[2147483000] flex flex-col justify-end" role="presentation">
      <button type="button" aria-label="بستن" onClick={onClose} className="absolute inset-0 animate-[wheelFade_200ms_ease-out] bg-black/35" />
      <div role="dialog" aria-label={title} className="relative animate-[wheelUp_280ms_ease-out] rounded-t-[20px] bg-white pb-[max(8px,env(safe-area-inset-bottom))] shadow-[0_-8px_32px_rgba(0,0,0,0.15)]">
        <div className="grid grid-cols-[32px_1fr_32px] items-center gap-2 border-b border-[#ebebef] px-3.5 py-2.5" dir="ltr">
          <button type="button" aria-label="بستن" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f2f2f7] text-[#86868b] active:scale-95">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M6 6L18 18M18 6L6 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </button>
          <span className="text-center text-[15px] font-semibold text-[#1d1d1f]" dir="rtl">
            {title}
          </span>
          <button
            type="button"
            aria-label="تأیید"
            onClick={() => {
              onConfirm(Number(picked));
              onClose();
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white active:scale-95"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M5 12.5L9.5 17L19 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <div className="flex items-center justify-center gap-2 px-4 pb-3 pt-2" dir="ltr">
          <Wheel items={items} value={picked} label="دقیقه" onChange={setPicked} />
          <span className="pb-0.5 text-[15px] font-semibold text-[#1d1d1f]" dir="rtl">
            دقیقه
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
};

/** Chip-shaped field showing «N دقیقه ▾» that opens the duration wheel sheet. */
export const DurationWheelField = ({ title, value, options, onChange, active, className }: { title: string; value: number; options: number[]; onChange: (value: number) => void; active?: boolean; className?: string }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={classNames('flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-medium transition-colors duration-150', active ? 'bg-primary text-white' : 'bg-gray-100 text-[#222] active:bg-gray-200', className)}
      >
        <span>{toFa(value)} دقیقه</span>
        <ChevronDown aria-hidden className="h-4 w-4" strokeWidth={1.8} />
      </button>
      {open && <DurationWheelBody title={title} value={value} options={options} onConfirm={onChange} onClose={() => setOpen(false)} />}
    </>
  );
};
