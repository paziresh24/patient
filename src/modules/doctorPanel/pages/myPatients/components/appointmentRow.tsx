import classNames from '@/common/utils/classNames';
import { AlertTriangle, Check, Contact, Copy, MessageCircle, Phone, PhoneCall, UserRound } from 'lucide-react';
import { memo, ReactNode, useState } from 'react';
import toast from 'react-hot-toast';
import type { PrescriptionTrackingEntry, VisitStatusEntry } from '../../../apis/myPatientsPrescription';
import { paymentStatusLabel, t, tf } from '../messages';
import type { AppointmentBook, BookListCenter, VisitChannel } from '../types';
import { canShowRowHamiChat, canShowSecureCall, resolveRowHamiChatCenterId } from '../utils/books';
import { formatClock, toPersianNumber } from '../utils/dates';
import { displayPatientNationalCode } from '../utils/mobile';
import { paymentChipClass, paymentNeedsAttention } from '../utils/payment';
import { formatBookDisplayName, formatBookPlatformLabel } from '../utils/patient';
import { splitSearchHighlight } from '../utils/search';
import {
  appointmentCostToman,
  getVisitButtonLabel,
  getVisitButtonVariant,
  isLiveAppointmentBook,
  isOnlineAppointmentBook,
  resolveVisitChip,
  shouldShowVisitStatus,
} from '../utils/status';
import type { VisitChipTone } from '../utils/status';
import { PrescriptionTrackingMark } from './insurerMarks';
import { copyText, PILL_TONES } from './ui';

export const Highlighted = ({ text, query }: { text: string; query: string }) => {
  if (!query) return <>{text}</>;
  return (
    <>
      {splitSearchHighlight(text, query).map((part, i) =>
        part.match ? (
          <mark key={i} className="rounded bg-primary/15 px-0.5 text-inherit">
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
};

/** nelson's meta line: [type icon] value … [copy] (value left-to-right, tap the copy glyph). */
const MetaLine = ({
  icon,
  value,
  display,
  hint,
  success,
  rowTitle,
}: {
  icon: ReactNode;
  value: string;
  display: ReactNode;
  hint: string;
  success: string;
  rowTitle?: string;
}) => {
  const [copied, setCopied] = useState(false);
  return (
    <div
      title={rowTitle}
      className={classNames(
        'flex min-h-[32px] items-center justify-start gap-2 rounded text-[13.5px] transition-colors duration-150',
        copied ? 'bg-emerald-50 text-emerald-700' : 'text-[#222]',
      )}
    >
      <span className="shrink-0 text-[#8a8a8a]" aria-hidden>
        {icon}
      </span>
      <span dir="ltr" className="min-w-0 truncate tabular-nums">
        {display}
      </span>
      <button
        type="button"
        title={hint}
        aria-label={hint}
        onClick={async event => {
          event.stopPropagation();
          if (!(await copyText(value))) return;
          setCopied(true);
          toast.success(success);
          window.setTimeout(() => setCopied(false), 1500);
        }}
        className={classNames(
          '-my-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full active:bg-black/[0.06]',
          copied ? 'text-primary' : 'text-[#b0b0b0]',
        )}
      >
        {copied ? <Check size={16} strokeWidth={1.8} aria-hidden /> : <Copy size={16} strokeWidth={1.8} aria-hidden />}
      </button>
    </div>
  );
};

/** tooltip of the tracking-code line: the insurer when known */
const trackingRowTitle = (insurer: PrescriptionTrackingEntry['insurer']): string =>
  insurer === 'tamin'
    ? t('patient', 'labelPrescriptionTrackingTamin')
    : insurer === 'salamat'
    ? t('patient', 'labelPrescriptionTrackingSalamat')
    : t('patient', 'labelPrescriptionTracking');

const chipTone: Record<VisitChipTone, 'muted' | 'warn' | 'primary' | 'danger' | 'success'> = {
  loading: 'muted',
  waiting: 'warn',
  inProgress: 'primary',
  needsYou: 'danger',
  done: 'success',
};

const PILL_TONE_CLASS = PILL_TONES;

/** payment status as plain coloured text (nelson's payment hint), taken from the chip palette */
const paymentTextClass = (status: Parameters<typeof paymentChipClass>[0]) =>
  paymentChipClass(status)
    .split(' ')
    .find(c => c.startsWith('text-')) ?? 'text-slate-700';

const actionBtn =
  'inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-medium transition-opacity duration-150 active:opacity-70 disabled:opacity-50';

export type AppointmentRowProps = {
  book: AppointmentBook;
  nowSec: number;
  showPlatform?: boolean;
  highlightQuery?: string;
  visitPending?: boolean;
  secureCallPending?: boolean;
  visitChannels: VisitChannel[];
  centers: BookListCenter[];
  selectedCenter: string | number | 'all';
  trackingEntry?: PrescriptionTrackingEntry | null;
  /** luthuli answer: undefined = still loading, null = nothing (use book_status) */
  visitStatus?: VisitStatusEntry | null;
  visitStatusKnown?: boolean;
  showNowBadge?: boolean;
  pulseFocus?: boolean;
  onOpenDetails: (book: AppointmentBook) => void;
  onVisitToggle: (book: AppointmentBook, visiting: boolean) => void;
  onSecureCall: (book: AppointmentBook) => void;
  onOpenHamiChat: (book: AppointmentBook) => void;
};

const AppointmentRowBase = ({
  book,
  nowSec,
  showPlatform = false,
  highlightQuery = '',
  visitPending = false,
  secureCallPending = false,
  visitChannels,
  centers,
  selectedCenter,
  trackingEntry = null,
  visitStatus,
  visitStatusKnown = false,
  showNowBadge = false,
  pulseFocus = false,
  onOpenDetails,
  onVisitToggle,
  onSecureCall,
  onOpenHamiChat,
}: AppointmentRowProps) => {
  const visitVariant = getVisitButtonVariant(book);
  const visiting = visitVariant === 'end';
  const isLive = isLiveAppointmentBook(book, nowSec);
  const isOnline = isOnlineAppointmentBook(book);
  const costToman = appointmentCostToman(book);
  const nationalCode = displayPatientNationalCode(book.national_code);
  const patientName = formatBookDisplayName(book);
  const platformLabel = formatBookPlatformLabel(book);
  const showSecureCall = canShowSecureCall(visitChannels, book);
  const showHamiChat = canShowRowHamiChat(resolveRowHamiChatCenterId(book, centers, selectedCenter), book);
  const showVisitChip = isOnline && shouldShowVisitStatus(book);
  const chip = resolveVisitChip(book, visitStatus, { loading: !visitStatusKnown });
  const paymentWarn = paymentNeedsAttention(book.payment_status);
  const cell = book.cell ? String(book.cell) : '';
  const open = () => onOpenDetails(book);

  const iconBtn =
    'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/5 text-primary active:opacity-70 disabled:opacity-50';
  const patientLabel = tf('card', 'patientInfoAria', {
    name: patientName === t('common', 'noName') ? t('common', 'patient') : patientName,
  });

  const timeLabel = toPersianNumber(formatClock(book.from));

  return (
    <article
      id={`book-card-${String(book.id)}`}
      data-book-id={String(book.id)}
      className={classNames(
        'flex overflow-hidden rounded-2xl border bg-white transition-colors duration-150',
        isLive ? 'border-emerald-300' : isOnline ? 'border-primary/20' : 'border-black/10',
        pulseFocus && 'ring-2 ring-primary/40',
        visitPending && 'opacity-70',
      )}
    >
      <aside
        aria-label={tf('card', 'appointmentTimeAria', { time: formatClock(book.from) })}
        className={classNames(
          'flex w-[84px] shrink-0 flex-col items-center justify-center gap-1.5 px-2 py-3',
          isOnline ? 'bg-primary/5' : 'bg-gray-50',
        )}
      >
        <time
          dateTime={book.from ? new Date(book.from * 1000).toISOString() : undefined}
          className={classNames('text-[18px] font-bold leading-6 tabular-nums', isLive || isOnline ? 'text-primary' : 'text-[#222]')}
        >
          {timeLabel}
        </time>
        {isLive && showNowBadge ? (
          <span className="rounded-full bg-primary px-2.5 py-0.5 text-[11.5px] font-medium leading-5 text-white">
            {t('dayPulse', 'nowBadge')}
          </span>
        ) : isOnline ? (
          <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11.5px] font-medium leading-5 text-primary">
            {t('common', 'online')}
          </span>
        ) : null}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-1 px-3 py-3">
        {/* nelson: name, meta lines and cost are ONE tappable block that opens the patient sheet (copy buttons stop the tap) */}
        <div
          role="button"
          tabIndex={0}
          onClick={open}
          onKeyDown={event => {
            if (event.target !== event.currentTarget) return;
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              open();
            }
          }}
          aria-label={patientLabel}
          className="flex min-w-0 cursor-pointer flex-col gap-1 rounded-lg active:opacity-70"
        >
          <div className="block min-h-[32px] w-full text-start">
            <span className="flex items-center justify-between gap-2">
              <span className="min-w-0 flex-1 truncate text-[16px] font-bold leading-6 text-[#222]">
                <Highlighted text={patientName} query={highlightQuery} />
                {showPlatform && platformLabel ? <span className="font-normal text-[#767c86]"> · {platformLabel}</span> : null}
              </span>
              <span
                title={paymentStatusLabel(book.payment_status)}
                className={classNames('shrink-0 text-[12px] font-medium leading-5', paymentTextClass(book.payment_status))}
              >
                {paymentStatusLabel(book.payment_status)}
              </span>
            </span>
          </div>

          {cell ? (
            <MetaLine
              icon={<Phone size={16} strokeWidth={1.8} />}
              value={cell}
              display={<Highlighted text={toPersianNumber(cell)} query={highlightQuery} />}
              hint={t('card', 'copyCellHint')}
              success={t('table', 'copyCellSuccess')}
            />
          ) : null}
          {nationalCode ? (
            <MetaLine
              icon={<Contact size={16} strokeWidth={1.8} />}
              value={nationalCode}
              display={<Highlighted text={toPersianNumber(nationalCode)} query={highlightQuery} />}
              hint={t('card', 'copyNationalHint')}
              success={t('table', 'copyNationalSuccess')}
            />
          ) : null}
          {trackingEntry ? (
            <MetaLine
              icon={<PrescriptionTrackingMark insurer={trackingEntry.insurer} />}
              rowTitle={trackingRowTitle(trackingEntry.insurer)}
              value={trackingEntry.code}
              display={<Highlighted text={toPersianNumber(trackingEntry.code)} query={highlightQuery} />}
              hint={t('card', 'copyPrescriptionTrackingHint')}
              success={t('table', 'copyPrescriptionTrackingSuccess')}
            />
          ) : null}
          {costToman > 0 ? (
            <span className="text-[12.5px] leading-5 text-[#767c86]">
              {toPersianNumber(costToman.toLocaleString('en-US'))} {t('common', 'toman')}
            </span>
          ) : null}
        </div>

        <div className="mt-1 flex items-center gap-2">
          {showVisitChip ? (
            chip.tone === 'loading' ? (
              <span role="status" aria-label={chip.label} className={classNames(actionBtn, 'flex-1 justify-center', PILL_TONE_CLASS.muted)}>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
              </span>
            ) : showHamiChat ? (
              <button
                type="button"
                title={chip.tooltip ?? t('visit', 'statusChatHint')}
                onClick={() => onOpenHamiChat(book)}
                className={classNames(actionBtn, 'min-w-0 flex-1 justify-center font-bold', PILL_TONE_CLASS[chipTone[chip.tone]])}
              >
                <MessageCircle size={15} strokeWidth={1.8} aria-hidden />
                <span className="truncate">{chip.label}</span>
              </button>
            ) : (
              <span
                title={chip.tooltip}
                className={classNames(actionBtn, 'min-w-0 flex-1 justify-center font-bold', PILL_TONE_CLASS[chipTone[chip.tone]])}
              >
                <span className="truncate">{chip.label}</span>
              </span>
            )
          ) : visitVariant ? (
            <button
              type="button"
              disabled={visitVariant === 'visited' || visitPending}
              onClick={() => !visitPending && onVisitToggle(book, !visiting)}
              title={
                visitPending
                  ? t('visit', 'pending')
                  : visitVariant !== 'visited' && paymentWarn
                  ? paymentStatusLabel(book.payment_status)
                  : undefined
              }
              className={classNames(
                actionBtn,
                'flex-1 justify-center',
                (visitVariant === 'start' || visitVariant === 'end') && 'bg-primary text-white',
                visitVariant === 'visited' && 'bg-emerald-50 text-emerald-700 disabled:opacity-100',
              )}
            >
              {visitVariant === 'visited' ? <Check size={15} strokeWidth={1.8} aria-hidden /> : null}
              {visitVariant !== 'visited' && paymentWarn ? <AlertTriangle size={14} strokeWidth={1.8} aria-hidden /> : null}
              {visitPending ? t('visit', 'pending') : getVisitButtonLabel(visitVariant)}
            </button>
          ) : (
            <span className="flex-1" />
          )}

          {showSecureCall ? (
            <button
              type="button"
              disabled={secureCallPending}
              aria-busy={secureCallPending}
              onClick={() => onSecureCall(book)}
              title={secureCallPending ? t('patient', 'secureCallPending') : t('patient', 'secureCall')}
              aria-label={t('patient', 'secureCall')}
              className={iconBtn}
            >
              {secureCallPending ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <PhoneCall size={17} strokeWidth={1.8} aria-hidden />
              )}
            </button>
          ) : null}
          {showHamiChat && !showVisitChip ? (
            <button
              type="button"
              onClick={() => onOpenHamiChat(book)}
              title={t('patient', 'hamiChatRow')}
              aria-label={t('patient', 'hamiChatRow')}
              className={iconBtn}
            >
              <MessageCircle size={17} strokeWidth={1.8} aria-hidden />
            </button>
          ) : null}
          <button type="button" onClick={open} title={t('table', 'details')} aria-label={t('table', 'details')} className={iconBtn}>
            <UserRound size={17} strokeWidth={1.8} aria-hidden />
          </button>
        </div>
      </div>
    </article>
  );
};

export const AppointmentRow = memo(AppointmentRowBase);
export default AppointmentRow;
