import classNames from '@/common/utils/classNames';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { PanelIcon } from '../../../components/ui';
import { ReactNode } from 'react';

/** Nelson's section: icon + title + chevron row; the body expands in place with plain rows (no nested cards). */
export const AccordionCard = ({
  title,
  icon: Icon,
  open,
  onToggle,
  children,
}: {
  title: string;
  icon: LucideIcon;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) => (
  <section className="overflow-hidden rounded-2xl bg-white">
    <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-start transition-colors duration-150 active:bg-gray-50">
      <PanelIcon icon={Icon} />
      <span className="min-w-0 flex-1 break-words text-[15px] font-medium leading-6 text-[#222]">{title}</span>
      <ChevronDown size={20} strokeWidth={1.8} className={classNames('shrink-0 text-[#8a8a8a] transition-transform duration-150', open && 'rotate-180')} aria-hidden />
    </button>
    {open && <div className="flex flex-col divide-y divide-black/[0.06] border-t border-black/[0.06]">{children}</div>}
  </section>
);

/** A labelled field row inside an accordion body. */
export const Field = ({ label, hint, error, footer, children }: { label?: string; hint?: ReactNode; error?: string | null; footer?: ReactNode; children: ReactNode }) => (
  <div className="flex flex-col gap-2 px-4 py-3.5">
    {label && <span className="text-[15px] font-medium leading-6 text-[#222]">{label}</span>}
    {children}
    {error ? <p className="text-[12.5px] leading-5 text-red-500">{error}</p> : hint && <p className="text-[12.5px] leading-5 text-[#767c86]">{hint}</p>}
    {footer}
  </div>
);

export const Lead = ({ children }: { children: ReactNode }) => <p className="px-4 py-3.5 text-[13px] leading-6 text-[#767c86]">{children}</p>;

/** Soft gray pill that holds a borderless SettingsInput. */
export const Well = ({ children }: { children: ReactNode }) => <div className="overflow-hidden rounded-xl bg-gray-100 transition-shadow focus-within:ring-2 focus-within:ring-primary/30 [&_label]:min-h-[44px] [&_label]:after:hidden">{children}</div>;

/** Wrapper for the section's primary action button. */
export const ActionArea = ({ children }: { children: ReactNode }) => <div className="px-4 pb-4 pt-3.5">{children}</div>;
