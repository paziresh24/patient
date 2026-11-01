import classNames from '@/common/utils/classNames';
import { ChevronDown, Info, type LucideIcon } from 'lucide-react';
import { ReactNode, useEffect, useRef } from 'react';
import { t } from '../../messages';
import type { PaymentStatus } from '../../types';
import { paymentChipClass } from '../../utils/payment';
import { PanelIcon } from '../../../../components/ui';
import { parseInsuranceTypeField } from '../../../../apis/myPatientsPrescription';
import { InsurerNameMark } from '../insurerMarks';
import { CopyButton } from '../ui';

/** nelson's detail row: label (right) … [icon] value … copy (left). Rows are separated by a hairline. */
export const InfoRow = ({
  icon,
  lead,
  label,
  value,
  mono = false,
  copyValue,
  copyHint,
  copySuccessMessage,
  end,
  onClick,
}: {
  icon?: LucideIcon;
  /** custom leading mark instead of a lucide icon (insurer badge) */
  lead?: ReactNode;
  label: string;
  value: ReactNode;
  /** numbers / codes read left to right */
  mono?: boolean;
  copyValue?: string;
  copyHint?: string;
  copySuccessMessage?: string;
  end?: ReactNode;
  onClick?: () => void;
}) => {
  const body = (
    <>
      <span className="w-[84px] shrink-0 text-[14px] text-[#767c86]">{label}</span>
      {lead ?? (icon ? <PanelIcon icon={icon} size="sm" /> : null)}
      <span className="min-w-0 flex-1 break-words text-[15px] font-medium leading-6 text-[#222]">{mono ? <bdi dir="ltr">{value}</bdi> : value}</span>
      {end ??
        (copyValue && copyHint ? <CopyButton value={copyValue} hint={copyHint} successMessage={copySuccessMessage} className="-me-2" /> : null)}
    </>
  );
  const cls = 'flex min-h-[52px] w-full items-center gap-3 border-t border-black/[0.06] px-4 py-2 text-start first:border-t-0';
  return onClick ? (
    <button type="button" onClick={onClick} className={classNames(cls, 'active:bg-gray-50')}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
};

export const PaymentBadge = ({ label, status }: { label: string; status?: PaymentStatus }) => (
  <span className={classNames('inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-medium leading-5', paymentChipClass(status))}>{label}</span>
);

export const PaymentInfoButton = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    onClick={event => {
      event.stopPropagation();
      onClick();
    }}
    aria-label={t('patient', 'paymentInfoAria')}
    className="flex h-11 w-11 items-center justify-center rounded-full text-[#8a8a8a] active:bg-black/[0.06]"
  >
    <Info size={19} strokeWidth={1.8} aria-hidden />
  </button>
);

/** Insurer mark from the insurer's name (تأمین اجتماعی / سلامت official marks), unknown = generic shield. */
export const InsurerMark = ({ name }: { name: string }) => <InsurerNameMark type={parseInsuranceTypeField(name)} />;

export const Chevron = ({ open }: { open: boolean }) => (
  <ChevronDown size={20} strokeWidth={1.8} className={classNames('text-[#8a8a8a] transition-transform', open && 'rotate-180')} aria-hidden />
);

/** nelson skeletons: insurance = 2 lines (md, sm), history = 3 lines (md, md, sm) */
export const SkeletonLines = ({ rows = 2 }: { rows?: number }) => (
  <div className="space-y-2.5 px-4 py-3.5" aria-hidden>
    {Array.from({ length: rows }, (_, index) => (
      <div key={index} className={classNames('h-4 animate-pulse rounded bg-gray-100', index === rows - 1 ? 'w-2/5' : 'w-3/5')} />
    ))}
  </div>
);

/**
 * nelson's PatientInfoCollapsible: a single summary line + chevron; the body mounts only while open
 * and scrolls itself into view when it opens.
 */
export const Collapsible = ({
  summary,
  open,
  onToggle,
  children,
}: {
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(open);
  useEffect(() => {
    const before = wasOpen.current;
    wasOpen.current = open;
    if (!open || before) return undefined;
    const frame = window.requestAnimationFrame(() => rootRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  return (
    <div ref={rootRef} className="scroll-mb-4">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2 text-start active:bg-gray-50"
      >
        <span className="min-w-0 flex-1 break-words text-[15px] font-medium leading-6 text-[#222]">{summary}</span>
        <Chevron open={open} />
      </button>
      {open ? <div>{children}</div> : null}
    </div>
  );
};
