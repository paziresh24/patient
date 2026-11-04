import classNames from '@/common/utils/classNames';
import { ChevronDown } from 'lucide-react';
import { Fragment, ReactNode, useEffect } from 'react';
import { TimeWheelField } from '../../../components/optionTimeWheel';
import { SheetSelect } from '../../../components/sheetSelect';
import { PanelPrimaryButton } from '../../../components/ui';
import { resolveTimeOption } from '../helpers';

export type SelectOption = { value: string; label: string };

/** Select as a field that opens a bottom sheet list. */
export const NativeSelect = ({
  value,
  options,
  onChange,
  label,
  className,
  selectClassName,
}: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  label: string;
  className?: string;
  selectClassName?: string;
}) => (
  <SheetSelect title={label} value={value} options={options} onChange={onChange} triggerClassName={classNames('relative inline-flex', className)}>
    {current => (
      <span
        className={classNames(
          'flex h-11 w-full min-w-0 items-center rounded-xl bg-gray-100 pe-3 ps-8 text-[15px] text-[#222]',
          selectClassName,
        )}
      >
        <span className="truncate">{current}</span>
        <ChevronDown aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a8a8a]" strokeWidth={1.8} />
      </span>
    )}
  </SheetSelect>
);

/** Time as a soft gray pill that opens nelson's wheel time sheet; a value that is not one of the options is snapped to the nearest one (and reported), as nelson's picker does. */
export const TimePill = ({ value, options, onChange, label }: { value: string; options: SelectOption[]; onChange: (value: string) => void; label: string }) => {
  const times = options.map(option => option.value);
  const resolved = resolveTimeOption(value || '00:00', times);
  const raw = value || '00:00';
  useEffect(() => {
    if (times.length > 0 && !times.includes(raw) && resolved !== raw) onChange(resolved);
    // only when the value or the allowed times change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, times.join()]);
  return <TimeWheelField label={label} value={resolved} options={times} onChange={onChange} />;
};

/** Telegram-style row: label right, value + chevron left, opens a bottom sheet list. */
export const SelectRow = ({ title, value, options, onChange, label }: { title: string; value: string; options: SelectOption[]; onChange: (value: string) => void; label: string }) => (
  <SheetSelect title={label} value={value} options={options} onChange={onChange} triggerClassName="block w-full">
    {current => (
      <span className="flex min-h-[56px] w-full items-center gap-3 px-4 py-3 transition-colors duration-150 active:bg-gray-50">
        <span className="shrink-0 text-[15px] font-medium text-[#222]">{title}</span>
        <span className="ms-auto flex min-w-0 items-center gap-1 text-[14px] text-[#767c86]">
          <span className="min-w-0 break-words text-end leading-6">{current}</span>
          <ChevronDown aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.8} />
        </span>
      </span>
    )}
  </SheetSelect>
);

/** Quiet text action (accent or red) that can be loading / disabled; the stacked secondary button of dialogs and sheets. */
export const TextAction = ({
  children,
  onClick,
  tone = 'primary',
  loading,
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  tone?: 'primary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled || loading}
    className={classNames(
      'flex min-h-[44px] w-full items-center justify-center rounded-xl px-3 py-2 text-center text-[14px] font-medium transition-colors duration-150 active:bg-black/[0.04] disabled:opacity-50',
      tone === 'danger' ? 'text-red-500' : 'text-primary',
    )}
  >
    {loading ? '…' : children}
  </button>
);

/** Skeleton shaped like a section row (circle + line), inside one white card. */
export const RowsSkeleton = ({ rows = 3 }: { rows?: number }) => (
  <div className="overflow-hidden rounded-2xl bg-white" aria-hidden>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex min-h-[56px] items-center gap-3 border-t border-black/[0.06] px-4 py-3 first:border-t-0">
        <span className="h-6 w-10 animate-pulse rounded-full bg-gray-100" />
        <span className="h-3.5 w-2/5 animate-pulse rounded-md bg-gray-100" />
      </div>
    ))}
  </div>
);

export type DialogAction = {
  label: string;
  /** small second line under the label (nelson's «ویرایش مدت زمان» + «(N دقیقه)») */
  sub?: string;
  onClick: () => void;
  tone?: 'primary' | 'plain' | 'danger';
  loading?: boolean;
  disabled?: boolean;
};

/** Small centered dialog (nelson's bootstrap modals: save gates, conflicts, info). */
export const ConfirmDialog = ({
  open,
  title,
  actions,
  onDismiss,
  inline,
  children,
}: {
  open: boolean;
  title: string;
  actions: DialogAction[];
  onDismiss?: () => void;
  /** actions side by side in one row (nelson's duration-mismatch footer) instead of stacked */
  inline?: boolean;
  children?: ReactNode;
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 px-5" onClick={onDismiss} role="presentation">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={event => event.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-sm flex-col rounded-2xl bg-white p-5 shadow-xl"
      >
        <h2 className="text-[18px] font-bold leading-7 text-[#222]">{title}</h2>
        {children && <div className="mt-2 min-h-0 flex-1 overflow-y-auto text-[14px] leading-7 text-[#767c86]">{children}</div>}
        <div className={classNames('mt-4 flex gap-1', inline ? 'flex-row items-stretch' : 'flex-col')}>
          {actions.map(action => {
            const content = action.sub ? (
              <span className="flex flex-col items-center leading-tight">
                <span>{action.label}</span>
                <span className="text-[11px] font-medium opacity-80">{action.sub}</span>
              </span>
            ) : (
              action.label
            );
            const button =
              action.tone === 'primary' ? (
                <PanelPrimaryButton loading={action.loading} disabled={action.disabled} onClick={action.onClick}>
                  {content}
                </PanelPrimaryButton>
              ) : (
                <TextAction tone={action.tone === 'danger' ? 'danger' : 'primary'} loading={action.loading} disabled={action.disabled} onClick={action.onClick}>
                  {content}
                </TextAction>
              );
            return inline ? (
              <div key={action.label} className="flex min-w-0 flex-1 flex-col justify-stretch">
                {button}
              </div>
            ) : (
              <Fragment key={action.label}>{button}</Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};
