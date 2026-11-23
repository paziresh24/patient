import classNames from '@/common/utils/classNames';
import { DsDrawer } from '@/modules/doctorHome/components/DsDrawer';
import type { LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';

export interface SheetAction {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
}

/** A vaul action sheet (DsDrawer) — every «…» menu and confirm on the reviews page uses it, like doctor home. */
export const ActionSheet = ({
  open,
  onOpenChange,
  title,
  actions,
  nested,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  actions?: SheetAction[];
  /** The reviews page itself sits in a doctor-home sheet. */
  nested?: boolean;
  children?: ReactNode;
}) => (
  <DsDrawer open={open} onOpenChange={onOpenChange} title={title} nested={nested} level={nested ? 1 : 0}>
    <p className="px-5 text-[17px] font-bold text-slate-900">{title}</p>
    {actions && (
      <ul className="mt-1 px-5 pb-2">
        {actions.map(({ label, icon: Icon, onSelect, danger }, index) => (
          <li key={label}>
            <button
              type="button"
              onClick={onSelect}
              className={classNames(
                'flex w-full items-center gap-3 py-3.5 text-right',
                index < actions.length - 1 && 'border-b border-slate-100',
              )}
            >
              <span
                className={classNames(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                  danger ? 'bg-red-50 text-red-600' : 'bg-primary/5 text-primary',
                )}
              >
                <Icon size={18} aria-hidden />
              </span>
              <span className={classNames('flex-1 text-[15px] font-medium', danger ? 'text-red-600' : 'text-slate-800')}>{label}</span>
            </button>
          </li>
        ))}
      </ul>
    )}
    {children && <div className="px-5 pb-2">{children}</div>}
  </DsDrawer>
);
