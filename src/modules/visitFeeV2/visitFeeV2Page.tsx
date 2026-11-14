import Button from '@/common/components/atom/button';
import Loading from '@/common/components/atom/loading/loading';
import Text from '@/common/components/atom/text';
import moment from 'jalali-moment';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createVisitFeeV2Checkout,
  getVisitFeeV2Checkout,
  loadVisitFeeV2State,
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

export const VisitFeeV2Page = ({ centerId, bookId }: { centerId: string; bookId: string }) => {
  const router = useRouter();
  const [state, setState] = useState<VisitFeeV2State | null>(null);
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [paying, setPaying] = useState(false);
  const pollUntil = useRef(0);
  const timer = useRef<any>();

  const receiptHref = `/receipt/${encodeURIComponent(centerId)}/${encodeURIComponent(bookId)}/`;

  const readStatus = useCallback(async (s: VisitFeeV2State) => {
    if (!s.checkout?.id) return;
    try {
      const c = await getVisitFeeV2Checkout(s.checkout.id);
      if (c.status === 'paid_confirmed') return setView({ kind: 'paid' });
      if (c.status === 'expired') return setView({ kind: 'expired' });
      if (c.status === 'refunded') return setView({ kind: 'refunded' });
      if (Date.now() < pollUntil.current) {
        setView({ kind: 'verifying' });
        timer.current = setTimeout(() => readStatus(s), POLL_MS);
        return;
      }
      setView({ kind: 'factor' });
    } catch (e) {
      setView({ kind: 'error', message: e instanceof VisitFeeV2Error ? e.message : 'وضعیتِ پرداخت خوانده نشد.' });
    }
  }, []);

  useEffect(() => {
    if (!bookId) return;
    const s = loadVisitFeeV2State(bookId);
    if (!s) return setView({ kind: 'missing' });
    setState(s);
    // برگشت از درگاه: تا چند دقیقه وضعیت را دوباره می‌پرسیم، چون تأییدِ بانک ممکن است کمی دیرتر برسد
    const paidAttempt = s.paying_at;
    if (paidAttempt && Date.now() - paidAttempt < 60 * 60 * 1000) pollUntil.current = Date.now() + VERIFY_FOR_MS;
    if (s.checkout?.id) {
      readStatus(s);
      return () => clearTimeout(timer.current);
    }
    // جلسهٔ پرداخت همین‌جا ساخته می‌شود تا مبلغِ نهاییِ کتیبه پیش از رفتن به درگاه دیده شود
    createVisitFeeV2Checkout(s)
      .then(checkout => {
        setState({ ...s, checkout });
        setView({ kind: 'factor' });
      })
      .catch(e => setView({ kind: 'error', message: e instanceof VisitFeeV2Error ? e.message : 'جلسهٔ پرداخت ساخته نشد.' }));
    return () => clearTimeout(timer.current);
  }, [bookId, readStatus]);

  const pay = () => {
    if (!state?.checkout?.payment_url) return;
    setPaying(true);
    saveVisitFeeV2State({ ...state, paying_at: Date.now() });
    window.location.assign(state.checkout.payment_url);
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
          {view.kind === 'verifying' ? (
            <div className="flex items-center gap-2">
              <Loading />
              <Text fontSize="sm">در حال بررسیِ پرداخت…</Text>
            </div>
          ) : (
            <Button block loading={paying} disabled={!state.checkout?.payment_url} onClick={pay} data-testid="visit-fee-v2-pay">
              {`پرداخت ${tomanText(total)}`}
            </Button>
          )}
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
        </div>
      )}
    </div>
  );
};

export default VisitFeeV2Page;
