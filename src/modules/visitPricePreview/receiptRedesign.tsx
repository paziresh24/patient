/**
 * Redesigned in-person receipt (visit-price preview only, picked per browser with ?receipt_design=gemini|mine).
 *
 * Replaces, on the receipt, today's paid note + details list with one of two layouts:
 * - 'gemini': the «فاکتور نوین» layout Mohammad brought (2026-11-11), built with real data. Its own refund sheet
 *   («ثبت گزارش و بازگشت … تومان») is NOT used: it promised money back, which the preview does not (owner
 *   2026-11-07: no blanket money-back promise) — the report goes through the same support ticket as today.
 * - 'mine': a time-first ticket — the visit time, a line from now to the free-cancel deadline to the visit, then
 *   what is paid where, then the centre, then the rest.
 * Nobody else sees either: the server and every browser without both opt-ins render today's receipt.
 */
import Copy from '@/common/components/atom/copy';
import toast from 'react-hot-toast';
import {
  CalendarDays,
  CalendarPlus,
  CalendarX,
  ChevronDown,
  CheckCircle2,
  Clock,
  Download,
  Info,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Share2,
  User,
  Wallet,
  XCircle,
} from 'lucide-react';
import CloseIcon from '@/common/components/icons/close';
import { TomanPrice } from '@/common/components/atom/toman/toman';
import React, { useEffect, useRef, useState } from 'react';
import { downloadReceipt } from './receiptShare';
import { ReceiptShareLink, ReceiptShareSheet } from './receiptShareSheet';
import Modal from '@/common/components/atom/modal/modal';
import { isNewPaymentBooking, lockedRefundHours } from './receiptLuthuliRollout';
import { fa, refundDeadlineAt, ReceiptDesign, useReceiptDesign, useReceiptPayment, useSecondPaymentReport } from './visitPricePreview';

/**
 * The booking's own id for lookups that know only that id (appointment doctor, Katibe's invoice). After payment the
 * receipt opens by reference code (/receipt/<center>/<reference_code>/); its data still carries the booking id.
 */
export function receiptBookingId(urlBookId: unknown, turnData: any): string | undefined {
  const own = turnData && typeof turnData === 'object' ? turnData.book_id : undefined;
  if (typeof own === 'string' && own) return own;
  return typeof urlBookId === 'string' && urlBookId ? urlBookId : undefined;
}

/** Real money facts for the live rollout: the cancellation policy (paid online?) and Katibe's invoice (how much). */
export interface ReceiptLiveMoney {
  /** undefined while the policy is not known: no money line is shown */
  isPaid?: boolean;
  /** the paid amount in Toman, from the invoice; null when unknown */
  paidToman?: number | null;
  /**
   * a payment is recorded for this booking but not confirmed yet (Katibe has it as paid but not consistent, or the
   * policy says paid and the amount is not in): «وضعیت پرداخت در حال بررسی» instead of nothing (owner 2026-11-17)
   */
  paymentPending?: boolean;
  /** «پرداخت در مطب»: قطعی شده، پولی آنلاین نرفته (حق ویزیت روز مراجعه در مطب) */
  office?: boolean;
  /** مبلغِ پیش‌فاکتورِ همین نوبت (تومان) برای نوبتِ مطبی؛ نامعلوم ⇒ null */
  officeToman?: number | null;
}

export type ReceiptRedesignMode = Exclude<ReceiptDesign, 'today'> | 'live';

export interface ReceiptRedesignProps {
  design: Exclude<ReceiptDesign, 'today'>;
  /** live rollout: real money facts instead of the preview sample (design «mine») */
  live?: ReceiptLiveMoney;
  turnData: any;
  centerId: string;
  bookId?: string;
  rules?: string[];
  /** the receipt's own rules, without the preview's refund lines (design «mine» shows those in «جزئیات») */
  baseRules?: string[];
  receiptLink?: { status: 'idle' | 'building' | 'ready' | 'error'; url?: string };
  /** builds the receipt's short link; resolves to it when asked `{ silent: true }` (no copy, no toast) */
  onBuildReceiptLink?: (opts?: { silent?: boolean }) => unknown;
  /** design «mine» carries the doctor and the visit status itself (the page hides its own doctor box and status) */
  doctor?: { name?: string; expertise?: string; avatar?: string };
  /** the page's canonical doctor slug (the booking's own may be a short one): «نوبت دوباره» links to it */
  doctorSlug?: string;
  statusText?: string;
  /** design «mine»: the page's own actions, drawn inside the receipt (the page then hides its button block) */
  actions?: { onCancel?: () => void; onDownload?: () => void; downloading?: boolean; onMyTurns?: () => void; onHome?: () => void };
  /** dev page only: a fixed «now» so both time states can be shown side by side */
  nowMs?: number;
  /**
   * who is looking: 'link' = opened through a receipt link (`?pincode=`): may be the patient from an SMS or a
   * companion, so the words are «این نوبت»; what they may do (cancel) is the page's and the backend's call, as today
   */
  viewer?: 'owner' | 'link';
  /** the page knows the user and its flags (today's buttons wait for the same): actions are hidden until then */
  ready?: boolean;
  /** dev page only: force «just booked» (the page reads it from the booking flow's mark) */
  justBooked?: boolean;
  /** shown inside the ticket, under the status strip, only for a cancelled booking (where the refund went) */
  refund?: React.ReactNode;
}

const OFFICE_TIME_NOTE = 'زمان نوبت اعلام شده، برای حضور در مرکز درمانی بوده و با زمان ویزیت تفاوت دارد.';
const REPORT_LINK = 'در مطب پرداخت جداگانه‌ای برای حق ویزیت داشتید؟';
/** Mohammad's own words (2026-11-12) for the question shown from two hours before the visit */
const REPORT_QUESTION = 'در مطب هزینه دیگری پرداخت کردید؟';

/** «دکتر دکتر …» (the doctor's own name already starts with it) → one «دکتر». */
export const oneDoctorTitle = (name?: string) => (name ? name.replace(/^(دکتر\s+)+/, 'دکتر ').trim() : '');

/** The visit's weekday, day and month, and time in Tehran. */
export function visitParts(
  bookTime: unknown,
): { weekday: string; day: string; dayNum: string; month: string; year: string; time: string } | null {
  const t = Number(bookTime);
  if (!Number.isFinite(t) || t <= 0) return null;
  const d = new Date(t < 1e12 ? t * 1000 : t);
  try {
    const f = (o: Intl.DateTimeFormatOptions, loc = 'fa-IR-u-ca-persian') =>
      new Intl.DateTimeFormat(loc, { ...o, timeZone: 'Asia/Tehran' }).format(d);
    return {
      weekday: f({ weekday: 'long' }),
      day: f({ day: 'numeric', month: 'long' }),
      dayNum: f({ day: 'numeric' }),
      month: f({ month: 'long' }),
      year: f({ year: 'numeric' }),
      time: f({ hour: '2-digit', minute: '2-digit', hour12: false }, 'fa-IR'),
    };
  } catch {
    return null;
  }
}

const HOUR = 3_600_000;
const JUST_BOOKED_KEY = 'receipt_just_booked';

/**
 * The booking flow marks the booking it just made (this tab only, 30 minutes), so the receipt can tell
 * «just booked» from «opened later from نوبت‌های من». Preview only: nothing is written without the opt-in.
 */
export function markJustBooked(bookId: unknown) {
  try {
    if (typeof window === 'undefined' || bookId == null) return;
    if (!window.localStorage.getItem('receipt_design') || window.localStorage.getItem('receipt_design') === '0') return;
    window.sessionStorage.setItem(JUST_BOOKED_KEY, JSON.stringify({ id: String(bookId), at: Date.now() }));
  } catch {
    /* storage off: the receipt shows «upcoming» */
  }
}

export function wasJustBooked(bookId: unknown, now = Date.now()): boolean {
  try {
    if (typeof window === 'undefined' || bookId == null) return false;
    // back from the bank: counts once for this booking (a reload keeps the referrer, so it is stored with the time)
    if (document.referrer.includes('shaparak.ir')) {
      const seen = JSON.parse(window.sessionStorage.getItem(JUST_BOOKED_KEY) || 'null');
      if (!seen || seen.id !== String(bookId))
        window.sessionStorage.setItem(JUST_BOOKED_KEY, JSON.stringify({ id: String(bookId), at: now }));
    }
    const v = JSON.parse(window.sessionStorage.getItem(JUST_BOOKED_KEY) || 'null');
    return !!v && v.id === String(bookId) && now - v.at < 30 * 60_000;
  } catch {
    return false;
  }
}

export type ReceiptPhase = 'booked' | 'upcoming' | 'soon' | 'passed' | 'cancelled';

/**
 * Where this booking is in its life, which decides what the receipt says:
 * booked (just made) → upcoming (opened later) → soon (the last hour) → passed; cancelled at any time.
 */
export function receiptPhase(a: {
  now: number;
  visitMs: number;
  justBooked?: boolean;
  deleted?: boolean;
  status?: string;
  /**
   * live rollout: over only when the backend says so (visited / expired), as today's receipt stops offering cancel
   * only on `expired` — the visit time alone (the office's queue runs late) does not end the booking
   */
  live?: boolean;
}): ReceiptPhase {
  if (a.deleted) return 'cancelled';
  const known = Number.isFinite(a.visitMs);
  if (['visited', 'expired'].includes(a.status ?? '') || (!a.live && known && a.now > a.visitMs)) return 'passed';
  if (a.justBooked) return 'booked';
  if (known && a.visitMs - a.now <= HOUR) return 'soon';
  return 'upcoming';
}

/** Calendar days (Tehran) from now to the visit: 0 today, 1 tomorrow… */
export function daysUntil(now: number, visitMs: number): number {
  if (!Number.isFinite(now) || !Number.isFinite(visitMs)) return NaN;
  const day = (ms: number) => {
    const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format(new Date(ms)).split('-').map(Number);
    return Date.UTC(y, m - 1, d) / 86_400_000;
  };
  return Math.round(day(visitMs) - day(now));
}

/** The one line on top of the ticket, per phase. */
export function statusLine(phase: ReceiptPhase, now: number, visitMs: number, viewer: 'owner' | 'link' = 'owner'): string {
  // someone who opened a shared link is not the patient: «این نوبت», never «نوبت شما»
  const own = viewer === 'owner';
  if (phase === 'cancelled') return 'این نوبت لغو شده است';
  if (phase === 'passed') return 'زمان این نوبت گذشته است';
  if (phase === 'booked' && own) return 'نوبت شما ثبت شد';
  if (!Number.isFinite(visitMs)) return own ? 'نوبت شما ثبت شده است' : 'این نوبت ثبت شده است';
  // live keeps a booking open past its approximate time until the backend expires it: then a neutral line, not a countdown
  if (now - visitMs > HOUR) return own ? 'نوبت شما ثبت شده است' : 'این نوبت ثبت شده است';
  if (phase === 'soon') {
    const min = Math.ceil((visitMs - now) / 60_000);
    if (min <= 1) return own ? 'زمان نوبت شما رسیده است' : 'زمان این نوبت رسیده است';
    return `${fa(min)} دقیقه تا ${own ? 'نوبت شما' : 'این نوبت'}`;
  }
  const days = daysUntil(now, visitMs);
  if (days <= 0) return own ? 'نوبت شما امروز است' : 'این نوبت امروز است';
  if (days === 1) return own ? 'نوبت شما فرداست' : 'این نوبت فرداست';
  return `${fa(days)} روز تا ${own ? 'نوبت شما' : 'این نوبت'}`;
}

function useNow(fixed?: number, enabled = true) {
  const [now, setNow] = useState(() => fixed ?? Date.now());
  useEffect(() => {
    if (fixed != null) return setNow(fixed);
    // off (a receipt without the redesign): no timer, no re-render
    if (!enabled) return;
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [fixed, enabled]);
  return now;
}

const Icon = {
  check: (c = 'w-3 h-3') => (
    <svg
      viewBox="0 0 24 24"
      className={c}
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  ),
  clock: (c = 'w-4 h-4') => (
    <svg viewBox="0 0 24 24" className={c} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  ),
  info: (c = 'w-4 h-4') => (
    <svg viewBox="0 0 24 24" className={c} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </svg>
  ),
  chevron: (c = 'w-4 h-4') => (
    <svg
      viewBox="0 0 24 24"
      className={c}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M15 6l-6 6 6 6" />
    </svg>
  ),
  down: (c = 'w-4 h-4') => (
    <svg
      viewBox="0 0 24 24"
      className={c}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  ),
};

function RulesAccordion({ title, rules, defaultOpen = false }: { title: string; rules?: string[]; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  if (!rules?.length) return null;
  return (
    <div>
      <button
        type="button"
        className="flex items-center justify-between w-full py-1 text-sm font-bold text-slate-800"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <span>{title}</span>
        <span className={`text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}>{Icon.down()}</span>
      </button>
      {open && (
        <ul className="pt-2 space-y-2 text-xs leading-6 text-slate-600">
          {rules.map((r, i) => (
            <li key={i} className="flex gap-2">
              <span aria-hidden className="mt-2.5 w-1 h-1 rounded-full bg-slate-400 shrink-0" />
              <span dangerouslySetInnerHTML={{ __html: r }} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ReceiptLinkValue({ link, onBuild }: { link?: ReceiptRedesignProps['receiptLink']; onBuild?: () => void }) {
  const building = link?.status === 'building';
  if (link?.status === 'ready' && link.url)
    return (
      <Copy value={link.url}>
        <bdi dir="ltr" className="text-sm font-medium">
          {link.url.replace(/^https?:\/\//, '')}
        </bdi>
      </Copy>
    );
  return (
    <Copy
      value={link?.url ?? ''}
      className={building ? 'pointer-events-none opacity-60' : undefined}
      onClick={() => !building && onBuild?.()}
    >
      <span className="text-sm font-medium">{building ? 'در حال ساخت لینک...' : 'کپی لینک قبض'}</span>
    </Copy>
  );
}

export function ReceiptRedesign(props: ReceiptRedesignProps) {
  const { design, turnData: t, nowMs } = props;
  const sample = useReceiptPayment(props.live ? undefined : t?.doctor?.slug);
  // live: only what the backend says (paid online or not, the invoice amount); never a refund deadline or a report
  const pay: Pay | null = props.live
    ? {
        paid: props.live.paidToman ?? (props.live.office ? props.live.officeToman ?? 0 : 0),
        office: false,
        officeLive: !!props.live.office,
        hours: NaN,
        live: true,
        paidOnline: props.live.isPaid,
        pending: !!props.live.paymentPending,
      }
    : sample;
  const report = useSecondPaymentReport({
    paid: pay?.paid ?? 0,
    bookId: props.bookId ?? t?.book_id,
    refCode: t?.reference_code,
    doctorName: t?.doctor?.display_name,
    visitTime: t?.book_time_string,
  });
  // the server's clock (current_time comes with the booking), not the phone's
  const offsetRef = useRef<number | null>(null);
  if (offsetRef.current === null && Number.isFinite(Number(t?.current_time)) && Number(t?.current_time) > 0) {
    offsetRef.current = Number(t.current_time) * 1000 - Date.now();
  }
  const now = useNow(nowMs) + (nowMs == null ? offsetRef.current ?? 0 : 0);
  if (!pay || !t) return null;
  const visit = visitParts(t.book_time);
  const visitMs = Number(t.book_time) * (Number(t.book_time) < 1e12 ? 1000 : 1);
  // live: the deadline row shows the rule locked at booking (display only; the cancel sheet stays the backend's)
  const lockedHours = pay.live ? lockedRefundHours(t) : null;
  const deadline = pay.office
    ? null
    : pay.live
    ? lockedHours != null && lockedHours > 0
      ? refundDeadlineAt(t.book_time, lockedHours)
      : null
    : refundDeadlineAt(t.book_time, pay.hours);
  const visitPassed = Number.isFinite(visitMs) && now > visitMs;
  const freeCancel = !!deadline && now < deadline.ms;
  const justBooked = props.justBooked ?? wasJustBooked(props.bookId ?? t.book_id, now);
  const phase = receiptPhase({
    now,
    visitMs,
    justBooked: justBooked && props.viewer !== 'link',
    deleted: !!t.is_deleted,
    status: t.book_status,
    live: !!props.live,
  });
  const data = {
    phase,
    ...props,
    t,
    pay,
    visit,
    visitMs,
    deadline,
    visitPassed,
    freeCancel,
    now,
    report,
    amount: <TomanPrice>{fa(pay.paid)}</TomanPrice>,
    patient: [t.patient?.name, t.patient?.family].filter(Boolean).join(' '),
    service: t.services?.[0]?.title,
  };
  return (
    <>
      {design === 'gemini' ? <GeminiReceipt {...data} /> : <TimeFirstReceipt {...data} />}
      {report.modal}
    </>
  );
}

type Pay = { paid: number; office: boolean; hours: number; live?: boolean; paidOnline?: boolean; pending?: boolean; officeLive?: boolean };

type Data = ReceiptRedesignProps & {
  phase: ReceiptPhase;
  t: any;
  pay: Pay;
  visit: ReturnType<typeof visitParts>;
  visitMs: number;
  deadline: ReturnType<typeof refundDeadlineAt>;
  visitPassed: boolean;
  freeCancel: boolean;
  now: number;
  report: ReturnType<typeof useSecondPaymentReport>;
  amount: React.ReactNode;
  patient: string;
  service?: string;
};

/* ---------- design A: Gemini's «فاکتور نوین», with real data ---------- */

function GeminiReceipt(d: Data) {
  const { t, pay, visit, deadline, report } = d;
  const row = 'py-2.5 flex items-center justify-between gap-3 text-sm';
  return (
    <div
      className="overflow-hidden bg-white border border-solid rounded-2xl border-slate-200 shadow-[0_2px_14px_rgba(15,23,42,0.04)]"
      data-testid="receipt-design-gemini"
    >
      {/* payment */}
      {pay.office ? (
        <div className="p-3.5 bg-amber-50/70 border-0 border-b border-solid border-amber-200/70">
          <span className="text-sm font-extrabold text-slate-900">پرداخت در مطب، روز ویزیت: {d.amount}</span>
        </div>
      ) : (
        <div className="p-3.5 bg-[#F2FBF7] border-0 border-b border-solid border-emerald-200/70">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="flex items-center justify-center w-4 h-4 text-white rounded-full bg-emerald-600 shrink-0">
                {Icon.check()}
              </span>
              <span className="text-[13px] font-extrabold text-slate-900">{d.amount} آنلاین پرداخت شد</span>
            </div>
            <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-md shrink-0">تسویه کامل</span>
          </div>
          <p className="mt-1 pr-5 text-[13px] font-extrabold text-emerald-900">در مطب چیزی برای ویزیت پرداخت نمی‌کنید.</p>
          {!report.sent && (
            <button type="button" onClick={report.open} className="flex items-center gap-0.5 mt-2 pr-5 text-xs font-bold text-primary">
              <span>{REPORT_LINK}</span>
              {Icon.chevron('w-3.5 h-3.5')}
            </button>
          )}
          {report.sent && <div className="mt-2 pr-5">{report.sentNote}</div>}
        </div>
      )}

      {/* time + cancel deadline */}
      <div className="p-3.5 space-y-2.5 border-0 border-b border-solid border-slate-100">
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500">زمان حضور در مطب</span>
          <span className="flex items-center gap-1 font-extrabold text-slate-900">
            {visit ? `${visit.day} ${visit.year} • ساعت ${visit.time}` : t.book_time_string}
          </span>
        </div>
        {deadline && (
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 border border-solid bg-slate-50 border-slate-200/80 rounded-xl">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 shrink-0">{Icon.clock()}</span>
              <div>
                <span className="block text-xs font-bold text-slate-800">مهلت لغو با بازگشت کل پول:</span>
                <span className="block mt-0.5 text-[11px] text-slate-500">
                  تا {fa(pay.hours)} ساعت قبل از نوبت (تا ساعت <b className="font-extrabold text-slate-800">{deadline.time}</b>)
                </span>
              </div>
            </div>
            <span
              className={`text-[11px] font-bold px-2 py-1 rounded-md shrink-0 ${
                d.freeCancel ? 'text-emerald-800 bg-emerald-100/80' : 'text-slate-500 bg-slate-200/70'
              }`}
            >
              {d.freeCancel ? `تا ${deadline.day}، ${deadline.time}` : 'مهلت گذشته'}
            </span>
          </div>
        )}
        <div className="flex items-center gap-2 px-2.5 py-2 border border-solid rounded-lg bg-amber-50/60 border-amber-200/50">
          <span className="text-amber-600 shrink-0">{Icon.info('w-3.5 h-3.5')}</span>
          <p className="text-[11px] leading-5 text-slate-600">{OFFICE_TIME_NOTE}</p>
        </div>
      </div>

      {/* details, no doctor name (it is on the doctor card above) */}
      <div className="px-3.5 divide-y divide-solid divide-x-0 divide-slate-100">
        {t.reference_code && (
          <div className={row}>
            <span className="text-slate-500">کد پیگیری</span>
            <Copy value={String(t.reference_code)}>
              <span className="font-extrabold text-slate-900">{t.reference_code}</span>
            </Copy>
          </div>
        )}
        {d.patient && (
          <div className={row}>
            <span className="text-slate-500">نام مراجعه‌کننده</span>
            <span className="font-medium text-slate-800">
              {d.patient}
              {d.service ? ` (${d.service})` : ''}
            </span>
          </div>
        )}
        {t.center?.name && (
          <div className={row}>
            <span className="text-slate-500 shrink-0">نام مرکز</span>
            <span className="font-medium text-slate-800 text-left">{t.center.name}</span>
          </div>
        )}
        {t.center?.display_number && (
          <div className={row}>
            <span className="text-slate-500">تماس با مرکز درمانی</span>
            <a
              href={`tel:${t.center.display_number}`}
              className="px-3.5 py-1 text-xs font-bold bg-white border border-solid rounded-lg border-primary/40 text-primary"
            >
              {t.center.display_number}
            </a>
          </div>
        )}
        {t.center?.address && (
          <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
            <span className="text-slate-500 shrink-0">آدرس مرکز</span>
            <span className="text-xs font-medium leading-5 text-left text-slate-700 max-w-[220px]">{t.center.address}</span>
          </div>
        )}
        <div className={row}>
          <span className="text-slate-500">لینک قبض نوبت</span>
          <ReceiptLinkValue link={d.receiptLink} onBuild={d.onBuildReceiptLink} />
        </div>
        <div className="py-2.5">
          <RulesAccordion title="قوانین و راهنمای مراجعه" rules={d.rules} />
        </div>
      </div>
    </div>
  );
}

/* ---------- design B (mine): one ticket ---------- */

/**
 * Rules this follows (Mohammad's notes on the earlier rounds, 2026-11-11: big headings for nothing, too much
 * text, badly written text, wrong icons):
 * - type: three sizes only (15 / 13 / 12), weights 600 / 500 / 400 — no display numbers;
 * - text: at most one short line per fact, plain spoken Persian;
 * - icons: one family (lucide, already in patient), one size (16), one stroke (1.75), one grey;
 * - one card, cut like a ticket: the visit on top, the money in the middle, the code at the stub.
 */
/**
 * The doctor's photo inside its round frame. A doctor with no photo (profile `user_id` null, so the photo address
 * is dead: pic.paziresh24.com answers 404) or a photo that fails to load shows a plain person icon, never an
 * empty circle (owner 2026-11-21: «عکس دکتر رو نشون نداد»).
 */
function DoctorAvatarImg({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed)
    return (
      <span className="flex items-center justify-center w-full h-full text-slate-400" data-testid="receipt-avatar-fallback">
        <User size={22} strokeWidth={1.5} aria-hidden />
      </span>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={src}
      alt=""
      className="object-cover w-full h-full"
      // a download swaps the photo for a moment (receiptShare.ts sameOriginLivePhotos): its failure is not the photo's
      onError={e => {
        if ((e.currentTarget as HTMLImageElement).dataset.exportSwap === 'true') return;
        setFailed(true);
      }}
    />
  );
}

const IC = { 'size': 16, 'strokeWidth': 1.75, 'aria-hidden': true } as const;

/** The tear between the parts of the ticket: a dashed line with a notch on each side. */
const Cut = () => (
  <div aria-hidden className="relative h-px">
    <span className="absolute -right-2 -top-2 w-4 h-4 rounded-full bg-white border border-solid border-slate-200" />
    <span className="absolute -left-2 -top-2 w-4 h-4 rounded-full bg-white border border-solid border-slate-200" />
    <span className="absolute inset-x-5 top-0 border-0 border-t-2 border-dotted border-slate-200" />
  </div>
);

/** One line of the receipt: label on the right, value on the left. */
/**
 * The office's numbers from the center's `display_number` (one field; some offices write two, e.g. «021… - 0912…»).
 * Split only on list separators — a hyphen inside one number («021-2233…») stays — and keep what can be dialed.
 */
export function officePhones(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  const latin = raw.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const out: string[] = [];
  for (const part of latin.split(/[,،؛;/|\n]|\s+-\s+|\s{2,}|\s+(?:و|یا)\s+/)) {
    const dial = part.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
    if (dial.replace('+', '').length >= 3 && !out.includes(dial)) out.push(dial);
  }
  return out;
}

/**
 * «تماس با مطب»: one number dials at once; two or more open a small list under the button, each a tel: link.
 */
function CallOfficeButton({ phones, className }: { phones: string[]; className: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const label = (
    <>
      <Phone {...IC} className="text-slate-500" />
      تماس با مطب
    </>
  );
  if (phones.length === 1)
    return (
      <a href={`tel:${phones[0]}`} className={className} data-testid="receipt-call">
        {label}
      </a>
    );
  return (
    <div ref={ref} className="relative flex flex-1">
      <button type="button" className={className} aria-expanded={open} onClick={() => setOpen(o => !o)} data-testid="receipt-call">
        {label}
      </button>
      {open && (
        <div
          className="absolute inset-x-0 z-10 p-1 bg-white border border-solid shadow-lg top-full mt-1 rounded-xl border-slate-200"
          data-testid="receipt-call-list"
        >
          {phones.map(p => (
            <a
              key={p}
              href={`tel:${p}`}
              onClick={() => setOpen(false)}
              className="flex items-center justify-center h-9 rounded-lg text-[13px] font-medium text-slate-700 active:bg-slate-50"
            >
              <bdi dir="ltr">{p}</bdi>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

const Row = ({ label, children, testId }: { label: string; children: React.ReactNode; testId?: string }) => (
  <div className="flex items-start justify-between gap-4 text-[13px] leading-6" data-testid={testId}>
    <span className="text-slate-500 shrink-0">{label}</span>
    <span className="font-medium text-left text-slate-900">{children}</span>
  </div>
);

/** A folded group, like today's «اطلاعات مراجعه‌کننده» and «قوانین». */
function Fold({
  title,
  children,
  testId,
  defaultOpen = false,
}: {
  title: string;
  children: React.ReactNode;
  testId?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex items-center justify-between w-full py-1 text-[13px] font-medium text-slate-800"
        data-testid={testId}
      >
        {title}
        <ChevronDown {...IC} className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="pt-2 space-y-2">{children}</div>}
    </div>
  );
}

function LivePatientFold({ name, nationalCode, cell }: { name?: string; nationalCode?: unknown; cell?: unknown }) {
  const [open, setOpen] = useState(false);
  const nc = nationalCode != null ? String(nationalCode).trim() : '';
  const mobile = cell != null ? mobileText(cell) : '';
  const hasDetails = Boolean(nc || mobile);
  if (!name && !hasDetails) return null;

  const detailRows = (
    <>
      {nc && (
        <div className="flex items-center justify-between gap-4 text-[12px] leading-5">
          <span className="text-slate-400 shrink-0">کدملی</span>
          <span className="font-medium text-left text-slate-700 tabular-nums">{nc}</span>
        </div>
      )}
      {mobile && (
        <div className="flex items-center justify-between gap-4 text-[12px] leading-5">
          <span className="text-slate-400 shrink-0">شماره موبایل</span>
          <span className="font-medium text-left text-slate-700 tabular-nums">{mobile}</span>
        </div>
      )}
    </>
  );

  return (
    <div className="pt-2 border-0 border-t border-solid border-slate-100" data-testid="receipt-patient">
      {hasDetails ? (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(o => !o)}
            className="flex items-center justify-between w-full text-[13px] leading-6 text-right"
            data-testid="receipt-patient-toggle"
          >
            <span className="text-slate-500 shrink-0">اطلاعات مراجع</span>
            <span className="inline-flex items-center gap-1 font-medium text-left text-slate-900">
              {name || (open ? 'بستن' : 'مشاهده')}
              <span data-share-hide="true" className="inline-flex">
                <ChevronDown {...IC} className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
              </span>
            </span>
          </button>
          {open ? (
            <div className="mt-1.5 space-y-1.5" data-testid="receipt-patient-details">
              {detailRows}
            </div>
          ) : (
            <div className="hidden mt-1.5 space-y-1.5" data-export-only="true" data-testid="receipt-patient-export">
              {detailRows}
            </div>
          )}
        </>
      ) : (
        <Row label="اطلاعات مراجع">{name}</Row>
      )}
    </div>
  );
}

function TimeFirstReceipt(d: Data) {
  const { t, pay, visit, report, deadline } = d;
  const ticketRef = useRef<HTMLDivElement>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareLink, setShareLink] = useState<ReceiptShareLink>({ status: 'loading' });
  const [downloading, setDownloading] = useState(false);
  const fileBase = `ghabz-nobat-${t.reference_code ?? t.book_id ?? ''}`;
  // the receipt's short link: the one already built, or built now without the page's own toast
  const loadShareLink = async () => {
    if (d.receiptLink?.status === 'ready' && d.receiptLink.url) return setShareLink({ status: 'ready', url: d.receiptLink.url });
    setShareLink({ status: 'loading' });
    const built = await Promise.resolve(d.onBuildReceiptLink?.({ silent: true })).catch(() => undefined);
    if (typeof built === 'string' && built) return setShareLink({ status: 'ready', url: built });
    // a build already running (reopened sheet): wait for the page's link instead of showing an error
    if (d.receiptLink?.status !== 'building') setShareLink({ status: 'error' });
  };
  // another receipt on the same page (Next keeps the page mounted): never keep the previous receipt's link
  const receiptKey = `${t.book_id ?? ''}/${t.reference_code ?? ''}`;
  useEffect(() => {
    setShareLink({ status: 'loading' });
    setShareOpen(false);
  }, [receiptKey]);
  useEffect(() => {
    if (d.receiptLink?.status === 'idle' && shareLink.status === 'ready') setShareLink({ status: 'loading' });
    if (d.receiptLink?.status === 'ready' && d.receiptLink.url && shareLink.status !== 'ready')
      setShareLink({ status: 'ready', url: d.receiptLink.url });
    if (d.receiptLink?.status === 'error' && shareLink.status === 'loading') setShareLink({ status: 'error' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.receiptLink?.status, d.receiptLink?.url]);
  const onShare = () => {
    setShareOpen(true);
    if (shareLink.status !== 'ready' || d.receiptLink?.status !== 'ready' || d.receiptLink.url !== shareLink.url) loadShareLink();
  };
  const onDownload = async () => {
    setDownloading(true);
    try {
      if (!(await downloadReceipt(ticketRef.current, fileBase))) toast.error('دانلود قبض انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setDownloading(false);
    }
  };
  const serviceNote = String(t.services?.[0]?.description ?? '').trim();
  const phones = officePhones(t.center?.display_number);
  // a placeholder address («-», «—», blanks) is no address
  const address = /[^\s\-–—_.]/.test(String(t.center?.address ?? '')) ? t.center.address : undefined;
  const loc = t.center?.location;
  const mapsHref =
    loc?.lat && loc?.lon
      ? `https://nshn.ir/?lat=${loc.lat}&lng=${loc.lon}`
      : address
      ? `https://maps.google.com/?q=${encodeURIComponent(address)}`
      : '';
  // the message a companion gets: who, when, where, and the way there — then the receipt link (the sheet adds it)
  const shareText = receiptShareText({
    doctor: oneDoctorTitle(d.doctor?.name || t.doctor?.display_name),
    when: visit ? `${visit.weekday} ${visit.day}، ساعت ${visit.time}` : t.book_time_string,
    center: t.center?.name,
    address,
    route: mapsHref,
  });
  const { phase } = d;
  const ahead = phase === 'booked' || phase === 'upcoming' || phase === 'soon';
  // live rollout: the patient is written out in the ticket (and the PDF); no year, no phone row (the «تماس با مطب» button dials), no calendar icon or «نوبت های من» (owner 2026-11-18)
  const live = !!pay.live;
  const patientRows = (
    <>
      {d.patient && <Row label="نام مراجعه‌کننده">{d.patient}</Row>}
      {t.patient?.national_code && <Row label="کدملی">{t.patient.national_code}</Row>}
      {t.patient?.cell && <Row label="شماره موبایل">{mobileText(t.patient.cell)}</Row>}
    </>
  );
  // live: compact single row by default (tap opens national code & mobile); export-only block keeps PDF complete
  const patientFold = live ? (
    <LivePatientFold name={d.patient} nationalCode={t.patient?.national_code} cell={t.patient?.cell} />
  ) : (
    <Fold title="اطلاعات مراجعه‌کننده" testId="receipt-patient">
      {patientRows}
    </Fold>
  );
  // like today's «نوبت مجدد» (the booking's own slug first; the resolved one only when the booking has none)
  const rebookSlug = t.doctor?.slug || d.doctorSlug;
  // the refund deadline: its date while open; «گذشته» only while the visit is still days away
  // live: the deadline is a rule, not a row (owner 2026-11-22: «مهلت لغو … اینجا نمیتونی بنویسی … بیمار گیج میشه … بزار یکی از قوانین باشه»)
  const showDeadline = !live && !pay.office && !!deadline && (phase === 'booked' || phase === 'upcoming') && (d.freeCancel || phase === 'upcoming');
  const lockedHours = live && !pay.office && phase !== 'cancelled' && phase !== 'passed' ? lockedRefundHours(t) : null;
  const STRIP: Record<ReceiptPhase, string> = {
    booked: 'bg-green-50 text-green-700',
    upcoming: 'bg-primary/5 text-primary',
    soon: 'bg-amber-50 text-amber-700',
    passed: 'bg-slate-50 text-slate-500',
    cancelled: 'bg-red-50 text-red-600',
  };
  const STRIP_ICON: Record<ReceiptPhase, React.ReactNode> = {
    booked: <CheckCircle2 {...IC} />,
    upcoming: <CalendarDays {...IC} />,
    soon: <Clock {...IC} />,
    passed: <Clock {...IC} />,
    cancelled: <XCircle {...IC} />,
  };
  // a brand that hides its terms (baseRules undefined) gets no «قوانین» section for this rule alone
  const rules = (d.baseRules ? [cancelRuleText(lockedHours, deadline), ...d.baseRules] : []).filter(Boolean) as string[];
  const bottomBtn =
    'flex items-center justify-center gap-1.5 h-10 rounded-xl border border-solid border-slate-200 bg-white text-sm font-medium disabled:opacity-60';
  const btn =
    'flex flex-1 items-center justify-center gap-1.5 h-9 rounded-lg border border-solid border-slate-200 bg-white text-[13px] font-medium text-slate-700';
  return (
    <div className="flex flex-col gap-3 pb-8 md:pb-0" data-testid="receipt-design-mine">
      <div
        ref={ticketRef}
        data-testid="receipt-ticket"
        className="overflow-hidden bg-white border border-solid rounded-2xl border-slate-200 shadow-[0_6px_24px_rgba(15,23,42,0.06)]"
      >
        {/* status */}
        {d.statusText !== undefined && (
          <div
            className={`flex items-center justify-center gap-1.5 py-2 text-[13px] font-medium ${STRIP[phase]}`}
            data-testid="receipt-status"
            data-phase={phase}
          >
            {STRIP_ICON[phase]}
            {statusLine(phase, d.now, d.visitMs, d.viewer)}
          </div>
        )}

        {/* doctor */}
        <div className="flex items-center gap-3 px-4 pt-4">
          {d.doctor?.name && (
            <>
              <span className="w-11 h-11 overflow-hidden rounded-full shrink-0 bg-slate-100">
                <DoctorAvatarImg src={d.doctor.avatar} />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-semibold truncate text-slate-900">{oneDoctorTitle(d.doctor.name)}</p>
                {d.doctor.expertise && <p className="mt-0.5 text-xs truncate text-slate-500">{d.doctor.expertise}</p>}
              </div>
            </>
          )}
        </div>

        {/* when */}
        <div className="px-4 pt-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-xs text-slate-500">زمان تقریبی نوبت</span>
              <p
                className={`mt-1 text-[15px] font-semibold ${
                  phase === 'cancelled' ? 'line-through text-slate-400' : phase === 'passed' ? 'text-slate-500' : 'text-slate-900'
                }`}
                data-testid="receipt-visit-time"
              >
                {visit ? `${visit.weekday} ${visit.day}، ساعت ${visit.time}` : t.book_time_string}
              </p>
            </div>
          </div>
          {ahead && (
            <p className="flex items-start gap-1.5 mt-2 text-xs leading-5 text-slate-500">
              <Info {...IC} size={14} className="mt-0.5 shrink-0 text-amber-500" />
              {OFFICE_TIME_NOTE}
            </p>
          )}
        </div>

        {/* where */}
        <div className="p-4 space-y-3">
          {(t.center?.name || address) && (
            <div className="flex gap-2">
              <MapPin {...IC} className="mt-1 shrink-0 text-slate-400" />
              <div className="min-w-0 text-[13px] leading-6">
                {t.center?.name && <span className="block font-medium text-slate-800">{t.center.name}</span>}
                {address && <span className="block text-xs leading-5 text-slate-500">{address}</span>}
              </div>
            </div>
          )}
          {/* the downloaded receipt has no buttons, so it carries the number itself; on screen the button dials (owner 2026-11-19) */}
          {phones.length > 0 && (
            <div className="hidden" data-export-only="true" data-testid="receipt-phone-export">
              {/* like the address above: an icon, then the number */}
              <div className="flex items-center gap-2">
                <Phone {...IC} className="shrink-0 text-slate-400" />
                <bdi dir="ltr" className="text-[13px] font-medium text-slate-800">
                  {phones.join('، ')}
                </bdi>
              </div>
            </div>
          )}
          {ahead && (phones.length > 0 || mapsHref) && (
            <div className="flex gap-2" data-share-hide="true">
              {phones.length > 0 && <CallOfficeButton phones={phones} className={btn} />}
              {mapsHref && (
                <a href={mapsHref} target="_blank" rel="noreferrer" className={btn}>
                  <Navigation {...IC} className="text-slate-500" />
                  مسیریابی
                </a>
              )}
            </div>
          )}
        </div>

        <Cut />

        {/* the invoice */}
        <div className="px-4 py-3 space-y-2" data-testid="receipt-money">
          {d.service && <Row label="خدمت">{d.service}</Row>}
          {/* some services carry the doctor's own note (the booking page shows it): kept under the service, quiet */}
          {serviceNote && (
            <p className="text-xs leading-5 text-slate-500" data-testid="receipt-service-note">
              {serviceNote}
            </p>
          )}
          {(!pay.live || (pay.paidOnline && pay.paid > 0)) && <Row label="حق ویزیت">{d.amount}</Row>}
          {pay.officeLive && !pay.paidOnline && phase !== 'cancelled' && (
            <Row label="حق ویزیت" testId="receipt-office-fee">
              {pay.paid > 0 ? (
                <>
                  {d.amount} <span className="text-xs font-normal text-slate-500">(پرداخت در مطب)</span>
                </>
              ) : (
                <span className="font-normal text-slate-500">پرداخت در مطب</span>
              )}
            </Row>
          )}
          {pay.live && pay.pending && phase !== 'cancelled' && !(pay.paidOnline && pay.paid > 0) && (
            <Row label="حق ویزیت" testId="receipt-pay-pending">
              <span className="font-normal text-slate-500">وضعیت پرداخت در حال بررسی</span>
            </Row>
          )}
          <PayLine d={d} />
          {showDeadline && (
            <Row label="مهلت لغو با بازگشت کامل وجه" testId="receipt-free-cancel">
              {d.freeCancel ? `تا ${deadline!.day}، ${deadline!.time}` : <span className="font-normal text-slate-400">گذشته است</span>}
            </Row>
          )}
          {ahead && t.center?.waiting_time && <Row label="میانگین زمان انتظار در مرکز">{t.center.waiting_time}</Row>}
        </div>

        {/* live: compact patient row by default (tap expands details; PDF export always includes full details) */}
        {live && patientFold && <div className="px-4 pb-3">{patientFold}</div>}

        <Cut />

        {/* the stub */}
        {t.reference_code && (
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-xs text-slate-500">کد پیگیری</span>
            <Copy value={String(t.reference_code)} className="items-center [&_svg]:!w-4 [&_svg]:!h-4 [&_svg]:text-slate-400">
              <span className="text-[13px] font-medium text-slate-900">{t.reference_code}</span>
            </Copy>
          </div>
        )}

        {/* share and a quiet download, right under the tracking code (not drawn into the PDF) */}
        {d.ready !== false && (
          <div className="flex gap-2 px-4 pb-4" data-share-hide="true">
            {phase !== 'cancelled' && (
              <button type="button" className={`${bottomBtn} flex-1 text-slate-700`} onClick={onShare} data-testid="receipt-share">
                <Share2 {...IC} size={18} className="text-slate-500" />
                اشتراک‌گذاری قبض
              </button>
            )}
            <button
              type="button"
              aria-label="دانلود قبض"
              title="دانلود قبض"
              className={`${bottomBtn} text-slate-500 ${phase === 'cancelled' ? 'flex-1' : 'w-10 shrink-0'}`}
              disabled={downloading}
              onClick={onDownload}
              data-testid="receipt-download"
            >
              {downloading ? <Loader2 {...IC} size={18} className="animate-spin" /> : <Download {...IC} size={18} />}
              {phase === 'cancelled' && 'دانلود قبض'}
            </button>
          </div>
        )}
      </div>

      <Modal name="receipt-share" noHeader isOpen={shareOpen} onClose={() => setShareOpen(false)}>
        <ReceiptShareSheet
          doctor={oneDoctorTitle(d.doctor?.name || t.doctor?.display_name)}
          avatar={d.doctor?.avatar}
          when={visit ? `${visit.weekday} ${visit.day}، ساعت ${visit.time}` : t.book_time_string}
          center={t.center?.name}
          title="قبض نوبت پذیرش۲۴"
          text={shareText}
          link={shareLink}
          onRetry={loadShareLink}
          onClose={() => setShareOpen(false)}
        />
      </Modal>

      {/* folded, as today */}
      {(!live || rules.length > 0) && (
        <div className="px-4 py-3 space-y-2 bg-white border border-solid rounded-2xl border-slate-200">
          {!live && patientFold}
          {rules.length > 0 && (
            <div className={live ? undefined : 'pt-2 border-0 border-t border-solid border-slate-100'}>
              <Fold title="قوانین" testId="receipt-rules">
                <ul className="space-y-2 text-xs leading-6 text-slate-600">
                  {rules.map((r, i) => (
                    <li key={i} className="flex gap-2">
                      <span aria-hidden className="mt-2.5 w-1 h-1 rounded-full bg-slate-400 shrink-0" />
                      <span dangerouslySetInnerHTML={{ __html: r }} />
                    </li>
                  ))}
                </ul>
              </Fold>
            </div>
          )}
        </div>
      )}

      {/* a visit that is over or cancelled is not a dead end: the way on is the same doctor again */}
      {(phase === 'passed' || phase === 'cancelled') && rebookSlug && (
        <a
          href={`/dr/${rebookSlug}/`}
          className="flex items-center justify-center w-full gap-1.5 h-11 rounded-xl border border-solid border-primary/30 bg-white text-sm font-medium text-primary"
          data-testid="receipt-rebook"
        >
          <CalendarPlus {...IC} size={18} />
          {`نوبت دوباره از ${oneDoctorTitle(d.doctor?.name || t.doctor?.display_name) || 'همین پزشک'}`}
        </a>
      )}

      {/* cancelling: the page's own flow (a logged-out link visitor is asked to log in); the money is told in the cancel sheet */}
      {d.actions?.onCancel && ahead && d.ready !== false && (
        <button
          type="button"
          className={`${bottomBtn} !h-11 w-full border-red-200 text-red-600`}
          onClick={d.actions.onCancel}
          data-testid="receipt-cancel"
        >
          <CloseIcon width={18} height={18} />
          لغو نوبت
        </button>
      )}
    </div>
  );
}

/**
 * The line under «حق ویزیت». Paid online: before the visit it reassures («… در مطب هزینه‌ای ندارید»); from the
 * last hour on it asks Mohammad's question instead, with the same support report as today. Paid at the office:
 * a plain reminder until the visit. Nothing once the booking is cancelled.
 */
const FEE_REPORT_MAX_AGE_MS = 90 * 24 * 3600 * 1000;
/** how long before the visit «گزارش دهید» appears (owner 2026-11-22) */
export const FEE_REPORT_LEAD_MS = 2 * HOUR;

/** Link to «گزارش مبلغ متفاوت در مطب» for the booking's own patient, from two hours before the visit and within 90 days after (what the backend accepts). */
export function feeReportHref(d: { t: any; viewer?: 'owner' | 'link'; bookId?: unknown; visitMs: number; now: number }): string | null {
  if (d.viewer === 'link') return null;
  const code = d.t?.reference_code;
  if (code == null || code === '') return null;
  // from two hours before the visit (owner 2026-11-22: «باید برابر زمان 2 ساعت باشه قبل از ویزیت») until 90 days after it
  if (!Number.isFinite(d.visitMs) || d.now < d.visitMs - FEE_REPORT_LEAD_MS || d.now - d.visitMs > FEE_REPORT_MAX_AGE_MS) return null;
  const ref = String(d.bookId ?? d.t?.book_id ?? '').slice(0, 64);
  const okRef = /^[A-Za-z0-9_.:-]{1,64}$/.test(ref);
  return `/visit-fee-report/?tracking_code=${encodeURIComponent(String(code))}&source=receipt${
    okRef ? `&source_ref=${encodeURIComponent(ref)}` : ''
  }`;
}

/** «9101575900» → «09101575900»: the API drops the leading zero of an Iranian mobile */
export const mobileText = (cell: unknown) => {
  const s = String(cell ?? '').trim();
  return /^9\d{9}$/.test(s) ? `0${s}` : s;
};

function PayLine({ d }: { d: Data }) {
  const { phase, pay, report } = d;
  if (phase === 'cancelled') return null;
  // live: from two hours before the visit (and within the 90 days the backend accepts) the question links to
  // /visit-fee-report; only for the booking's own patient (a shared-link viewer is not the owner)
  const reportWindow = !!pay.live && (phase === 'soon' || phase === 'passed' || d.now >= d.visitMs - FEE_REPORT_LEAD_MS);
  // only for a new-payment booking, as before the receipt was widened to every in-person booking
  const href = reportWindow && isNewPaymentBooking(d.t, d.bookId) ? feeReportHref(d) : null;
  // no link (shared-link viewer, an older booking): before the visit the lines below still speak; at or after it, nothing
  if (reportWindow && !href && (phase === 'soon' || phase === 'passed')) return null;
  if (href) {
    return (
      <p className="flex items-center justify-between gap-2 text-xs text-slate-600" data-testid="receipt-pay-note">
        <span className="flex items-center gap-1.5">
          <Wallet {...IC} size={14} className="text-slate-400" />
          {REPORT_QUESTION}
        </span>
        <a href={href} className="font-medium shrink-0 text-primary" data-testid="receipt-fee-report">
          گزارش دهید
        </a>
      </p>
    );
  }
  // live, paid in the office: before the visit the patient is told this is the real amount and nothing else is due
  if (pay.officeLive && !pay.paidOnline && (phase === 'booked' || phase === 'upcoming'))
    return (
      <div className="flex flex-col gap-1.5 text-xs leading-5 text-amber-800" data-testid="receipt-office-note">
        <p className="flex items-start gap-1.5">
          <Wallet {...IC} size={14} className="mt-[3px] shrink-0" />
          <span>حق ویزیت را روز مراجعه در مطب می‌پردازید.</span>
        </p>
      </div>
    );
  // live before the visit: a reassurance only when the backend says it was paid online; no office line
  if (pay.live && (!pay.paidOnline || (phase !== 'booked' && phase !== 'upcoming'))) return null;
  if (pay.office) {
    if (phase === 'passed') return null;
    return (
      <p className="flex items-center gap-1.5 text-xs text-amber-700" data-testid="receipt-pay-note">
        <Wallet {...IC} size={14} />
        حق ویزیت روز مراجعه در مطب پرداخت می‌شود
      </p>
    );
  }
  // before the visit: reassurance; at the office (≤1h) and after: the question and its report
  if (phase === 'booked' || phase === 'upcoming')
    return (
      <p className="flex items-start gap-1.5 text-[11px] leading-5 tracking-tight text-green-700" data-testid="receipt-pay-note">
        <CheckCircle2 {...IC} size={14} className="mt-[3px] shrink-0" />
        حق ویزیت پرداخت شده، در مطب هزینه‌ای بابت آن نمی‌پردازید
      </p>
    );
  if (report.sent) return <p data-testid="receipt-pay-note">{report.sentNote}</p>;
  return (
    <p className="flex items-center justify-between gap-2 text-xs text-slate-600" data-testid="receipt-pay-note">
      <span className="flex items-center gap-1.5">
        <Wallet {...IC} size={14} className="text-slate-400" />
        {REPORT_QUESTION}
      </span>
      <button type="button" className="font-medium shrink-0 text-primary" onClick={report.open} data-testid="receipt-report">
        گزارش دهید
      </button>
    </p>
  );
}

/** The share message: the profile's share carries it as `text`, the sheet adds the receipt link after it. */
export function receiptShareText(p: { doctor?: string; when?: string; center?: string; address?: string; route?: string }): string {
  return [
    p.doctor ? `نوبت ${p.doctor}` : 'نوبت پذیرش۲۴',
    p.when,
    [p.center, p.address].filter(Boolean).join('، '),
    p.route ? `مسیریابی: ${p.route}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** What the cancel sheet needs to tell about the money (the same preview pay facts the ticket shows). */
export function useReceiptCancelInfo(turnData: any, nowMs?: number, live?: boolean) {
  const pay = useReceiptPayment(live ? undefined : turnData?.doctor?.slug);
  const now = useNow(nowMs, !!turnData);
  if (!turnData) return null;
  // live: who and when only; the money is the backend policy's alone
  if (live || !pay)
    return live
      ? {
          live: true,
          office: false,
          amount: 0,
          refundable: false,
          deadline: null,
          visit: visitParts(turnData.book_time),
          doctor: oneDoctorTitle(turnData.doctor?.display_name),
        }
      : null;
  const deadline = pay.office ? null : refundDeadlineAt(turnData.book_time, pay.hours);
  return {
    live: false,
    office: pay.office,
    amount: pay.paid,
    refundable: !pay.office && !!deadline && now < deadline.ms,
    deadline: deadline ? { day: deadline.day, time: deadline.time } : null,
    visit: visitParts(turnData.book_time),
    doctor: oneDoctorTitle(turnData.doctor?.display_name),
  };
}

/**
 * The cancel sheet of the redesigned receipt: one question, one sentence about the money, two buttons. Opened by
 * «لغو نوبت»; the page keeps its own cancel flow (refund destination choice as `children`, the same API call).
 * `refundable` from the page's cancellation policy wins over the preview's deadline when the page has it.
 */
export type ReceiptCancelPolicy = { isPaid: boolean; refundable: boolean } | 'loading';

/**
 * What the page hands the cancel sheet as the backend policy: exactly where today's dialog speaks about the money
 * (server_id ≠ 1); for server_id 1 nothing (today's dialog says nothing about a refund there).
 */
export function redesignCancelPolicy(
  serverId: unknown,
  loading: boolean,
  data?: { is_paid?: unknown; refundable?: unknown } | null,
): ReceiptCancelPolicy | undefined {
  if (serverId == 1) return undefined;
  if (loading || !data) return 'loading';
  return { isPaid: !!data.is_paid, refundable: !!data.refundable };
}

/**
 * The money sentence, one only. The backend's cancellation policy wins when the page has it (no sample amount:
 * the policy says paid or not and refundable or not); while it loads, no sentence (never a guess); without a
 * policy (preview sample) the sample, so it agrees with the ticket. Hidden when the refund-destination choice
 * below already says where the money goes.
 */
/**
 * The money line: one per state, the same words whether the amount is known (preview sample) or not (the backend
 * policy says only paid / refundable). Nothing paid online (paid at the office, or not paid) → no line at all.
 */
export function cancelMoneyText(
  info: ReturnType<typeof useReceiptCancelInfo>,
  policy?: ReceiptCancelPolicy,
): { kind: 'refund' | 'lost'; text: string; sub: string } | null {
  if (policy === 'loading') return null;
  let refundable: boolean;
  let amount = '';
  if (policy) {
    if (!policy.isPaid) return null;
    refundable = policy.refundable;
  } else {
    if (!info || info.office || info.live) return null;
    refundable = info.refundable;
    amount = `${fa(info.amount)} تومان`;
  }
  return refundable
    ? {
        kind: 'refund',
        text: amount ? `${amount} به حساب شما برمی‌گردد` : 'مبلغ پرداختی به حساب شما برمی‌گردد',
        sub: 'زمان واریز به بانک شما بستگی دارد.',
      }
    : {
        kind: 'lost',
        text: amount ? `مبلغ پرداختی (${amount}) قابل بازگشت نیست` : 'مبلغ پرداختی قابل بازگشت نیست',
        sub: 'مهلت لغو با بازگشت وجه به پایان رسیده است.',
      };
}

/**
 * The cancel sheet: who and when, as a question; the money in one tinted line only when something was paid
 * online; two stacked choices.
 */
export function ReceiptCancelSheet(props: {
  info: ReturnType<typeof useReceiptCancelInfo>;
  avatar?: string;
  policy?: ReceiptCancelPolicy;
  /** the refund-destination choice is shown below and speaks for the money */
  hideMoney?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  const { info } = props;
  const when = info?.visit ? `${info.visit.weekday} ${info.visit.day}، ساعت ${info.visit.time}` : '';
  const m = props.hideMoney ? null : cancelMoneyText(info, props.policy);
  return (
    <div className="flex flex-col gap-4" data-testid="receipt-cancel-sheet">
      <div className="flex items-center justify-between">
        <p className="text-base font-semibold text-slate-900">این نوبت لغو شود؟</p>
        <button
          type="button"
          aria-label="بستن"
          className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-100 text-slate-500"
          onClick={props.onClose}
        >
          <CloseIcon width={16} height={16} />
        </button>
      </div>

      {(info?.doctor || when) && (
        <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50" data-testid="receipt-cancel-visit">
          <span className="w-10 h-10 overflow-hidden rounded-full shrink-0 bg-slate-200">
            <DoctorAvatarImg src={props.avatar} />
          </span>
          <div className="min-w-0">
            {info?.doctor && <p className="text-sm font-semibold truncate text-slate-900">{info.doctor}</p>}
            {when && <p className="mt-0.5 text-xs text-slate-600">{when}</p>}
          </div>
        </div>
      )}

      {m && (
        <div
          className={`flex items-start gap-2.5 p-3 rounded-xl ${
            m.kind === 'refund' ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-800'
          }`}
        >
          {m.kind === 'refund' ? (
            <CheckCircle2 {...IC} size={18} className="mt-0.5 shrink-0" />
          ) : (
            <Info {...IC} size={18} className="mt-0.5 shrink-0" />
          )}
          <div className="min-w-0">
            <p className="text-[13px] font-semibold" data-testid="receipt-cancel-money">
              {m.text}
            </p>
            <p className="mt-0.5 text-xs leading-5 opacity-80" data-testid="receipt-cancel-money-sub">
              {m.sub}
            </p>
          </div>
        </div>
      )}

      {props.children}

      <div className="flex flex-col gap-1 pt-1">
        <button
          type="button"
          className="flex items-center justify-center w-full gap-1.5 h-12 rounded-xl bg-red-600 text-sm font-semibold text-white disabled:opacity-60"
          disabled={props.loading}
          onClick={props.onConfirm}
          data-testid="receipt-cancel-confirm"
        >
          {props.loading && <Loader2 {...IC} size={18} className="animate-spin" />}
          بله، لغو شود
        </button>
        <button
          type="button"
          className="flex items-center justify-center w-full text-sm font-medium h-11 rounded-xl text-slate-600"
          onClick={props.onClose}
          data-testid="receipt-cancel-keep"
        >
          نوبت بماند
        </button>
      </div>
    </div>
  );
}

/** Whether a redesigned receipt replaces today's for this booking (preview flag + ?receipt_design=, in-person only). */
export function useReceiptRedesign(
  turnData: any,
  centerId: string | undefined,
  loading?: boolean,
  /** this booking was made through the new payment in this browser (receiptLuthuliRollout.ts isNewPaymentBooking) */
  rolloutOn?: boolean,
): ReceiptRedesignMode | null {
  const design = useReceiptDesign();
  const inPerson = centerId !== '5532' && !turnData?.is_online_visit;
  const live = inPerson && rolloutOn === true;
  // a rolled-out office is always real data, even in a browser with the sample preview on (owner 2026-11-17:
  // «همه چیز باید واقعی و درست باشه»); the sample preview only for offices outside the rollout
  const pay = useReceiptPayment(inPerson && !live ? turnData?.doctor?.slug : undefined);
  const mode: ReceiptRedesignMode | null = live ? 'live' : design !== 'today' && pay ? design : null;
  if (!mode || loading || !turnData) return null;
  // a cancelled booking keeps today's receipt in «gemini» (it has no cancelled state); «mine» shows it
  if (turnData.is_deleted && mode === 'gemini') return null;
  // a booking request (not yet a booking) keeps today's receipt: its own status, buttons and «لغو درخواست»
  if (turnData.is_book_request || turnData.book_status === 'requested' || turnData.services?.[0]?.service_type_id == 9) return null;
  return mode;
}

/**
 * The locked cancellation rule as one plain sentence for «قوانین»: until N hours before the visit the whole amount comes
 * back, after that nothing. null when there is no such rule (not prepaid, no or partial rule).
 */
export function cancelRuleText(hours: number | null | undefined, deadline?: { day: string; time: string } | null): string | null {
  if (hours == null || !(hours > 0)) return null;
  const when = deadline ? ` (یعنی تا ${deadline.day}، ساعت ${deadline.time})` : '';
  return `اگر نوبت را تا ${fa(hours)} ساعت قبل از زمان نوبت${when} لغو کنید، کل مبلغ پرداختی به شما برمی‌گردد. بعد از آن، با لغو نوبت مبلغی برنمی‌گردد.`;
}
