import classNames from '@/common/utils/classNames';
import { DsDrawer } from '@/modules/doctorHome/components/DsDrawer';
import { Check } from 'lucide-react';
import { ReactNode, useEffect, useRef, useState } from 'react';

export type SheetSelectOption = { value: string; label: string; /** optional second line under the label */ meta?: string };

interface SheetSelectProps {
  title: string;
  value: string;
  options: SheetSelectOption[];
  onChange: (value: string) => void;
  /** the tappable element; receives the label of the current value */
  children: (currentLabel: string) => ReactNode;
  triggerClassName?: string;
}

/** A select that always opens a bottom sheet with a radio list (phones and desktop alike). */
export const SheetSelect = ({ title, value, options, onChange, children, triggerClassName }: SheetSelectProps) => {
  const [open, setOpen] = useState(false);
  const activeRef = useRef<HTMLButtonElement>(null);
  const list = options.some(option => option.value === value) ? options : [{ value, label: value }, ...options];
  const currentLabel = list.find(option => option.value === value)?.label ?? value;

  useEffect(() => {
    if (open) setTimeout(() => activeRef.current?.scrollIntoView({ block: 'center' }), 280);
  }, [open]);

  return (
    <>
      <button type="button" aria-label={title} onClick={() => setOpen(true)} className={classNames('text-start', triggerClassName)}>
        {children(currentLabel)}
      </button>
      <DsDrawer open={open} onOpenChange={setOpen} title={title} level={2}>
        <div className="px-4 pb-4" dir="rtl">
          <h2 className="pb-3 pt-1 text-[18px] font-bold text-[#222]">{title}</h2>
          <ul className="max-h-[60vh] overflow-y-auto">
            {list.map(option => {
              const active = option.value === value;
              return (
                <li key={option.value} className="border-b border-black/[0.06] last:border-0">
                  <button
                    ref={active ? activeRef : undefined}
                    type="button"
                    onClick={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                    className="flex min-h-[48px] w-full items-center justify-between gap-3 py-3 text-start transition-colors duration-150 active:bg-gray-50"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className={classNames('text-[15px]', active ? 'font-semibold text-primary' : 'text-[#222]')}>{option.label}</span>
                      {option.meta ? <span className="text-[12px] leading-5 text-[#767c86]">{option.meta}</span> : null}
                    </span>
                    {active ? <Check size={20} className="shrink-0 text-primary" aria-hidden /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </DsDrawer>
    </>
  );
};
