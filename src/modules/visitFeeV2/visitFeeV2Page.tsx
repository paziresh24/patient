import Button from '@/common/components/atom/button';
import Loading from '@/common/components/atom/loading/loading';
import Text from '@/common/components/atom/text';
import moment from 'jalali-moment';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createVisitFeeV2Checkout,
  getVisitFeeV2Checkout,
  isSafePaymentUrl,
  loadVisitFeeV2State,
  removeVisitFeeV2State,
  saveVisitFeeV2State,
  VisitFeeV2Error,
  VisitFeeV2State,
} from './visitFeeV2';

const DOCTOR_CANCELS = 'بازگشت کل وجه در صورت لغو نوبت توسط پزشک یا عدم حضور وی.';
const EXTRA_SERVICES = 'خدمات اضافه ارائه شده در مطب، هزینهٔ جداگانه دارد.';

const faNum = (n: number) => n.toLocaleString('fa-IR');
/** مبلغِ ریالیِ سرویس‌ها ⇒ «۱۰٬۰۰۱ تومان» */
export const tomanText = (rial?: number | null) => (typeof rial === 'number' ? `${faNum(Math.round(rial / 10))} تومان` : '—');

/** پله‌های شرطِ لغو ⇒ جملهٔ بیمار. فقط پلهٔ «بازگشتِ کامل تا N ساعت قبل» جمله دارد. */
export const cancellationLines = (policy?: Array<{ until_hours_before?: number; refund_percent?: number }> | null) => {
  const full = (policy ?? []).find(s => s?.refund_percent === 100 && (s?.until_hours_before ?? 0) > 0);
  const self = full
    ? `بازگشت کل وجه پرداختی در صورت لغو نوبت توسط شما تا ${faNum(full.until_hours_before!)} ساعت قبل از زمان نوبت.`
    : 'در صورت لغو نوبت توسط شما، وجه پرداختی بازگردانده نمی‌شود.';
  return [DOCTOR_CANCELS, self, EXTRA_SERVICES];
};

const faDigits = (s: string) => s.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

/** زمانِ نوبت همیشه به وقتِ تهران (+03:30)، هر منطقهٔ زمانی که دستگاهِ بیمار داشته باشد. */
export const slotText = (iso?: string) => {
  if (!iso) return '';
  const m = moment(iso).utcOffset(210).locale('fa');
  return faDigits(`${m.format('dddd D MMMM')} ساعت ${m.format('HH:mm')}`);
};

type View =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'factor' }
  | { kind: 'verifying' }
  | { kind: 'paid' }
  | { kind: 'expired' }
  | { kind: 'refunded' }
  | { kind: 'error'; message: string };

const POLL_MS = 4000;
const VERIFY_FOR_MS = 3 * 60 * 1000;

/** زمانِ ISO یا epoch گذشته است؟ (نامعلوم ⇒ نه) */
const isPast = (t?: string | number | null) => {
  const ms = typeof t === 'number' ? t * (t < 1e12 ? 1000 : 1) : Date.parse(String(t ?? ''));
  return Number.isFinite(ms) && ms < Date.now();
};

export const VisitFeeV2Page = ({ centerId, bookId }: { centerId: string; bookId: string }) => {
  const router = useRouter();
  const [state, setState] = useState<VisitFeeV2State | null>(null);
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [paying, setPaying] = useState(false);
  const pollUntil = useRef(0);
  const timer = useRef<any>();
  const alive = useRef(true);

  const receiptHref = `/receipt/${encodeURIComponent(centerId)}/${encodeURIComponent(bookId)}/`;

  const finish = useCallback((s: VisitFeeV2State, kind: 'paid' | 'expired' | 'refunded') => {
    // وضعیتِ نهایی: توکن‌ها دیگر لازم نیستند
    removeVisitFeeV2State(s.book_id);
    pollUntil.current = 0;
    setView({ kind });
  }, []);

  const readStatus = useCallback(
    async (s: VisitFeeV2State) => {
      if (!s.checkout?.id || !alive.current) return;
      clearTimeout(timer.current);
      let status: string | undefined;
      let error: unknown;
      try {
        status = (await getVisitFeeV2Checkout(s.checkout.id)).status;
      } catch (e) {
        error = e;
      }
      if (!alive.current) return;
      if (status === 'paid_confirmed') return finish(s, 'paid');
      if (status === 'expired') return finish(s, 'expired');
      if (status === 'refunded') return finish(s, 'refunded');
      if (error instanceof VisitFeeV2Error && error.code === 'unauthorized') return setView({ kind: 'error', message: error.message });
      // در انتظار (یا خطای گذرای شبکه): تا پایانِ مهلتِ بررسی دوباره می‌پرسیم
      if (Date.now() < pollUntil.current) {
        setView({ kind: 'verifying' });
        timer.current = setTimeout(() => readStatus(s), POLL_MS);
        return;
      }
      if (s.paying_at) saveVisitFeeV2State({ ...s, paying_at: undefined });
      if (isPast(s.checkout.expires_at) || isPast(s.hold_expires_at)) return finish(s, 'expired');
      if (error) return setView({ kind: 'error', message: error instanceof VisitFeeV2Error ? error.message : 'وضعیتِ پرداخت خوانده نشد.' });
      setView({ kind: 'factor' });
    },
    [finish],
  );

  useEffect(() => {
    alive.current = true;
    if (!bookId) return;
    const s = loadVisitFeeV2State(bookId);
    if (!s) return setView({ kind: 'missing' });
    setState(s);
    // برگشت از درگاه: چند دقیقه وضعیت را دوباره می‌پرسیم (تأییدِ بانک ممکن است کمی دیرتر برسد)؛ دکمهٔ پرداخت هم می‌ماند
    if (s.paying_at && Date.now() - s.paying_at < 60 * 60 * 1000) pollUntil.current = Date.now() + VERIFY_FOR_MS;
    if (s.checkout?.id) readStatus(s);
    else if (isPast(s.hold_expires_at)) finish(s, 'expired');
    // جلسهٔ پرداخت همین‌جا ساخته می‌شود تا مبلغِ نهاییِ کتیبه پیش از رفتن به درگاه دیده شود
    else
      createVisitFeeV2Checkout(s)
        .then(checkout => {
          if (!alive.current) return;
          setState({ ...s, checkout });
          setView({ kind: 'factor' });
        })
        .catch(
          e => alive.current && setView({ kind: 'error', message: e instanceof VisitFeeV2Error ? e.message : 'جلسهٔ پرداخت ساخته نشد.' }),
        );

    // برگشت با دکمهٔ Back از درگاه (صفحه از حافظهٔ مرورگر برمی‌گردد): وضعیت را از نو بپرس
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setPaying(false);
      const latest = loadVisitFeeV2State(bookId);
      if (latest?.checkout?.id) {
        pollUntil.current = Date.now() + VERIFY_FOR_MS;
        readStatus(latest);
      }
    };
    window.addEventListener('pageshow', onShow);
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
      window.removeEventListener('pageshow', onShow);
    };
  }, [bookId, readStatus, finish]);

  const pay = () => {
    const url = state?.checkout?.payment_url;
    if (!state || !url) return;
    if (!isSafePaymentUrl(url)) return setView({ kind: 'error', message: 'نشانیِ درگاهِ پرداخت معتبر نیست.' });
    if (isPast(state.checkout?.expires_at) || isPast(state.hold_expires_at)) return finish(state, 'expired');
    setPaying(true);
    saveVisitFeeV2State({ ...state, paying_at: Date.now() });
    window.location.assign(url);
  };

  const total = state?.checkout?.amount?.total ?? state?.display?.payable?.amount;
  const base = state?.checkout?.amount?.base;
  const vat = state?.checkout?.amount?.platform_vat ?? 0;

  return (
    <div className="flex flex-col w-full max-w-screen-sm p-4 mx-auto space-y-4" data-testid="visit-fee-v2">
      <Text as="h1" fontSize="lg" fontWeight="bold">
        {view.kind === 'paid' ? 'پرداخت انجام شد' : 'پرداخت حق ویزیت'}
      </Text>

      {state && (
        <div className="flex flex-col p-4 space-y-1 bg-white border rounded-lg border-slate-200">
          {state.doctor?.name && (
            <Text fontWeight="bold" fontSize="sm">
              {state.doctor.name}
            </Text>
          )}
          {state.service?.title && <Text fontSize="sm">{state.service.title.replace(/&zwnj;/g, '‌')}</Text>}
          <Text fontSize="sm">{slotText(state.slot_from)}</Text>
          {state.center?.name && (
            <Text fontSize="xs" className="text-slate-500">
              {state.center.name}
              {state.center.address ? ` — ${state.center.address}` : ''}
            </Text>
          )}
        </div>
      )}

      {view.kind === 'loading' && (
        <div className="flex justify-center py-8">
          <Loading />
        </div>
      )}

      {view.kind === 'missing' && (
        <div className="flex flex-col space-y-3">
          <Text fontSize="sm">اطلاعاتِ پرداختِ این نوبت روی این دستگاه نیست. وضعیتِ نوبت را از رسید ببینید.</Text>
          <Button onClick={() => router.push(receiptHref)}>رسید نوبت</Button>
        </div>
      )}

      {(view.kind === 'factor' || view.kind === 'verifying') && state && (
        <>
          <div className="flex items-center justify-between p-4 bg-white border rounded-lg border-slate-200">
            <Text fontSize="sm" fontWeight="medium">
              مبلغ قابل پرداخت
            </Text>
            <Text fontSize="base" fontWeight="bold" data-testid="visit-fee-v2-total">
              {tomanText(total)}
            </Text>
          </div>
          {typeof base === 'number' && vat > 0 && (
            <Text fontSize="xs" className="text-slate-500">
              {`حق ویزیت ${tomanText(base)} + مالیات ${tomanText(vat)}`}
            </Text>
          )}
          <ul className="flex flex-col pr-4 space-y-1 list-disc text-slate-600" data-testid="visit-fee-v2-rules">
            {cancellationLines(state.display?.cancellation_policy).map(line => (
              <li key={line}>
                <Text fontSize="xs">{line}</Text>
              </li>
            ))}
          </ul>
          {view.kind === 'verifying' && (
            <div className="flex items-center gap-2">
              <Loading />
              <Text fontSize="sm">در حال بررسیِ پرداخت… اگر پرداخت را کامل نکرده‌اید، دوباره پرداخت کنید.</Text>
            </div>
          )}
          <Button block loading={paying} disabled={!state.checkout?.payment_url} onClick={pay} data-testid="visit-fee-v2-pay">
            {`پرداخت ${tomanText(total)}`}
          </Button>
          <Text fontSize="xs" className="text-slate-500">
            تا پایانِ پرداخت، این زمان برای شما نگه داشته می‌شود.
          </Text>
        </>
      )}

      {view.kind === 'paid' && (
        <div className="flex flex-col space-y-3" data-testid="visit-fee-v2-paid">
          <Text fontSize="sm">
            {`${tomanText(total)} آنلاین پرداخت شد؛ `}
            <b>در مطب چیزی برای ویزیت پرداخت نمی‌کنید.</b>
          </Text>
          <Button block onClick={() => router.push(receiptHref)}>
            رسید نوبت
          </Button>
        </div>
      )}

      {view.kind === 'expired' && (
        <div className="flex flex-col space-y-3" data-testid="visit-fee-v2-expired">
          <Text fontSize="sm">مهلتِ پرداخت تمام شد و نوبت ثبت نشد. اگر مبلغی از حسابتان کم شده، به‌طور خودکار برمی‌گردد.</Text>
          {state?.doctor?.slug && (
            <Button
              block
              onClick={() => router.push(`/booking/${encodeURIComponent(state.doctor!.slug!)}/?centerId=${encodeURIComponent(centerId)}`)}
            >
              گرفتنِ نوبتِ دوباره
            </Button>
          )}
        </div>
      )}

      {view.kind === 'refunded' && (
        <Text fontSize="sm" data-testid="visit-fee-v2-refunded">
          مبلغِ این نوبت به حسابتان برگشت داده شد.
        </Text>
      )}

      {view.kind === 'error' && (
        <div className="flex flex-col space-y-3" data-testid="visit-fee-v2-error">
          <Text fontSize="sm">{view.message}</Text>
          <Button variant="secondary" onClick={() => router.reload()}>
            تلاشِ دوباره
          </Button>
          {state?.doctor?.slug && (
            <Button
              variant="text"
              onClick={() => router.push(`/booking/${encodeURIComponent(state.doctor!.slug!)}/?centerId=${encodeURIComponent(centerId)}`)}
            >
              گرفتنِ نوبتِ دوباره
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default VisitFeeV2Page;
