import classNames from '@/common/utils/classNames';
import { MessageCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fetchVisitStatus } from '../../../../apis/myPatientsPrescription';
import type { VisitStatusEntry } from '../../../../apis/myPatientsPrescription';
import { t } from '../../messages';
import type { AppointmentBook } from '../../types';
import { getVisitButtonLabel, getVisitButtonVariant, isOnlineAppointmentBook, resolveVisitChip } from '../../utils/status';
import type { VisitChipTone } from '../../utils/status';
import { PILL_TONES, Spinner } from '../ui';
import type { PillTone } from '../ui';

/**
 * وضعیت ویزیت یک نوبت آنلاین — یک بار با باز شدن؛ entry null = جواب آمد ولی وضعیتی نیست (fallback به book_status).
 * بعد از بستن چت همین نوبت دوباره (بدون کش) پرسیده می‌شود.
 */
export function useVisitStatusForBook(
  bookId: string | number | null | undefined,
  enabled: boolean,
  chatOpen: boolean,
): { entry: VisitStatusEntry | null; loading: boolean } {
  const key = enabled && bookId != null ? String(bookId) : null;
  const [state, setState] = useState<{ key: string | null; entry: VisitStatusEntry | null }>({ key: null, entry: null });

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    void fetchVisitStatus(key).then(entry => {
      if (!cancelled) setState({ key, entry });
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  const chatOpenForRef = useRef<string | null>(chatOpen ? key : null);
  useEffect(() => {
    const openFor = chatOpenForRef.current;
    chatOpenForRef.current = chatOpen ? key : null;
    if (!openFor || chatOpen || !key || openFor !== key) return undefined;
    let cancelled = false;
    void fetchVisitStatus(key, { fresh: true }).then(entry => {
      if (!cancelled && entry) setState({ key, entry });
    });
    return () => {
      cancelled = true;
    };
  }, [chatOpen, key]);

  if (!key) return { entry: null, loading: false };
  return state.key === key ? { entry: state.entry, loading: false } : { entry: null, loading: true };
}

/** نوبت آنلاین با گفتگوی در دسترس: چیپ وضعیت تنها راه ورود به گفتگوست و ردیف جدا نمایش داده نمی‌شود. */
export const isChatViaVisitStatus = (book: AppointmentBook, canOpenChat: boolean): boolean => canOpenChat && isOnlineAppointmentBook(book);

const CHIP_TONE: Record<VisitChipTone, PillTone> = { loading: 'muted', waiting: 'warn', inProgress: 'primary', needsYou: 'danger', done: 'success' };
const PILL = 'flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-[15px] font-bold leading-6 transition-opacity duration-150';

/**
 * پیل وضعیت ویزیت (نوار پایین شیت) — آنلاین: وضعیت ویزیت از حامی (بدون دکمهٔ دستی شروع/پایان؛ لمس = گفتگو)،
 * حضوری: شروع / پایان ویزیت.
 */
export const VisitActionRow = ({
  book,
  visitStatus,
  visitStatusLoading,
  pending,
  onToggle,
  onOpenChat,
}: {
  book: AppointmentBook;
  visitStatus: VisitStatusEntry | null;
  visitStatusLoading: boolean;
  pending: boolean;
  onToggle: () => void;
  onOpenChat?: () => void;
}) => {
  if (isOnlineAppointmentBook(book)) {
    const chip = resolveVisitChip(book, visitStatus, { loading: visitStatusLoading });
    if (chip.tone === 'loading') {
      return (
        <span role="status" aria-label={chip.label} className={classNames(PILL, PILL_TONES.muted)}>
          <Spinner />
        </span>
      );
    }
    const cls = classNames(PILL, PILL_TONES[CHIP_TONE[chip.tone]], onOpenChat && 'active:opacity-70');
    return onOpenChat ? (
      <button type="button" title={chip.tooltip ?? t('visit', 'statusChatHint')} onClick={onOpenChat} className={cls}>
        <MessageCircle size={17} strokeWidth={1.8} aria-hidden />
        {chip.label}
      </button>
    ) : (
      <span title={chip.tooltip} className={cls}>
        {chip.label}
      </span>
    );
  }

  const variant = getVisitButtonVariant(book);
  if (!variant) return null;
  const clickable = variant === 'start' || variant === 'end';
  return (
    <button
      type="button"
      disabled={!clickable || pending}
      aria-busy={pending || undefined}
      onClick={onToggle}
      className={classNames(
        PILL,
        'active:opacity-80 disabled:opacity-100',
        variant === 'start' && 'bg-primary text-white',
        variant === 'end' && 'bg-primary/10 text-primary',
        variant === 'visited' && 'bg-emerald-50 text-emerald-700',
        pending && 'opacity-70',
      )}
    >
      {pending ? t('visit', 'pending') : getVisitButtonLabel(variant)}
    </button>
  );
};
