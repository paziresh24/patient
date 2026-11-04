import { Wheel } from '@/common/components/settings/timeWheelSheet';
import classNames from '@/common/utils/classNames';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';

const toFa = (value: string) => value.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

interface OptionTimeWheelSheetProps {
  open: boolean;
  title: string;
  value: string;
  /** allowed times, «HH:MM» */
  options: string[];
  onChange: (value: string) => void;
  onClose: () => void;
}

/** nelson's workhour time sheet: ONE wheel listing every allowed time, applied on ✓. */
export const OptionTimeWheelSheet = (props: OptionTimeWheelSheetProps) => (props.open ? <WheelSheetBody {...props} /> : null);

// mounted only while open, so the wheel starts on the current value; like nelson's picker the choice is applied only on ✓ (✕ / backdrop discard it)
const WheelSheetBody = ({ title, value, options, onChange, onClose }: OptionTimeWheelSheetProps) => {
  const [picked, setPicked] = useState(() => {
    const [h = '00', m = '00'] = value.split(':');
    const wanted = `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
    return options.includes(wanted) ? wanted : options[0] ?? '00:00';
  });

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
              if (picked !== value) onChange(picked);
              onClose();
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white active:scale-95">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M5 12.5L9.5 17L19 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <div className="flex items-center justify-center px-4 pb-3 pt-2" dir="ltr">
          <Wheel items={options} value={picked} label={title} onChange={setPicked} />
        </div>
      </div>
    </div>,
    document.body,
  );
};

/** A time field that opens the wheel sheet; `className` styles the visible box. */
export const TimeWheelField = ({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  className?: string;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={label}
        onClick={() => setOpen(true)}
        className={classNames('inline-flex h-10 min-w-[84px] items-center justify-center rounded-lg bg-gray-100 px-3 text-[16px] font-medium tabular-nums text-[#222] transition-colors duration-150 active:bg-gray-200', className)}
      >
        <span>{toFa(value)}</span>
        <ChevronDown aria-hidden className="ms-1.5 h-4 w-4 text-[#8a8a8a]" strokeWidth={1.8} />
      </button>
      <OptionTimeWheelSheet open={open} title={label} value={value} options={options} onChange={onChange} onClose={() => setOpen(false)} />
    </>
  );
};
