import Skeleton from '@/common/components/atom/skeleton';
import Modal from '@/common/components/atom/modal';
import { SETTINGS_PAGE_BG, SettingsBarActionHost } from '@/common/components/settings/settingsList';
import classNames from '@/common/utils/classNames';
import { Check, ChevronLeft, Copy, X, type LucideIcon } from 'lucide-react';
import { t } from '../messages';
import { ButtonHTMLAttributes, TextareaHTMLAttributes, ChangeEvent, CSSProperties, forwardRef, InputHTMLAttributes, KeyboardEvent, ReactNode, useCallback, useState } from 'react';
import { PanelIcon, PanelSection } from '../../../components/ui';
import toast from 'react-hot-toast';

/**
 * Bottom sheet (nelson opens every secondary view as a sheet/modal): header row with the close ✕ at the left edge,
 * gray scrolling body, optional pinned footer (nelson's patient sheet action bar). `header` replaces the centered title.
 */
export const SubScreen = ({
  title,
  onBack,
  children,
  tall = false,
  header,
  footer,
}: {
  title: string;
  onBack: () => void;
  children: ReactNode;
  tall?: boolean;
  header?: ReactNode;
  footer?: ReactNode;
}) => (
  <Modal isOpen onClose={onBack} noHeader noLine fullScreen={tall} name="mp-sheet" title={title} bodyClassName={classNames('!p-0', SETTINGS_PAGE_BG)}>
    <SettingsBarActionHost
      renderBar={done => (
        <div className="sticky top-0 z-10 flex min-h-[56px] shrink-0 items-center gap-1 bg-white px-2 shadow-[0_1px_0_rgba(0,0,0,0.06)]">
          {header ? (
            <>
              <div className="min-w-0 flex-1 px-2 py-2">{header}</div>
              {done ? <span className="flex h-10 w-10 items-center justify-center">{done}</span> : null}
            </>
          ) : (
            <>
              <span className="flex h-10 w-10 items-center justify-center">{done}</span>
              <h2 className="min-w-0 flex-1 truncate text-center text-[18px] font-bold text-[#222]">{title}</h2>
            </>
          )}
          <button
            type="button"
            onClick={onBack}
            aria-label={t('common', 'close')}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#8a8a8a] active:bg-black/[0.06]"
          >
            <X size={22} strokeWidth={1.8} aria-hidden />
          </button>
        </div>
      )}
    >
      <div className={classNames('mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pt-3', footer ? 'pb-4' : 'pb-28')} dir="rtl">
        {children}
      </div>
      {footer ? (
        <div className="sticky bottom-0 z-10 mx-auto flex w-full max-w-xl flex-col gap-2 border-t border-black/[0.06] bg-white px-4 pb-24 pt-3" dir="rtl">
          {footer}
        </div>
      ) : null}
    </SettingsBarActionHost>
  </Modal>
);

export type DialogAction = {
  label: string;
  onClick: () => void;
  tone?: 'primary' | 'plain' | 'danger';
  loading?: boolean;
  /** keep the label next to the spinner while loading (nelson's «در حال لغو…» button) */
  showLabelWhileLoading?: boolean;
  disabled?: boolean;
};

/**
 * Small centered confirmation (the project's Modal is a bottom sheet on phones).
 * `title` is optional (nelson's cancel dialog has none); `showClose` adds nelson's header ✕ (payment / guard dialogs).
 */
export const ConfirmDialog = ({
  open,
  title,
  titleIcon,
  showClose = false,
  actions = [],
  onDismiss,
  children,
}: {
  open: boolean;
  title?: string;
  titleIcon?: ReactNode;
  showClose?: boolean;
  actions?: DialogAction[];
  onDismiss?: () => void;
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
        {title || showClose ? (
          <div className="flex items-start justify-between gap-2">
            <h2 className="flex min-w-0 items-center gap-2 text-[18px] font-bold leading-7 text-[#222]">
              {titleIcon}
              {title}
            </h2>
            {showClose ? (
              <button
                type="button"
                onClick={onDismiss}
                aria-label={t('common', 'close')}
                className="-me-2 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#8a8a8a] active:bg-black/[0.06]"
              >
                <X size={20} strokeWidth={1.8} aria-hidden />
              </button>
            ) : null}
          </div>
        ) : null}
        {children && <div className={classNames('min-h-0 flex-1 overflow-y-auto text-[14px] leading-7 text-[#767c86]', title || showClose ? 'mt-2' : '')}>{children}</div>}
        {actions.length > 0 ? (
          <div className="mt-4 flex flex-col gap-1">
            {actions.map(action => (
              <ActionButton
                key={action.label}
                variant={action.tone === 'primary' ? 'primary' : action.tone === 'danger' ? 'danger' : 'plain'}
                loading={action.loading}
                loadingLabel={action.showLabelWhileLoading ? action.label : undefined}
                disabled={action.disabled}
                onClick={action.onClick}
              >
                {action.label}
              </ActionButton>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
};

// ---- small pieces ----------------------------------------------------------------------------------

/** Round avatar with the patient's initials: the unified soft-primary circle. */
export const Avatar = ({ initials, size = 46, badge }: { initials: string | null; size?: number; badge?: ReactNode }) => (
  <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
    <span
      aria-hidden
      className="flex h-full w-full items-center justify-center rounded-full bg-primary/5 font-medium text-primary"
      style={{ fontSize: Math.round(size * 0.36) }}
    >
      {initials ?? '؟'}
    </span>
    {badge}
  </span>
);

export type PillTone = 'success' | 'warn' | 'danger' | 'muted' | 'primary';

export const PILL_TONES: Record<PillTone, string> = {
  success: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-700',
  danger: 'bg-red-50 text-red-700',
  muted: 'bg-slate-100 text-slate-700',
  primary: 'bg-primary/10 text-primary',
};

/** Rounded status chip. */
export const Pill = ({
  tone = 'muted',
  icon: Icon,
  children,
  onClick,
  title,
  className,
}: {
  tone?: PillTone;
  icon?: LucideIcon;
  children: ReactNode;
  onClick?: () => void;
  title?: string;
  className?: string;
}) => {
  const classes = classNames(
    'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium leading-5',
    PILL_TONES[tone],
    onClick && 'active:opacity-70',
    className,
  );
  const content = (
    <>
      {Icon && <Icon size={13} strokeWidth={2} aria-hidden />}
      {children}
    </>
  );
  return onClick ? (
    <button type="button" title={title} onClick={onClick} className={classes}>
      {content}
    </button>
  ) : (
    <span title={title} className={classes}>
      {content}
    </span>
  );
};

/** Centered message inside a card (empty / error states). */
export const EmptyCard = ({
  icon: Icon,
  title,
  hint,
  children,
  tone = 'default',
}: {
  icon?: LucideIcon;
  title: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
  tone?: 'default' | 'danger';
}) => (
  <div className="flex flex-col items-center gap-2 rounded-2xl bg-white px-4 py-10 text-center" role={tone === 'danger' ? 'alert' : undefined}>
    {Icon && (
      <span className="mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 text-[#8a8a8a]">
        <Icon size={30} strokeWidth={1.8} aria-hidden />
      </span>
    )}
    <p className="text-[15px] font-medium leading-7 text-[#222]">{title}</p>
    {hint && <p className="max-w-xs text-[12.5px] leading-6 text-[#767c86]">{hint}</p>}
    {children && <div className="mt-2 w-full max-w-xs">{children}</div>}
  </div>
);

/** Skeleton cards shaped like the appointment card (time block + lines + action row). */
export const ListSkeleton = ({ rows = 3 }: { rows?: number }) => (
  <div className="flex flex-col gap-3" aria-hidden>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex min-h-[132px] overflow-hidden rounded-2xl border border-black/10 bg-white">
        <div className="flex w-[84px] shrink-0 flex-col items-center justify-center gap-2 bg-gray-50">
          <Skeleton w="3rem" h="1.25rem" rounded="md" />
          <Skeleton w="2.5rem" h="0.875rem" rounded="md" />
        </div>
        <div className="flex flex-1 flex-col gap-2.5 p-3">
          <Skeleton w={`${45 + ((i * 13) % 30)}%`} h="1rem" rounded="md" />
          <Skeleton w="55%" h="0.75rem" rounded="md" />
          <Skeleton w="45%" h="0.75rem" rounded="md" />
          <Skeleton w="100%" h="2.75rem" rounded="lg" />
        </div>
      </div>
    ))}
  </div>
);

export const copyText = async (value: string): Promise<boolean> => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
};

/** Copy button (small) with a short confirmation; `label` is the toast. */
export const CopyButton = ({ value, hint, successMessage, className }: { value: string; hint: string; successMessage?: string; className?: string }) => {
  const [copied, setCopied] = useState(false);
  const onClick = useCallback(async () => {
    if (!(await copyText(value))) return;
    setCopied(true);
    if (successMessage) toast.success(successMessage);
    window.setTimeout(() => setCopied(false), 1500);
  }, [successMessage, value]);
  return (
    <button
      type="button"
      onClick={onClick}
      title={hint}
      aria-label={hint}
      className={classNames(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:bg-black/[0.06]',
        copied ? 'text-primary' : 'text-[#8a8a8a]',
        className,
      )}
    >
      {copied ? <Check size={18} strokeWidth={1.8} /> : <Copy size={18} strokeWidth={1.8} />}
    </button>
  );
};

/** Muted explanation under a card (Settings footer look, usable on its own). */
export const SectionNote = ({ children }: { children: ReactNode }) => (
  <p className="px-4 pb-1 pt-1 text-[12px] leading-[18px] text-[#8a8a8a]">{children}</p>
);

export const Spinner = ({ className }: { className?: string }) => (
  <span
    role="status"
    aria-hidden
    className={classNames('inline-block h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent', className)}
  />
);

// ---- shared-primitive adapters (same API as the old Settings* rows, but the unified panel look) --------

/** White rounded section (one level). `dividers` kept for call-site compatibility; rows always carry hairlines. */
export const Section = ({
  title,
  footer,
  children,
  className,
}: {
  title?: ReactNode;
  footer?: ReactNode;
  dividers?: boolean;
  children: ReactNode;
  className?: string;
}) => (
  <section className={className}>
    <PanelSection title={title as string | undefined}>{children}</PanelSection>
    {footer && <p className="px-4 pb-1 pt-1.5 text-[12.5px] leading-5 text-[#767c86]">{footer}</p>}
  </section>
);

const ROW_CLS = 'flex min-h-[56px] w-full items-center gap-3 border-t border-black/[0.06] px-4 py-3 text-start first:border-t-0';

/** Row: [PanelIcon] title / subtitle … value / end. `iconColor` is ignored on purpose (one accent colour). */
export const Row = ({
  icon,
  lead,
  title,
  subtitle,
  value,
  end,
  tone = 'default',
  onClick,
  chevron,
}: {
  icon?: LucideIcon;
  /** custom mark in the icon circle (insurer marks) */
  lead?: ReactNode;
  iconColor?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  value?: ReactNode;
  end?: ReactNode;
  tone?: 'default' | 'accent' | 'danger';
  onClick?: () => void;
  chevron?: boolean;
}) => {
  const Tag = onClick && !end ? 'button' : 'div';
  const body = (
    <>
      {icon ? <PanelIcon icon={icon} className={tone === 'danger' ? '!bg-red-50 !text-red-500' : undefined} /> : null}
      {!icon && lead ? <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/5 text-primary">{lead}</span> : null}
      <span className="min-w-0 flex-1">
        <span className={classNames('block break-words text-[15px] font-medium leading-6', tone === 'accent' ? 'text-primary' : tone === 'danger' ? 'text-red-500' : 'text-[#222]')}>{title}</span>
        {subtitle ? <span className="block break-words text-[12.5px] leading-5 text-[#767c86]">{subtitle}</span> : null}
      </span>
      {value != null ? <span className="shrink-0 text-[14px] text-[#767c86]">{value}</span> : null}
      {end}
      {chevron ? <ChevronLeft className="h-5 w-5 shrink-0 text-[#b0b0b0]" strokeWidth={1.8} aria-hidden /> : null}
    </>
  );
  if (!onClick) return <div className={ROW_CLS}>{body}</div>;
  if (!end)
    return (
      <button type="button" onClick={onClick} className={classNames(ROW_CLS, 'transition-colors duration-150 active:bg-gray-50')}>
        {body}
      </button>
    );
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event: KeyboardEvent) => (event.key === 'Enter' || event.key === ' ') && onClick()}
      className={classNames(ROW_CLS, 'cursor-pointer transition-colors duration-150 active:bg-gray-50')}
    >
      {body}
    </div>
  );
};

/** Accent action row: bare primary glyph + primary title. */
export const ActionRow = ({ icon: Icon, title, onClick, disabled, loading }: { icon: LucideIcon; title: ReactNode; onClick: () => void; disabled?: boolean; loading?: boolean }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled || loading}
    className="flex min-h-[56px] w-full items-center gap-3 border-t border-black/[0.06] px-4 py-3 text-start text-primary transition-colors duration-150 first:border-t-0 active:bg-gray-50 disabled:opacity-50"
  >
    {loading ? (
      <Spinner className="h-5 w-5" />
    ) : (
      <Icon className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden />
    )}
    <span className="min-w-0 flex-1 break-words text-[15px] font-medium leading-6">{title}</span>
  </button>
);

/** Full-width action: primary (filled), plain (accent text) or danger (red text). */
export const ActionButton = ({
  children,
  loading,
  loadingLabel,
  variant = 'primary',
  className,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
  loading?: boolean;
  /** shown next to the spinner while loading (nelson's «در حال …» buttons); omitted = spinner only */
  loadingLabel?: ReactNode;
  variant?: 'primary' | 'plain' | 'danger';
}) => (
  <button
    type="button"
    {...rest}
    disabled={rest.disabled || loading}
    aria-busy={loading || undefined}
    className={classNames(
      'flex w-full items-center justify-center gap-2 rounded-xl text-[15px] font-medium transition-colors duration-150 disabled:opacity-50',
      variant === 'primary' ? 'h-12 bg-primary text-white active:bg-primary/90' : 'h-11 active:bg-black/[0.04]',
      variant === 'plain' && 'text-primary',
      variant === 'danger' && 'text-red-500',
      className,
    )}
  >
    {loading ? (
      <>
        <Spinner />
        {loadingLabel}
      </>
    ) : (
      children
    )}
  </button>
);

/** Outlined full-width action of the patient sheet footer (nelson's footer buttons): primary / danger / muted outline. */
export const OutlineButton = ({
  children,
  loading,
  tone = 'primary',
  icon: Icon,
  className,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & { loading?: boolean; tone?: 'primary' | 'danger' | 'muted'; icon?: LucideIcon }) => (
  <button
    type="button"
    {...rest}
    disabled={rest.disabled || loading}
    aria-busy={loading || undefined}
    className={classNames(
      'flex h-12 w-full items-center justify-center gap-2 rounded-xl border bg-white text-[15px] font-medium transition-colors duration-150 active:bg-gray-50 disabled:opacity-50',
      tone === 'primary' && 'border-primary text-primary',
      tone === 'danger' && 'border-red-200 text-red-600',
      tone === 'muted' && 'border-gray-300 text-[#767c86]',
      className,
    )}
  >
    {loading ? <Spinner /> : null}
    {!loading && Icon ? <Icon size={18} strokeWidth={1.8} aria-hidden /> : null}
    {children}
  </button>
);

/** Primary action pinned under a sheet's content. */
export const ActionBar = ({ children }: { children: ReactNode }) => (
  <div className={classNames('sticky bottom-0 -mx-4 mt-auto flex flex-col gap-1 px-4 pb-4 pt-3', SETTINGS_PAGE_BG)}>{children}</div>
);

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
  onValueChange?: (value: string) => void;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  end?: ReactNode;
  error?: boolean;
};

/** Input: rounded-xl bg-gray-100 h-11, no border, primary focus ring. */
export const Field = forwardRef<HTMLInputElement, FieldProps>(({ onValueChange, onChange, end, error, className, ...rest }, ref) => {
  const numeric = ['numeric', 'tel', 'decimal'].includes(String(rest.inputMode)) || rest.type === 'tel' || rest.type === 'number';
  const numericProps: { dir?: string; style?: CSSProperties } = numeric ? { dir: 'ltr', style: { fontFamily: "Roboto, system-ui, 'Segoe UI', sans-serif" } } : {};
  return (
    <label className="block px-4 py-1.5 first:pt-3 last:pb-3">
      <span className="flex h-11 items-center gap-2 rounded-xl bg-gray-100 px-3 focus-within:ring-2 focus-within:ring-primary/30">
        <input
          ref={ref}
          {...numericProps}
          {...rest}
          onChange={event => {
            onChange?.(event);
            onValueChange?.(event.target.value);
          }}
          className={classNames(
            'min-w-0 flex-1 bg-transparent text-[15px] text-[#222] outline-none placeholder:text-[#a3a3a3] focus:outline-none',
            numeric && 'text-left',
            error && 'text-red-500',
            className,
          )}
        />
        {end ? <span className="shrink-0 text-[13px] text-[#8a8a8a]">{end}</span> : null}
      </span>
    </label>
  );
});
Field.displayName = 'Field';

/** Multi-line twin of Field: rounded-xl bg-gray-100, no border, primary focus ring. */
export const TextAreaField = ({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <label className="block px-4 py-3">
    <textarea
      rows={4}
      {...rest}
      className={classNames(
        'block w-full resize-none rounded-xl bg-gray-100 px-3 py-2.5 text-[15px] leading-7 text-[#222] outline-none placeholder:text-[#a3a3a3] focus:ring-2 focus:ring-primary/30',
        className,
      )}
    />
  </label>
);
