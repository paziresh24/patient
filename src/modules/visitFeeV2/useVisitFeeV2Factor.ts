import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  createVisitFeeV2Checkout,
  getVisitFeeV2Checkout,
  removeVisitFeeV2State,
  fullRefundHours,
  isSafePaymentUrl,
  loadVisitFeeV2State,
  saveVisitFeeV2State,
  withPaymentMethod,
  setVisitFeeV2Price,
  VisitFeeV2Error,
  VisitFeeV2State,
} from './visitFeeV2';

/**
 * همان صفحهٔ فاکتورِ پیش‌نمایش، برای نوبتِ پیش‌پرداختِ پزشکِ آزمایشی: اگر این نوبت از مسیرِ visitFeeV2 نگه داشته
 * شده باشد، جلسهٔ کتیبه همین‌جا ساخته می‌شود، مبلغِ قطعیِ کتیبه جای مبلغ می‌نشیند و دکمهٔ «پرداخت و ثبت نوبت»
 * بیمار را به درگاهِ کتیبه می‌برد. برای هر نوبتِ دیگر active=false و صفحه بی‌تغییر است.
 */
export const useVisitFeeV2Factor = (bookId?: string | null) => {
  const [state, setState] = useState<VisitFeeV2State | null>(null);
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    if (!bookId) return;
    const s = loadVisitFeeV2State(String(bookId));
    // نوبتِ دیگری در همین صفحه: وضعیتِ نوبتِ قبلی نماند
    setState(s);
    if (!s) return;
    const slug = s.doctor?.slug;
    const hours = fullRefundHours(s.display?.cancellation_policy);
    const seed = (rial?: number, vatRial?: number) => {
      if (slug && typeof rial === 'number')
        setVisitFeeV2Price(slug, {
          price_toman: Math.round(rial / 10),
          ...(typeof vatRial === 'number' && vatRial > 0 ? { vat_toman: Math.round(vatRial / 10) } : {}),
          cancel_hours: hours,
        });
    };
    seed(s.checkout?.amount?.total ?? s.display?.payable?.amount, s.checkout?.amount?.platform_vat);
    if (s.checkout?.id) return;
    let alive = true;
    setLoading(true);
    // مبلغِ نهایی (با مالیاتِ کتیبه، اگر باشد) پیش از رفتن به درگاه دیده شود
    createVisitFeeV2Checkout(s)
      .then(checkout => {
        if (!alive) return;
        setState({ ...s, checkout });
        seed(checkout.amount?.total, checkout.amount?.platform_vat);
      })
      .catch(e => alive && toast.error(e instanceof VisitFeeV2Error ? e.message : 'جلسهٔ پرداخت ساخته نشد؛ صفحه را دوباره باز کنید.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [bookId]);

  // برگشت با Back از درگاه (صفحه از حافظهٔ مرورگر): دکمه دوباره فعال شود
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setPaying(false);
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  const pay = useCallback(
    async (paymentMethod?: string | null) => {
      const url = state?.checkout?.payment_url;
      if (!state || !url) return void toast.error('جلسهٔ پرداخت هنوز آماده نیست؛ چند لحظه بعد دوباره بزنید.');
      if (!isSafePaymentUrl(url)) return void toast.error('نشانیِ درگاهِ پرداخت معتبر نیست.');
      setPaying(true);
      // پیش از درگاه: اگر همین جلسه قبلاً پرداخت یا منقضی شده (برگشت از درگاه دیده نشده بود)، دوباره پول نگیریم
      const status = await getVisitFeeV2Checkout(String(state.checkout?.id))
        .then(c => c.status)
        .catch(() => undefined);
      if (status === 'paid_confirmed') {
        removeVisitFeeV2State(state.book_id);
        return void window.location.assign(`/receipt/${encodeURIComponent(state.center_id)}/${encodeURIComponent(state.book_id)}/`);
      }
      const expired =
        status === 'expired' || [state.checkout?.expires_at, state.hold_expires_at].some(t => t && Date.parse(t) < Date.now());
      if (expired || status === 'refunded') {
        setPaying(false);
        return void toast.error('مهلتِ پرداختِ این نوبت تمام شده؛ لطفاً دوباره نوبت بگیرید.');
      }
      saveVisitFeeV2State({ ...state, paying_at: Date.now() });
      window.location.assign(withPaymentMethod(url, paymentMethod));
    },
    [state],
  );

  return { active: !!state, ready: !!state?.checkout?.payment_url, loading: loading || paying, pay, slug: state?.doctor?.slug };
};
