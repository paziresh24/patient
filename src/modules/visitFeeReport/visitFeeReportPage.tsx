import classNames from '@/common/utils/classNames';
import { picUserImageUrl } from '@/common/utils/picUserImageUrl';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarX2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Info,
  Loader2,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  amountInWords,
  createReport,
  DoctorReason,
  formatAmount,
  getReport,
  listReportableBookings,
  MAX_NOTE_LENGTH,
  parseAmount,
  pickDefaultBooking,
  REASON_OPTIONS,
  replaceReport,
  Report,
  ReportableBooking,
  safeSource,
  safeSourceRef,
  validateAmount,
  VisitFeeReportError,
  withdrawReport,
} from './visitFeeReport';

/**
 * «گزارش مبلغ متفاوت در مطب» — طرح محمد (2026-11-16). یک کارت با سربرگِ «گزارش مغایرت تعرفه»؛
 * نوبتِ لینک فقط اگر در فهرست و گزارش‌نشده باشد انتخاب می‌شود؛ اگر گزارش شده، مستقیم نمای «ثبت شد» همان گزارش؛
 * اگر در فهرست نیست، هیچ نوبتی خودکار انتخاب نمی‌شود و بنر می‌گوید (تا گزارش به پزشکِ اشتباه نرود).
 */

type View = 'form' | 'done' | 'withdrawn';

const visitWhen = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const date = d.toLocaleDateString('fa-IR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Tehran' });
  const time = d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Tehran' });
  return `${date} • ساعت ${time}`;
};

const shortId = (id: string) => {
  const h = id.replace(/-/g, '').slice(0, 8).toUpperCase();
  return `${h.slice(0, 4)}-${h.slice(4)}`;
};

const reasonLabel = (r: DoctorReason | null, text: string | null) =>
  r === 'other' && text ? text : REASON_OPTIONS.find(o => o.value === r)?.label ?? null;

/** محمد (2026-11-26): برای کلینیک‌ها doctor_name گاهی خالی می‌آید؛ «پزشکِ» بی‌نام بد است — نامِ مرکز را نشان بده. */
const bookingTitle = (b: { doctor_name: string | null; center_name: string | null }): string =>
  b.doctor_name?.trim() || b.center_name?.trim() || 'پزشک';

const CARD = 'bg-white rounded-lg border border-slate-200 shadow-[0_2px_14px_rgba(15,23,42,0.035)] overflow-hidden';
const BTN_PRIMARY =
  'h-11 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 text-white font-semibold text-[13px] rounded-lg transition-colors flex items-center justify-center gap-1.5';

/** سرور عکس پزشک را نمی‌دهد؛ حرف اول نام. */
/** عکسِ پزشک مثلِ قبض (picUserImageUrl از شناسهٔ کاربریِ پزشک)؛ بی‌شناسه یا خطای عکس ⇒ حرفِ اولِ نام. */
const DoctorAvatar = ({ name, userId, size = 'md' }: { name: string | null; userId?: string | null; size?: 'sm' | 'md' }) => {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [userId]);
  const box = size === 'sm' ? 'w-9 h-9 text-[12px]' : 'w-11 h-11 text-[14px]';
  const id = userId && /^[0-9]{1,18}$/.test(String(userId)) ? String(userId) : null;
  if (id && !broken)
    return (
      <img
        src={picUserImageUrl(id)}
        alt=""
        aria-hidden
        onError={() => setBroken(true)}
        className={classNames('rounded-full object-cover shrink-0 ring-1 ring-slate-200 bg-slate-100', box)}
        data-testid="vfr-avatar-img"
      />
    );
  return (
    <div
      aria-hidden
      className={classNames(
        'rounded-full bg-blue-50 text-blue-600 font-bold flex items-center justify-center shrink-0 ring-1 ring-slate-200',
        box,
      )}
    >
      {(name ?? '').replace(/^دکتر\s+/, '').charAt(0) || '؟'}
    </div>
  );
};

const Shell = ({ children }: { children: React.ReactNode }) => (
  <div className="w-full max-w-[480px] px-4 pt-6 pb-10 mx-auto" data-testid="visit-fee-report">
    {children}
  </div>
);

/**
 * محمد (2026-11-26): «تغییر نوبت» به‌جای بازشدنِ لیست وسطِ کارت، مودال باز می‌کند:
 * موبایل باتم‌شیت با دستگیره، دسکتاپ مودالِ مرکزی؛ اسکرولِ داخلی سقف‌دار (82dvh) و قفلِ پس‌زمینه.
 */
const BookingPicker = ({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) => {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    }; 
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="بستن" onClick={onClose} className="absolute inset-0 bg-slate-900/40" />
      <div
        className="relative w-full sm:max-w-[440px] bg-white rounded-t-2xl sm:rounded-xl shadow-[0_-8px_40px_rgba(15,23,42,0.18)] max-h-[82vh] flex flex-col"
        style={{ maxHeight: '82dvh' }}
      >
        <div aria-hidden className="sm:hidden pt-2 pb-1 flex justify-center shrink-0">
          <span className="w-10 h-1 rounded-full bg-slate-200" />
        </div>
        <div className="shrink-0 flex items-start justify-between gap-2 px-4 pt-2 sm:pt-4 pb-3 border-b border-slate-100">
          <div className="text-[13.5px] font-bold text-slate-900 pt-1">{title}</div>
          <button
            type="button"
            aria-label="بستن"
            onClick={onClose}
            className="shrink-0 -ml-1 w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 py-3">{children}</div>
      </div>
    </div>
  );
};

export const VisitFeeReportPage = () => {
  const router = useRouter();
  const isLogin = useUserInfoStore(s => s.isLogin);
  const pending = useUserInfoStore(s => s.pending);
  const userId = useUserInfoStore(s => s.info?.id);

  const [bookings, setBookings] = useState<ReportableBooking[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [unmatched, setUnmatched] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [amountRaw, setAmountRaw] = useState('');
  const [reason, setReason] = useState<DoctorReason | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [editing, setEditing] = useState(false);
  const [view, setView] = useState<View>('form');
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [initialised, setInitialised] = useState(false);

  const source = useMemo(() => safeSource(router.query?.source), [router.query?.source]);
  const sourceRef = useMemo(() => safeSourceRef(router.query?.source_ref), [router.query?.source_ref]);
  const wanted = typeof router.query?.tracking_code === 'string' && router.query.tracking_code ? router.query.tracking_code : null;
  const amount = parseAmount(amountRaw);

  // بدون لاگین ⇒ صفحهٔ ورود، و بعد از ورود برگشت به همین صفحه (با همان query)
  useEffect(() => {
    if (pending || !router.isReady) return;
    if (!isLogin || !userId) router.replace(`/login?redirect_url=${encodeURIComponent(router.asPath)}`);
  }, [pending, isLogin, userId, router]);

  const opening = useRef<string | null>(null);
  const openExisting = useCallback(async (b: ReportableBooking) => {
    if (!b.report_id || opening.current) return;
    opening.current = b.report_id;
    setSubmitError(null);
    try {
      const r = await getReport(b.report_id);
      setReport(r);
      setEditing(false);
      setConfirmWithdraw(false);
      setView(r.status === 'withdrawn' ? 'withdrawn' : 'done');
    } catch (e) {
      setSubmitError(e instanceof VisitFeeReportError ? e.message : 'گزارش باز نشد؛ دوباره تلاش کنید.');
    } finally {
      opening.current = null;
    }
  }, []);

  const load = useCallback(async () => {
    if (!userId) return null;
    setLoadFailed(false);
    try {
      const items = await listReportableBookings(userId);
      setBookings(items);
      setSelected(prev => (prev && items.some(i => i.tracking_code === prev && !i.reported) ? prev : null));
      return items;
    } catch {
      setLoadFailed(true);
      return null;
    }
  }, [userId]);

  /** بعد از ثبت/ویرایش/پس‌گرفتن: فهرست بی‌صدا تازه شود؛ خطایش نتیجهٔ موفق را نپوشاند. */
  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const items = await listReportableBookings(userId);
      setBookings(items);
      setSelected(prev => (prev && items.some(i => i.tracking_code === prev && !i.reported) ? prev : null));
    } catch {
      /* the list stays as it was */
    }
  }, [userId]);

  // بار اول: تصمیم بر اساس نوبتِ لینک
  const init = useCallback(async () => {
    const items = await load();
    if (!items) return;
    const linked = wanted ? items.find(i => i.tracking_code === wanted) : undefined;
    if (wanted && !linked) {
      setUnmatched(true);
      setSelected(null);
      setExpanded(true);
    } else if (linked?.reported) {
      await openExisting(linked);
    } else {
      setSelected(pickDefaultBooking(items, wanted)?.tracking_code ?? null);
    }
    setInitialised(true);
  }, [load, wanted, openExisting]);

  useEffect(() => {
    if (isLogin && userId && router.isReady) void init();
  }, [isLogin, userId, router.isReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const fillFrom = (r: Report) => {
    setAmountRaw(formatAmount(r.reported_amount_toman));
    setReason(r.doctor_reason);
    setReasonText(r.doctor_reason_text ?? '');
    setAmountError(null);
  };

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitting) return;
    setSubmitError(null);
    const bErr = !editing && !selected ? 'یک نوبت انتخاب کنید.' : null;
    const aErr = validateAmount(amount);
    setBookingError(bErr);
    setAmountError(aErr);
    if (bErr) setExpanded(true);
    if (aErr || bErr) return;
    setSubmitting(true);
    const trackingCode = editing && report ? report.tracking_code : (selected as string);
    const fromLink = !wanted || trackingCode === wanted;
    const answers =
      editing && report
        ? {
            trackingCode,
            amountToman: amount,
            reason,
            reasonText,
            source: safeSource(report.source),
            sourceRef: safeSourceRef(report.source_ref ?? undefined),
          }
        : { trackingCode, amountToman: amount, reason, reasonText, source, sourceRef: fromLink ? sourceRef : undefined };
    try {
      const saved = editing && report ? await replaceReport(report.id, answers) : await createReport(answers);
      setReport(saved);
      setEditing(false);
      setView('done');
      void refresh();
    } catch (err) {
      if (err instanceof VisitFeeReportError) {
        setSubmitError(err.message);
        if (err.code === 'already_reported') void refresh();
        if (err.code === 'report_locked' && editing && report) void showLocked(report.id, err.message);
      } else setSubmitError('در ثبت گزارش مشکلی پیش آمد. اطلاعات شما در این صفحه پاک نشده است.');
    } finally {
      setSubmitting(false);
    }
  };

  /** بررسی همین حالا شروع شده (report_locked): گزارشِ تازه را بخوان و نمای «ثبت شد» را بدون دکمه‌های تغییر نشان بده. */
  const showLocked = async (id: string, message: string) => {
    try {
      const fresh = await getReport(id);
      setReport({ ...fresh, editable: false, withdrawable: false, review_stage: fresh.review_stage ?? 'reviewing' });
      setEditing(false);
      setConfirmWithdraw(false);
      setView(fresh.status === 'withdrawn' ? 'withdrawn' : 'done');
      setSubmitError(message);
      return;
    } catch {
      setReport(r => (r ? { ...r, editable: false, withdrawable: false, review_stage: r.review_stage ?? 'reviewing' } : r));
    }
    setEditing(false);
    setConfirmWithdraw(false);
    setView('done');
    setSubmitError(message);
  };

  const withdraw = async () => {
    if (!report || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await withdrawReport(report.id);
      setReport({
        ...report,
        status: 'withdrawn',
        ...(report.editable !== undefined ? { editable: true, withdrawable: false, review_stage: 'pending' as const } : {}),
      });
      setConfirmWithdraw(false);
      setView('withdrawn');
      void refresh();
    } catch (e) {
      setConfirmWithdraw(false);
      setSubmitError(e instanceof VisitFeeReportError ? e.message : 'پس‌گرفتن انجام نشد؛ دوباره تلاش کنید.');
      if (e instanceof VisitFeeReportError && e.code === 'report_locked') void showLocked(report.id, e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = () => {
    if (!report) return;
    fillFrom(report);
    setSubmitError(null);
    setConfirmWithdraw(false);
    setEditing(true);
    setView('form');
  };

  const backToForm = () => {
    setEditing(false);
    setReport(null);
    setAmountRaw('');
    setReason(null);
    setReasonText('');
    setSubmitError(null);
    setUnmatched(false);
    setSelected(pickDefaultBooking(bookings ?? [])?.tracking_code ?? null);
    setExpanded(false);
    setView('form');
  };

  const all = bookings ?? [];
  const open = all.filter(b => !b.reported);
  const current = open.find(b => b.tracking_code === selected) ?? null;
  const reportBooking = report ? all.find(b => b.tracking_code === report.tracking_code) ?? null : null;
  const canChange = view === 'form' && !editing && !expanded && !!current && all.length > 1;

  const header = (
    <div className="flex items-center justify-between h-12 px-4 bg-white border-b border-slate-100">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="بازگشت"
          onClick={() => (window.history.length > 1 ? router.back() : router.push('/'))}
          className="flex items-center justify-center w-8 h-8 -mr-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
        <span className="text-[13px] font-semibold text-slate-800">گزارش مغایرت تعرفه</span>
      </div>
      {canChange && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="flex items-center gap-1 h-7 px-2 rounded-lg text-[11.5px] font-medium text-blue-600 hover:bg-blue-50"
        >
          <span>تغییر نوبت</span>
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  const frame = (body: React.ReactNode) => (
    <Shell>
      <div className={CARD}>
        {header}
        {body}
      </div>
    </Shell>
  );

  if (pending || !router.isReady || !isLogin || !userId || (!loadFailed && (!bookings || !initialised))) {
    return frame(
      <div className="p-12 flex flex-col items-center justify-center text-center min-h-[340px]" data-testid="vfr-loading">
        <div className="flex items-center justify-center w-10 h-10 mb-3 rounded-lg bg-blue-50">
          <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
        </div>
        <p className="text-[13px] font-medium text-slate-700">در حال دریافت فهرست نوبت‌ها...</p>
        <p className="text-[11.5px] text-slate-400 mt-1">لطفاً چند لحظه صبر کنید</p>
      </div>,
    );
  }

  if (loadFailed && !bookings) {
    return frame(
      <div className="p-6 space-y-5 text-center">
        <div className="flex items-center justify-center mx-auto mt-2 text-red-600 rounded-lg w-11 h-11 bg-red-50">
          <AlertCircle className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h1 className="text-[14.5px] font-bold text-slate-900">خطا در دریافت اطلاعات</h1>
          <p className="text-[12.5px] text-slate-500">فهرست نوبت‌ها بارگذاری نشد؛ دوباره تلاش کنید.</p>
        </div>
        <button type="button" onClick={() => void init()} className={classNames(BTN_PRIMARY, 'w-full')}>
          <RotateCcw className="w-4 h-4" />
          <span>تلاش دوباره</span>
        </button>
      </div>,
    );
  }

  const errorBox = submitError && (
    <div role="alert" className="flex items-start gap-2 px-3.5 py-2.5 text-red-800 border border-red-200 rounded-lg bg-red-50">
      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
      <span className="text-[12px] leading-5">{submitError}</span>
    </div>
  );

  if (view === 'done' && report) {
    const why = reasonLabel(report.doctor_reason, report.doctor_reason_text);
    const canEdit = report.editable !== false;
    const canWithdraw = report.withdrawable !== false;
    const stage = report.review_stage;
    return frame(
      <div className="p-5 space-y-5">
        <div className="flex flex-col items-center pt-3 text-center">
          <div className="flex items-center justify-center w-14 h-14 mb-3 rounded-full bg-emerald-50 ring-8 ring-emerald-50/50">
            <CheckCircle2 className="w-7 h-7 text-emerald-600" />
          </div>
          <h1 className="text-[16px] font-bold text-slate-900">گزارش شما ثبت شد</h1>
          <p className="text-[12.5px] text-slate-500 mt-1">
            {stage === 'reviewing'
              ? 'تیم پشتیبانی پذیرش۲۴ در حال بررسی آن است.'
              : stage === 'done'
              ? 'بررسی این گزارش توسط پشتیبانی پذیرش۲۴ تمام شده است.'
              : 'تیم پشتیبانی پذیرش۲۴ آن را بررسی می‌کند.'}
          </p>
          {(stage === 'reviewing' || stage === 'done') && (
            <span
              data-testid="vfr-stage"
              className={classNames(
                'inline-flex items-center mt-2 px-2.5 h-6 rounded-full text-[11px] font-medium',
                stage === 'reviewing' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700',
              )}
            >
              {stage === 'reviewing' ? 'در حال بررسی' : 'بررسی شد'}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 mt-3 px-2.5 h-7 rounded-full bg-slate-100 text-[11.5px] text-slate-600">
            شمارهٔ گزارش
            <b
              dir="ltr"
              className="font-semibold tracking-wider text-slate-800"
              style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
            >
              {shortId(report.id)}
            </b>
          </span>
        </div>

        <div className="overflow-hidden border rounded-lg border-slate-200">
          <div className="flex items-center gap-3 p-3.5 border-b border-slate-100">
            <DoctorAvatar name={reportBooking?.doctor_name ?? null} userId={reportBooking?.doctor_user_id} />
            <div className="min-w-0">
              <div className="text-[14px] font-bold text-slate-900 truncate">{reportBooking ? bookingTitle(reportBooking) : 'پزشک'}</div>
              {reportBooking && (
                <div className="text-[12px] text-slate-500 mt-0.5 whitespace-nowrap">{visitWhen(reportBooking.visit_at)}</div>
              )}
            </div>
          </div>
          <div className="p-3.5 space-y-3 text-[12.5px]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 shrink-0">مبلغ پرداختی در مطب</span>
              <span className="text-[14px] font-bold text-slate-900">{formatAmount(report.reported_amount_toman)} تومان</span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-slate-500 shrink-0">توضیح مطب</span>
              <span className="font-medium leading-5 text-left break-words text-slate-700">{why ?? '—'}</span>
            </div>
          </div>
        </div>

        {(canEdit || canWithdraw) && (
          <p className="flex items-start gap-1.5 text-[11.5px] leading-5 text-slate-500">
            <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
            تا وقتی بررسی شروع نشده، می‌توانید گزارش را ویرایش کنید یا پس بگیرید.
          </p>
        )}

        {errorBox}

        {!canEdit && !canWithdraw ? null : !confirmWithdraw ? (
          <div className="flex items-center gap-2.5 pt-1">
            {canEdit && (
              <button
                type="button"
                onClick={startEdit}
                className="flex-1 h-11 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold text-[13px] rounded-lg flex items-center justify-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>ویرایش گزارش</span>
              </button>
            )}
            {canWithdraw && (
              <button
                type="button"
                onClick={() => setConfirmWithdraw(true)}
                className="flex-1 h-11 bg-white hover:bg-red-50 text-red-600 border border-slate-300 hover:border-red-200 font-semibold text-[13px] rounded-lg flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>پس‌گرفتن گزارش</span>
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3.5 space-y-3">
            <p className="text-[12.5px] font-medium text-red-900 text-center">این گزارش پس گرفته شود؟</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={withdraw}
                className="flex-1 h-9 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold text-[12px] rounded-lg flex items-center justify-center"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'بله، پس بگیر'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmWithdraw(false)}
                className="flex-1 h-9 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-[12px] rounded-lg"
              >
                انصراف
              </button>
            </div>
          </div>
        )}
      </div>,
    );
  }

  if (view === 'withdrawn') {
    return frame(
      <div className="p-6 space-y-5 text-center">
        <div className="flex items-center justify-center mx-auto mt-1 rounded-lg w-11 h-11 bg-slate-100 text-slate-500">
          <RotateCcw className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h1 className="text-[15px] font-bold text-slate-900">گزارش پس گرفته شد</h1>
          <p className="text-[12.5px] text-slate-500 leading-6">اگر تصمیمتان عوض شد، می‌توانید گزارش را دوباره ثبت کنید.</p>
        </div>
        {errorBox}
        <div className="flex items-center gap-2.5 pt-1">
          {report && report.editable !== false && (
            <button type="button" onClick={startEdit} className={classNames(BTN_PRIMARY, 'flex-1')}>
              ثبت دوباره
            </button>
          )}
          <button
            type="button"
            onClick={backToForm}
            className="flex-1 h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[13px] rounded-lg"
          >
            بازگشت
          </button>
        </div>
      </div>,
    );
  }

  if (!editing && all.length === 0) {
    return frame(
      <div className="px-6 py-12 text-center">
        <div className="flex items-center justify-center mx-auto mb-4 rounded-lg w-11 h-11 bg-slate-100 text-slate-500">
          <CalendarX2 className="w-5 h-5" />
        </div>
        <h1 className="text-[15px] font-bold text-slate-900">نوبتی برای گزارش پیدا نشد</h1>
        <p className="text-[12.5px] text-slate-500 leading-6 mt-2 max-w-[310px] mx-auto">
          ثبت گزارش فقط برای نوبت‌هایی ممکن است که زمانشان گذشته و حداکثر ۹۰ روز از آن‌ها نگذشته باشد. اگر فکر می‌کنید اشتباه است، با
          پشتیبانی تماس بگیرید.
        </p>
      </div>,
    );
  }

  const showList = !editing && (expanded || !current);
  const headBooking = editing ? reportBooking : !showList ? current : null;

  const row = (b: ReportableBooking) => {
    if (b.reported) {
      return (
        <button
          key={b.tracking_code}
          type="button"
          onClick={() => void openExisting(b)}
          className="w-full rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 px-3 py-2.5 text-right flex items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2.5 min-w-0 opacity-75">
            <DoctorAvatar name={b.doctor_name} userId={b.doctor_user_id} size="sm" />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-slate-700 truncate">{bookingTitle(b)}</div>
              <div className="text-[11.5px] text-slate-500 mt-0.5 whitespace-nowrap">{visitWhen(b.visit_at)}</div>
            </div>
          </div>
          <span className="shrink-0 inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-600 whitespace-nowrap">
            <span>مشاهدهٔ گزارش</span>
            <ChevronLeft className="w-3 h-3" />
          </span>
        </button>
      );
    }
    const on = b.tracking_code === selected;
    return (
      <button
        key={b.tracking_code}
        type="button"
        role="radio"
        aria-checked={on}
        aria-label={`${bookingTitle(b)} ${visitWhen(b.visit_at)} کد پیگیری ${b.tracking_code}`}
        onClick={() => {
          setSelected(b.tracking_code);
          setBookingError(null);
          setUnmatched(false);
          setExpanded(false);
        }}
        className={classNames(
          'w-full rounded-lg px-3 py-2.5 text-right border transition-colors flex items-center justify-between gap-2.5',
          on ? 'bg-blue-50 border-blue-600' : 'bg-white border-slate-200 hover:border-slate-300',
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <DoctorAvatar name={b.doctor_name} userId={b.doctor_user_id} size="sm" />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-slate-900 truncate">{bookingTitle(b)}</div>
            <div className="text-[11.5px] text-slate-500 mt-0.5 whitespace-nowrap">{visitWhen(b.visit_at)}</div>
          </div>
        </div>
        <div
          className={classNames(
            'w-4 h-4 rounded-full flex items-center justify-center shrink-0',
            on ? 'bg-blue-600 text-white' : 'border border-slate-300',
          )}
        >
          {on && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
        </div>
      </button>
    );
  };

  return frame(
    <div className="p-5">
      {headBooking && (
        <div className="flex items-center gap-3 pb-4 mb-5 border-b border-slate-100">
          <DoctorAvatar name={headBooking.doctor_name} userId={headBooking.doctor_user_id} />
          <div className="min-w-0">
            {editing && <div className="text-[11px] font-medium text-blue-600 mb-0.5">در حال ویرایش گزارش</div>}
            <div className="text-[14px] font-bold text-slate-900 truncate">{bookingTitle(headBooking)}</div>
            <div className="text-[12px] text-slate-500 mt-0.5">{visitWhen(headBooking.visit_at)}</div>
          </div>
        </div>
      )}

      {unmatched && !editing && (
        <div
          className="flex items-start gap-2.5 px-3.5 py-2.5 mb-4 text-amber-900 border rounded-lg bg-amber-50 border-amber-200"
          data-testid="vfr-unmatched"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[12px] leading-5">
            نوبتی که از آن آمده‌اید فعلاً قابل گزارش نیست؛ گزارش فقط بعد از زمان ویزیت و تا ۹۰ روز پس از آن ثبت می‌شود. اگر گزارشتان برای
            نوبت دیگری است، آن را از فهرست زیر انتخاب کنید.
          </p>
        </div>
      )}

      {showList && !expanded && (
        <div className="pb-5 mb-5 space-y-2 border-b border-slate-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12.5px] font-semibold text-slate-700">انتخاب نوبت</span>
            {current && (
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="text-[11.5px] font-medium text-blue-600 hover:text-blue-700"
              >
                بستن
              </button>
            )}
          </div>
          <div role="radiogroup" aria-label="نوبت" className="space-y-2 max-h-[46vh] overflow-y-auto overscroll-contain pl-1">
            {all.map(row)}
          </div>
          {bookingError && (
            <p role="alert" className="text-[11.5px] font-medium text-red-600 pt-1 px-0.5">
              {bookingError}
            </p>
          )}
        </div>
      )}

      {!editing && open.length === 0 ? (
        <p className="text-[12.5px] leading-6 text-slate-500 text-center" data-testid="vfr-all-reported">
          همهٔ نوبت‌های شما گزارش شده‌اند. برای دیدن یا ویرایش، روی «مشاهدهٔ گزارش» بزنید.
        </p>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          <div>
            <label htmlFor="vfr-amount" className="block text-[13px] font-semibold text-slate-800 mb-2">
              چقدر در مطب پرداخت کردید؟ <span className="font-normal text-slate-500">(به تومان)</span>
            </label>
            <div
              className={classNames(
                'h-11 rounded-lg border px-3.5 flex items-center justify-between gap-2 transition-colors',
                amountError
                  ? 'border-red-500 ring-2 ring-red-500/10'
                  : 'border-slate-300 bg-white focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-600/10',
              )}
            >
              <input
                id="vfr-amount"
                inputMode="numeric"
                autoComplete="off"
                value={amountRaw}
                aria-invalid={!!amountError}
                aria-describedby="vfr-amount-help"
                placeholder="مثلاً ۵۰۰٬۰۰۰"
                onChange={e => {
                  setAmountRaw(formatAmount(parseAmount(e.target.value)));
                  setAmountError(null);
                }}
                className="w-full h-full bg-transparent text-right text-[15px] font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal placeholder:text-[13px] !outline-none"
              />
              {amountRaw && (
                <button
                  type="button"
                  onClick={() => setAmountRaw('')}
                  aria-label="پاک کردن مبلغ"
                  className="text-slate-400 hover:text-slate-600 p-0.5 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div id="vfr-amount-help" aria-live="polite">
              {amountError ? (
                <p role="alert" className="text-[11.5px] font-medium text-red-600 mt-1.5 pr-0.5">
                  {amountError}
                </p>
              ) : (
                amount > 0 && <p className="text-[11.5px] font-medium text-slate-500 mt-1.5 pr-0.5">{amountInWords(amount)}</p>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[13px] font-semibold text-slate-800">بابتِ مبلغ بیشتر، در مطب چه توضیحی به شما داده شد؟</span>
              <span className="text-[11px] text-slate-400">اختیاری</span>
            </div>
            <div role="radiogroup" aria-label="توضیح مطب" className="flex flex-col gap-2">
              {REASON_OPTIONS.map(o => {
                const on = reason === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setReason(on ? null : o.value)}
                    className={classNames(
                      'w-full min-h-[42px] px-3.5 py-2.5 rounded-lg border text-[13px] transition-colors flex items-center justify-between gap-3 text-right',
                      on
                        ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold'
                        : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700',
                    )}
                  >
                    <span className="leading-5">{o.label}</span>
                    <span
                      aria-hidden
                      className={classNames(
                        'w-4 h-4 rounded-full flex items-center justify-center shrink-0',
                        on ? 'bg-blue-600 text-white' : 'border border-slate-300',
                      )}
                    >
                      {on && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
            {reason === 'other' && (
              <div className="mt-2 rounded-lg border border-slate-300 focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-600/10 bg-white px-3.5 py-2.5">
                <textarea
                  aria-label="توضیح مطب"
                  rows={2}
                  maxLength={MAX_NOTE_LENGTH}
                  value={reasonText}
                  onChange={e => setReasonText(e.target.value.slice(0, MAX_NOTE_LENGTH))}
                  placeholder="مثلاً گفتند خدمت اضافه است یا بیمه شامل نمی‌شود"
                  className="w-full bg-transparent text-[13px] text-slate-800 placeholder:text-slate-400 !outline-none resize-none leading-5"
                />
                <div className="text-left text-[11px] text-slate-400 mt-0.5">
                  {reasonText.length.toLocaleString('fa-IR')} / {MAX_NOTE_LENGTH.toLocaleString('fa-IR')}
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3.5">
            <div className="flex items-center gap-1.5 text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="text-[11.5px]">نام و شمارهٔ شما بدون اجازه‌تان به پزشک داده نمی‌شود.</span>
            </div>
            {errorBox}
            {editing ? (
              <div className="flex items-center gap-2.5">
                <button type="submit" disabled={submitting} className={classNames(BTN_PRIMARY, 'flex-1')}>
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'ذخیرهٔ تغییرات'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setSubmitError(null);
                    setView(report?.status === 'withdrawn' ? 'withdrawn' : 'done');
                  }}
                  className="w-1/3 h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[13px] rounded-lg"
                >
                  انصراف
                </button>
              </div>
            ) : (
              <button type="submit" disabled={submitting} className={classNames(BTN_PRIMARY, 'w-full text-[13.5px]')}>
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'ثبت گزارش'}
              </button>
            )}
          </div>
        </form>
      )}

      <BookingPicker open={showList && expanded} onClose={() => setExpanded(false)} title="انتخاب نوبت">
        <div role="radiogroup" aria-label="نوبت" className="space-y-2">
          {all.map(row)}
        </div>
        {bookingError && (
          <p role="alert" className="text-[11.5px] font-medium text-red-600 pt-1 px-0.5">
            {bookingError}
          </p>
        )}
      </BookingPicker>
    </div>,
  );
};

export default VisitFeeReportPage;
