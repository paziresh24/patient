import Button from '@/common/components/atom/button';
import Loading from '@/common/components/atom/loading';
import classNames from '@/common/utils/classNames';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useMemo, useState } from 'react';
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

type View = 'form' | 'done' | 'withdrawn';

const visitDate = (iso: string) => {
  try {
    return new Date(iso).toLocaleDateString('fa-IR', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return '';
  }
};

const shortId = (id: string) => {
  const s = id.replace(/-/g, '').slice(0, 8).toUpperCase();
  return `${s.slice(0, 4)}-${s.slice(4)}`;
};

const Card = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={classNames('p-4 mb-3 bg-white border rounded-2xl border-slate-100', className)}>{children}</div>
);

const Shell = ({ children }: { children: React.ReactNode }) => (
  <div className="w-full max-w-screen-sm px-4 py-6 mx-auto" data-testid="visit-fee-report">
    {children}
  </div>
);

const Notice = ({ tone, children }: { tone: 'error' | 'info'; children: React.ReactNode }) => (
  <div
    role={tone === 'error' ? 'alert' : undefined}
    className={classNames('p-3 mb-3 text-sm rounded-xl', tone === 'error' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-800')}
  >
    {children}
  </div>
);

export const VisitFeeReportPage = () => {
  const router = useRouter();
  const isLogin = useUserInfoStore(s => s.isLogin);
  const pending = useUserInfoStore(s => s.pending);
  const userId = useUserInfoStore(s => s.info?.id);

  const [bookings, setBookings] = useState<ReportableBooking[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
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

  const source = useMemo(() => safeSource(router.query?.source), [router.query?.source]);
  const sourceRef = useMemo(() => safeSourceRef(router.query?.source_ref), [router.query?.source_ref]);
  const wanted = typeof router.query?.tracking_code === 'string' ? router.query.tracking_code : null;
  const amount = parseAmount(amountRaw);

  // بدون لاگین ⇒ صفحهٔ ورود، و بعد از ورود برگشت به همین صفحه (با همان query)
  useEffect(() => {
    if (pending || !router.isReady) return;
    if (!isLogin || !userId) router.replace(`/login?redirect_url=${encodeURIComponent(router.asPath)}`);
  }, [pending, isLogin, userId, router]);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoadFailed(false);
    try {
      const items = await listReportableBookings(userId);
      setBookings(items);
      setSelected(prev => (prev && items.some(i => i.tracking_code === prev && !i.reported) ? prev : pickDefaultBooking(items, wanted)?.tracking_code ?? null));
    } catch {
      setLoadFailed(true);
    }
  }, [userId, wanted]);

  useEffect(() => {
    if (isLogin && userId && router.isReady) void load();
  }, [isLogin, userId, router.isReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const fillFrom = (r: Report) => {
    setAmountRaw(formatAmount(r.reported_amount_toman));
    setReason(r.doctor_reason);
    setReasonText(r.doctor_reason_text ?? '');
  };

  const openExisting = async (b: ReportableBooking) => {
    if (!b.report_id) return;
    try {
      const r = await getReport(b.report_id);
      setReport(r);
      setView(r.status === 'withdrawn' ? 'withdrawn' : 'done');
    } catch (e) {
      setSubmitError(e instanceof VisitFeeReportError ? e.message : 'گزارش باز نشد.');
    }
  };

  const submit = async () => {
    setSubmitError(null);
    const aErr = validateAmount(amount);
    setAmountError(aErr);
    const bErr = !editing && !selected ? 'یک نوبت انتخاب کنید.' : null;
    setBookingError(bErr);
    if (aErr || bErr || submitting) return;
    setSubmitting(true);
    const answers = { trackingCode: editing && report ? report.tracking_code : (selected as string), amountToman: amount, reason, reasonText, source, sourceRef };
    try {
      const saved = editing && report ? await replaceReport(report.id, answers) : await createReport(answers);
      setReport(saved);
      setEditing(false);
      setView('done');
      void load();
    } catch (e) {
      if (e instanceof VisitFeeReportError) {
        setSubmitError(e.message);
        if (e.code === 'already_reported') void load();
      } else setSubmitError('در ثبت گزارش مشکلی پیش آمد. اطلاعات شما در این صفحه پاک نشده است.');
    } finally {
      setSubmitting(false);
    }
  };

  const withdraw = async () => {
    if (!report) return;
    setSubmitting(true);
    try {
      await withdrawReport(report.id);
      setView('withdrawn');
      setConfirmWithdraw(false);
      void load();
    } catch (e) {
      setSubmitError(e instanceof VisitFeeReportError ? e.message : 'پس‌گرفتن انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = () => {
    if (!report) return;
    fillFrom(report);
    setSubmitError(null);
    setEditing(true);
    setView('form');
  };

  if (pending || !router.isReady || !isLogin || !userId || (!bookings && !loadFailed)) {
    return (
      <Shell>
        <div className="flex justify-center py-16">
          <Loading />
        </div>
      </Shell>
    );
  }

  if (loadFailed) {
    return (
      <Shell>
        <Notice tone="error">فهرست نوبت‌ها بارگذاری نشد؛ دوباره تلاش کنید.</Notice>
        <Button block onClick={() => void load()}>
          تلاش دوباره
        </Button>
      </Shell>
    );
  }

  if (view === 'done' && report) {
    return (
      <Shell>
        <div className="py-6 text-center">
          <div aria-hidden className="flex items-center justify-center mx-auto mb-3 text-3xl text-white rounded-full w-14 h-14 bg-emerald-500">
            ✓
          </div>
          <h1 className="mb-2 text-lg font-bold">گزارش شما ثبت شد</h1>
          <p className="text-sm text-slate-600">شمارهٔ گزارش</p>
          <p dir="ltr" className="inline-block px-4 py-1 my-1 font-bold tracking-wide bg-white border border-dashed rounded-xl border-slate-300">
            {shortId(report.id)}
          </p>
        </div>
        <Card>
          <div className="flex justify-between py-1 text-sm">
            <span className="text-slate-600">کد پیگیری نوبت</span>
            <b dir="ltr">{report.tracking_code}</b>
          </div>
          <div className="flex justify-between py-1 text-sm">
            <span className="text-slate-600">مبلغ اعلامی</span>
            <b>{formatAmount(report.reported_amount_toman)} تومان</b>
          </div>
        </Card>
        <p className="mb-4 text-sm text-center text-slate-600">تا قبل از شروع بررسی توسط پشتیبانی، می‌توانید گزارش را ویرایش کنید یا پس بگیرید.</p>
        {submitError && <Notice tone="error">{submitError}</Notice>}
        {confirmWithdraw ? (
          <div className="flex gap-2">
            <Button block theme="error" loading={submitting} onClick={withdraw}>
              بله، پس بگیر
            </Button>
            <Button block variant="secondary" onClick={() => setConfirmWithdraw(false)}>
              انصراف
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button block variant="secondary" onClick={startEdit}>
              ویرایش گزارش
            </Button>
            <Button block variant="secondary" theme="error" onClick={() => setConfirmWithdraw(true)}>
              پس‌گرفتن گزارش
            </Button>
          </div>
        )}
      </Shell>
    );
  }

  if (view === 'withdrawn') {
    return (
      <Shell>
        <div className="py-6 text-center">
          <h1 className="mb-2 text-lg font-bold">گزارش پس گرفته شد</h1>
          <p className="mb-4 text-sm text-slate-600">اگر تصمیمتان عوض شد، می‌توانید دوباره آن را ثبت کنید.</p>
        </div>
        <div className="flex gap-2">
          {report && (
            <Button block onClick={startEdit}>
              ثبت دوباره
            </Button>
          )}
          <Button block variant="secondary" onClick={() => router.push('/')}>
            بازگشت
          </Button>
        </div>
      </Shell>
    );
  }

  const open = (bookings ?? []).filter(b => !b.reported);
  const reportedList = (bookings ?? []).filter(b => b.reported);

  if (!editing && (bookings ?? []).length === 0) {
    return (
      <Shell>
        <div className="py-10 text-center">
          <h1 className="mb-2 text-lg font-bold">نوبتی برای گزارش پیدا نشد</h1>
          <p className="text-sm text-slate-600">ثبت گزارش فقط برای نوبت‌هایی ممکن است که زمانشان گذشته و حداکثر ۹۰ روز از آن‌ها نگذشته باشد. اگر فکر می‌کنید اشتباه است، با پشتیبانی تماس بگیرید.</p>
        </div>
      </Shell>
    );
  }

  const current = open.find(b => b.tracking_code === selected) ?? null;
  const showList = expanded || !current;

  const renderRow = (b: ReportableBooking) => {
    const on = b.tracking_code === selected;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        onClick={() => {
          setSelected(b.tracking_code);
          setBookingError(null);
          setExpanded(false);
        }}
        className={classNames('flex items-center w-full gap-3 p-3 mb-2 text-right border rounded-xl min-h-[48px]', on ? 'border-primary bg-blue-50' : 'border-slate-200 bg-white')}
      >
        <span className="flex-1 text-sm">
          {b.doctor_name || 'پزشک'}
          {b.center_name ? ` — ${b.center_name}` : ''}
          <small className="block text-xs text-slate-600">
            {visitDate(b.visit_at)} — کد پیگیری <span dir="ltr">{b.tracking_code}</span>
          </small>
        </span>
      </button>
    );
  };

  return (
    <Shell>
      <h1 className="mb-1 text-lg font-bold">مبلغ پرداختی شما در مطب متفاوت بود؟</h1>
      <p className="mb-4 text-sm text-slate-600">اطلاعات زیر فقط برای بررسی تیم پشتیبانی پذیرش۲۴ است.</p>

      {!editing && (
        <Card>
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-semibold">۱. کدام نوبت؟</h2>
            {current && open.length > 1 && (
              <button type="button" className="text-sm text-primary" onClick={() => setExpanded(e => !e)}>
                {expanded ? 'بستن' : 'تغییر نوبت'}
              </button>
            )}
          </div>
          <div role="radiogroup" aria-label="نوبت">
            {current && !expanded && renderRow(current)}
            {showList && open.map(b => <div key={b.tracking_code}>{renderRow(b)}</div>)}
          </div>
          {reportedList.map(b => (
            <button key={b.tracking_code} type="button" onClick={() => openExisting(b)} className="flex items-center justify-between w-full gap-2 p-3 mb-2 text-sm text-right rounded-xl bg-slate-100 text-slate-600 min-h-[48px]">
              <span>
                {b.doctor_name || 'پزشک'} — {visitDate(b.visit_at)}
              </span>
              <span className="text-xs">گزارش شده — مشاهده</span>
            </button>
          ))}
          {bookingError && <p role="alert" className="mt-1 text-xs text-red-600">{bookingError}</p>}
        </Card>
      )}
      {editing && report && (
        <Notice tone="info">
          ویرایش گزارش نوبت با کد پیگیری <span dir="ltr">{report.tracking_code}</span>
        </Notice>
      )}

      <Card>
        <label htmlFor="vfr-amount" className="block mb-2 font-semibold">
          {editing ? '۱' : '۲'}. چقدر در مطب پرداخت کردید؟
        </label>
        <div className={classNames('flex items-center h-12 px-3 bg-white border rounded-xl', amountError ? 'border-red-500' : 'border-slate-200 focus-within:border-primary')}>
          <input
            id="vfr-amount"
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            placeholder="مثلاً ۵۰۰٬۰۰۰"
            value={amountRaw}
            aria-invalid={!!amountError}
            aria-describedby="vfr-amount-help"
            onChange={e => {
              setAmountRaw(formatAmount(parseAmount(e.target.value)));
              setAmountError(null);
            }}
            className="flex-1 min-w-0 text-base font-semibold text-right bg-transparent outline-none"
          />
          <span className="mr-2 text-sm text-slate-600">تومان (نه ریال)</span>
        </div>
        <div id="vfr-amount-help" aria-live="polite" className="min-h-[20px] mt-1 text-sm text-primary">
          {amountInWords(amount)}
        </div>
        {amountError && <p role="alert" className="text-xs text-red-600">{amountError}</p>}
      </Card>

      <Card>
        <h2 className="flex items-center justify-between mb-2 font-semibold">
          <span>{editing ? '۲' : '۳'}. در مطب دربارهٔ مبلغ چه توضیحی دادند؟</span>
          <small className="text-xs font-normal text-slate-600">اختیاری</small>
        </h2>
        <div role="radiogroup" aria-label="توضیح مطب" className="grid grid-cols-2 gap-2">
          {REASON_OPTIONS.map(o => {
            const on = reason === o.value;
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setReason(on ? null : o.value)}
                className={classNames('min-h-[46px] px-2 text-sm border rounded-xl', on ? 'border-primary bg-blue-50 text-primary font-semibold' : 'border-slate-200 bg-white', o.value === 'other' && 'col-span-2')}
              >
                {o.label}
              </button>
            );
          })}
        </div>
        {reason === 'other' && (
          <div className="mt-2">
            <textarea
              aria-label="توضیح کوتاه"
              maxLength={MAX_NOTE_LENGTH}
              value={reasonText}
              onChange={e => setReasonText(e.target.value)}
              placeholder="مثلاً نوار قلب، سونوگرافی…"
              className="w-full p-3 text-sm border outline-none resize-none border-slate-200 rounded-xl min-h-[64px] focus:border-primary"
            />
            <div className="text-xs text-left text-slate-600">
              {reasonText.length.toLocaleString('fa-IR')}/{MAX_NOTE_LENGTH.toLocaleString('fa-IR')}
            </div>
          </div>
        )}
      </Card>

      <div className="flex items-center gap-2 p-3 mb-3 text-sm rounded-xl bg-emerald-50 text-emerald-800">
        <span aria-hidden>🔒</span>
        <span>نام و شمارهٔ شما بدون اجازه‌تان به پزشک داده نمی‌شود.</span>
      </div>
      {submitError && <Notice tone="error">{submitError}</Notice>}
      <Button block size="lg" loading={submitting} disabled={submitting} onClick={submit}>
        {editing ? 'ذخیرهٔ تغییرات' : 'ثبت گزارش'}
      </Button>
      {editing && (
        <Button block variant="text" className="mt-2" onClick={() => { setEditing(false); setView('done'); }}>
          انصراف
        </Button>
      )}
    </Shell>
  );
};

export default VisitFeeReportPage;
