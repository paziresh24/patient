import type { VisitStatusEntry } from '../../../apis/myPatientsPrescription';
import { t } from '../messages';
import { ONLINE_VISIT_CENTER_ID } from '../types';
import type { AppointmentBook, BookListCenter } from '../types';

export function resolveCenterTypeId(center: BookListCenter | null | undefined): number | null {
  if (!center) return null;
  const raw = center.center_type ?? center.type_id;
  if (raw == null) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isActiveOfficeCenter(center: BookListCenter | null | undefined): boolean {
  if (!center) return false;
  if (String(center.id) === ONLINE_VISIT_CENTER_ID) return false;
  if (resolveCenterTypeId(center) !== 1) return false;
  const status = center.status;
  if (status !== undefined && status !== null && status !== '') return Number(status) === 1;
  return center.is_active_booking !== false;
}

export const listActiveOfficeCenters = (centers: BookListCenter[]): BookListCenter[] =>
  centers.filter(isActiveOfficeCenter);

export function isOnlineAppointmentBook(book: AppointmentBook): boolean {
  if (String(book.type ?? '').toLowerCase() === 'online') return true;
  if (String(book.center_id ?? '') === ONLINE_VISIT_CENTER_ID) return true;
  const center = book.center;
  if (center && typeof center === 'object' && !Array.isArray(center)) {
    if (String((center as Record<string, unknown>).id ?? '') === ONLINE_VISIT_CENTER_ID) return true;
  }
  return false;
}

export const isLiveAppointmentBook = (book: AppointmentBook, nowSec = Math.floor(Date.now() / 1000)): boolean =>
  book.from != null && book.to != null && book.from < nowSec && nowSec < book.to;

export const appointmentCostToman = (book: AppointmentBook): number =>
  Math.round(((book.cost as number) || (book.user_payment as number) || 0) / 10);

/** نوبت هنوز شروع نشده — دکمه «شروع ویزیت» */
export const isBookNotCame = (book: AppointmentBook): boolean => book.book_status === 'not_came';
/** came زده شده — دکمه «پایان ویزیت» */
export const isBookVisitInProgress = (book: AppointmentBook): boolean => book.book_status === 'not_visited';
export const isBookVisited = (book: AppointmentBook): boolean => book.book_status === 'visited';

export type VisitButtonVariant = 'start' | 'end' | 'visited';

export function getVisitButtonVariant(book: AppointmentBook): VisitButtonVariant | null {
  if (isBookNotCame(book)) return 'start';
  if (isBookVisitInProgress(book)) return 'end';
  if (isBookVisited(book)) return 'visited';
  return null;
}

export const getVisitButtonLabel = (variant: VisitButtonVariant): string => t('visit', variant);

export type OnlineVisitStatusKey = 'waiting' | 'inProgress' | 'done';

export function getOnlineVisitStatusKey(book: AppointmentBook): OnlineVisitStatusKey {
  if (isBookVisited(book)) return 'done';
  if (isBookVisitInProgress(book)) return 'inProgress';
  return 'waiting';
}

export const getOnlineVisitStatusLabel = (key: OnlineVisitStatusKey): string =>
  t('visit', key === 'waiting' ? 'statusWaiting' : key === 'inProgress' ? 'statusInProgress' : 'statusDone');

export type VisitChipTone = 'loading' | 'waiting' | 'inProgress' | 'needsYou' | 'done';
export type VisitChipView = { tone: VisitChipTone; label: string; tooltip?: string };

/** دکمه/چیپ ویزیت برای not_came، not_visited و visited */
export const shouldShowVisitStatus = (book: AppointmentBook): boolean => getVisitButtonVariant(book) != null;

/**
 * چیپ وضعیت نوبت آنلاین — منبع اول سرویس حامی (سه state از چت/تماس)،
 * در نبودش/خطایش fallback به book_status پنل.
 */
export function resolveVisitChip(
  book: AppointmentBook,
  entry?: VisitStatusEntry | null,
  opts: { loading?: boolean } = {},
): VisitChipView {
  if (opts.loading && !entry) return { tone: 'loading', label: t('visit', 'statusLoading') };
  if (entry) {
    if (entry.state === 'done') {
      return {
        tone: 'done',
        label: t('visit', 'statusDone'),
        tooltip: entry.via === 'secure_call' ? t('visit', 'statusTooltipCall') : t('visit', 'statusTooltipChat'),
      };
    }
    if (entry.state === 'needs_you') {
      return {
        tone: 'needsYou',
        label: t('visit', 'statusNeedsYou'),
        tooltip:
          entry.via === 'last_patient_message_unanswered'
            ? t('visit', 'statusTooltipNewMessage')
            : t('visit', 'statusTooltipNoReply'),
      };
    }
    return {
      tone: 'waiting',
      label: t('visit', 'statusWaiting'),
      tooltip: entry.via === 'doctor_replied_no_patient_message' ? t('visit', 'statusTooltipChatNoPatient') : undefined,
    };
  }
  const key = getOnlineVisitStatusKey(book);
  return { tone: key === 'inProgress' ? 'inProgress' : key === 'done' ? 'done' : 'waiting', label: getOnlineVisitStatusLabel(key) };
}

export type CalendarStatusKey = 'waiting' | 'arrived' | 'completed' | 'noshow';
export const CALENDAR_STATUS_KEYS: CalendarStatusKey[] = ['waiting', 'arrived', 'completed', 'noshow'];

function appointmentEndSec(book: AppointmentBook): number | null {
  if (book.to != null) return book.to;
  if (book.from != null) return book.from + 30 * 60;
  return null;
}

export function resolveCalendarStatusKey(book: AppointmentBook, nowSec = Math.floor(Date.now() / 1000)): CalendarStatusKey {
  if (isBookVisited(book)) return 'completed';
  if (isBookVisitInProgress(book)) return 'arrived';
  const endSec = appointmentEndSec(book);
  return endSec != null && nowSec >= endSec ? 'noshow' : 'waiting';
}

/** Empty selection = no filter */
export function filterAppointmentsByStatusSelection(
  books: AppointmentBook[],
  selected: ReadonlySet<CalendarStatusKey>,
  nowSec = Math.floor(Date.now() / 1000),
): AppointmentBook[] {
  if (selected.size === 0) return books;
  return books.filter(book => selected.has(resolveCalendarStatusKey(book, nowSec)));
}
