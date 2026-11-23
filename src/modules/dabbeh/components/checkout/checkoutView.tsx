import { Toman } from '@/common/components/atom/toman/toman';
import ChevronIcon from '@/common/components/icons/chevron';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  fetchPlan,
  fetchPlanPrice,
  checkSubscription,
  gatewayFailed,
  isRealBilling,
  isReturningFromGateway,
  loadPlus,
  resumeAfterGateway,
  takeLandingSearch,
  toDabbehSubscription,
} from '../../billing';
import {
  DABBEH_HOLD_MINUTES,
  DABBEH_ROUTES,
  DABBEH_SMS_LIVE,
  DABBEH_SUBSCRIPTION_DAYS,
  DABBEH_SUPPORT_URL,
  faNumber,
  faPrice,
} from '../../constants';
import { formatDate } from '../../functions/formatDateTime';
import { useMounted } from '../../prototype';
import { doctorFromSlug, joinQueue } from '../../queue';
import type { DabbehSubscription } from '../../types';
import { DABBEH_ROLLOUT_SLUGS, isDabbehRolloutSlug } from '../../rollout';
import { useDabbehStore } from '../../store/dabbehStore';
import { usePlanPrice } from '../../usePlanPrice';

/**
 * What the patient gets, as outcomes (docs: booking-waitlist requirements §۱, §۴): the opening-minute rush
 * that feels like a lottery replaced by a fair order, a one-tap confirmation, a seat they can always see.
 * Only what the service really does today (docs/dabbeh/redesign/02-experience-design.md): a slot is reserved,
 * the patient confirms it; SMS only once it really goes out (DABBEH_SMS_LIVE).
 */
const DAY = 24 * 3600_000;

const FEATURES = [
  'رزرو خودکار نوبت آزادشده برای شما، به ترتیب صف',
  `${faNumber(DABBEH_HOLD_MINUTES)} دقیقه زمان برای تأیید نوبت رزروشده`,
  'ورود به صف دریافت نوبت پزشکان پرنوبت',
  'پشتیبانی اختصاصی نوبت‌دهی، ۲۴ ساعته',
  'مشاهدهٔ جایگاه لحظه‌ای شما در صف',
  'امکان درخواست بازگشت وجه',
];

const FAQ = [
  {
    q: 'نوبت چگونه به من می‌رسد؟',
    a: DABBEH_SMS_LIVE
      ? 'نوبت‌هایی که برای پزشک باز یا لغو می‌شوند، به ترتیب صف برای اعضای صف رزرو می‌شود. نوبت شما که رسید، پیامکی با لینک تأیید برایتان ارسال می‌شود.'
      : 'نوبت‌هایی که برای پزشک باز یا لغو می‌شوند، به ترتیب صف برای اعضای صف رزرو می‌شود. نوبت شما که رسید، در «نوبت‌های من» نمایش داده می‌شود تا آن را تأیید کنید.',
  },
  {
    q: `اگر نوبت را در مهلت ${faNumber(DABBEH_HOLD_MINUTES)} دقیقه تأیید نکنم، چه می‌شود؟`,
    a: 'نوبت به نفر بعدی صف می‌رسد و شما به انتهای صف منتقل می‌شوید؛ اشتراک شما همچنان فعال است.',
  },
  {
    q: 'آیا هزینهٔ ویزیت هم در مبلغ اشتراک است؟',
    a: 'خیر. مبلغ اشتراک فقط برای خدمت صف است. ثبت نوبت مثل همیشه در پذیرش۲۴ انجام می‌شود و هزینهٔ ویزیت جدا و طبق روال همیشگی پزشک است.',
  },
  {
    q: 'با یک اشتراک چند نوبت می‌توانم دریافت کنم؟',
    a: 'با یک اشتراک می‌توانید تا یک ماه وارد صف دریافت نوبت همهٔ پزشکان پرنوبت شوید.',
  },
  {
    q: 'آیا مبلغ اشتراک بازگردانده می‌شود؟',
    a: 'کافی است درخواست خود را از طریق پشتیبانی ثبت کنید؛ درخواست شما بررسی می‌شود و در صورت تأیید، مبلغ کامل به حساب شما بازگردانده می‌شود.',
  },
];

const Check = () => (
  <span className="flex items-center justify-center w-5 h-5 rounded-full shrink-0 bg-[#EFF3FF] text-primary">
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  </span>
);

/**
 * TP3 — the one-month subscription, presented as a service plan (not as the booking factor: booking itself
 * stays free, and nothing here should read as paying for an appointment). Top: the moment the appointment
 * reaches the patient; then the plan with what it includes; then the questions. No doctor, no invoice, and
 * «ثبت نوبت» never sits next to the price. Payment: Plus (../../billing.ts); without it the button succeeds at once.
 */
export const DabbehCheckoutView = () => {
  const router = useRouter();
  const mounted = useMounted();
  const draft = useDabbehStore(state => state.draft);
  const isLogin = useUserInfoStore(state => state.isLogin);
  const { handleOpenLoginModal } = useLoginModalContext();
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [paying, setPaying] = useState(false);
  /** Why the last payment did not go through, above the button (TP3b). */
  const [failure, setFailure] = useState<string | null>(null);
  const realBilling = isRealBilling();
  const price = usePlanPrice(realBilling);
  /**
   * Back from the Katibe gateway: this page never sends the patient away (the doctor saved before paying
   * may be gone — another tab, cleared storage); the payment is finished and the patient joined first.
   * A ref for the redirect effect (set in the same commit), a state for rendering.
   */
  const returningRef = useRef(false);
  const payingRef = useRef(false);
  const [returning, setReturning] = useState(false);

  /** Paid (or already subscribed): seat the patient in the draft doctor's queue and show the receipt. */
  const finish = async (paid: DabbehSubscription | null) => {
    // no saved doctor (lost while at the gateway): the rollout profile's doctor — the only queue there is
    const store = useDabbehStore.getState();
    if (!store.draft || !isDabbehRolloutSlug(store.draft.slug)) store.setDraft(doctorFromSlug(DABBEH_ROLLOUT_SLUGS[0]));
    try {
      const membership = await joinQueue({ paid, viaSubscription: false });
      router.replace(`${DABBEH_ROUTES.receipt}?slug=${encodeURIComponent(membership?.doctor.slug ?? '')}&joined=1`);
    } catch (error) {
      setPaying(false);
      toast.error(
        realBilling
          ? 'اشتراک شما فعال است ولی ورود به صف انجام نشد. دوباره «پرداخت و ورود به صف» را بزنید؛ مبلغی دوباره کسر نمی‌شود.'
          : error instanceof Error
            ? error.message
            : 'ورود به صف انجام نشد؛ دوباره تلاش کنید.',
        { duration: 10000 },
      );
    }
  };

  // Back from the Katibe gateway (wallet top-up): Plus finishes the payment by itself on this page; wait for
  // the subscription to turn active, then join. A cancelled / failed top-up: Plus shows its own message.
  useEffect(() => {
    if (!realBilling) return;
    // the address as opened (the site's own Plus host may already have stripped the resume marker)
    const search = takeLandingSearch(window.location.pathname) || window.location.search;
    if (isReturningFromGateway(search)) {
      returningRef.current = true;
      setReturning(true);
    }
    // Plus strips its marker with history.replaceState, which drops Next's own history state (Back to this
    // page would then be ignored): the page's address is written again through the router
    const keepHistory = () => void router.replace(window.location.pathname, undefined, { shallow: true }).catch(() => undefined);
    // a cancelled / failed top-up: said above the button too (Plus's own sheet may not be the one shown)
    if (isReturningFromGateway(search) && gatewayFailed(search)) {
      setFailure('پرداخت انجام نشد. اگر مبلغی از حساب شما کسر شده باشد، حداکثر تا ۷۲ ساعت آینده بازگردانده می‌شود.');
      keepHistory();
      return;
    }
    // (the price hook loads the SDK either way, so its own «ناموفق» sheet runs)
    if (!isReturningFromGateway(search)) return;
    let cancelled = false;
    setPaying(true);
    (async () => {
      let paid: DabbehSubscription | null = null;
      try {
        const plus = await loadPlus();
        await resumeAfterGateway(plus, search);
        for (let attempt = 0; attempt < 30 && !cancelled && !paid; attempt += 1) {
          paid = toDabbehSubscription(await plus.getStatus().catch(() => null), await fetchPlanPrice());
          if (!paid) await new Promise(resolve => window.setTimeout(resolve, 2_000));
        }
        if (paid) plus.closePaywall(true);
      } catch {
        paid = null;
      }
      if (cancelled) return;
      if (!paid) {
        setPaying(false);
        keepHistory();
        toast.error('پرداخت شما هنوز تأیید نشده است. چند دقیقهٔ دیگر دوباره «پرداخت و ورود به صف» را بزنید؛ اگر مبلغ کسر شده، دوباره کسر نمی‌شود.', {
          duration: 12000,
        });
        return;
      }
      await finish(paid);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realBilling]);

  const allowed = (!!draft && isDabbehRolloutSlug(draft.slug)) || returning;
  useEffect(() => {
    if (mounted && !allowed && !returningRef.current) router.replace('/');
  }, [mounted, allowed, router]);

  if (!mounted || !allowed) return null;

  // the subscription runs one month from today
  const validUntil = formatDate(new Date(Date.now() + DABBEH_SUBSCRIPTION_DAYS * DAY).toISOString());

  const pay = async () => {
    // a second tap while one is on its way would close the first invoice sheet (read as «not paid»)
    if (payingRef.current) return;
    payingRef.current = true;
    try {
      await payOnce();
    } finally {
      payingRef.current = false;
    }
  };

  const payOnce = async () => {
    setPaying(true);
    setFailure(null);
    let paid: DabbehSubscription | null = null;
    if (realBilling) {
      try {
        const plus = await loadPlus();
        // already active (another device, or a try whose joining failed): never charged twice. Plus not
        // answering is not «no subscription»: nothing is charged until it answers.
        const current = await checkSubscription();
        if (current === undefined) throw new Error('پرداخت در دسترس نیست؛ چند دقیقهٔ دیگر تلاش کنید.');
        paid = current;
        if (!paid) {
          const plan = await fetchPlan();
          if (!plan) throw new Error('پرداخت در دسترس نیست؛ چند دقیقهٔ دیگر تلاش کنید.');
          // from the wallet; if it is short, on to the Katibe gateway — the page comes back here (effect above)
          const result = await plus.startCheckout(plan.id);
          if (result?.redirecting) return;
          // the patient closed Plus's invoice sheet (or it was already open): nothing paid, nothing failed
          if (!result || result.dismissed) {
            setPaying(false);
            return;
          }
          paid = toDabbehSubscription(result?.status, plan.amount);
          if (!paid) throw new Error('پرداخت تأیید نشد؛ دوباره تلاش کنید.');
        }
      } catch (error) {
        setPaying(false);
        // Plus's own messages are Persian («موجودی…»، «برای خرید پلاس باید وارد شوید»); anything else gets ours
        setFailure(
          error instanceof Error && /[؀-ۿ]/.test(error.message)
            ? error.message
            : 'پرداخت انجام نشد. اگر مبلغی از حساب شما کسر شده باشد، حداکثر تا ۷۲ ساعت آینده بازگردانده می‌شود.',
        );
        return;
      }
    }
    await finish(paid);
  };

  const handlePay = () => {
    if (isLogin) return void pay();
    handleOpenLoginModal({ state: true, postLogin: () => void pay() });
  };

  return (
    <div className="flex flex-col w-full gap-2 pb-28 bg-[#F2F2F2] md:max-w-md md:mx-auto md:pt-4 md:gap-3" data-testid="dabbeh-checkout">
      <section className="flex flex-col gap-5 px-5 pt-5 pb-6 bg-white shadow-card md:rounded-lg">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-xl font-extrabold leading-[1.6] text-slate-900">اشتراک یک‌ماهه</h1>
          <p className="m-0 text-[13px] leading-[1.85] text-slate-500">ورود به صف دریافت نوبت برای پزشکان پرمراجعه</p>
        </div>

        <div className="overflow-hidden border-2 border-solid rounded-xl border-primary" data-testid="dabbeh-plan">
          <div className="flex items-center justify-between gap-3 px-4 py-3.5 bg-[#F5F8FF]">
            <span className="flex items-center gap-2.5">
              <span aria-hidden className="flex items-center justify-center w-5 h-5 rounded-full shrink-0 bg-primary">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-bold text-[#2B2F33]">اشتراک یک‌ماهه</span>
                <span className="text-[11px] text-slate-500" data-testid="dabbeh-plan-validity">اعتبار تا {validUntil}</span>
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-slate-900 whitespace-nowrap" data-testid="dabbeh-plan-price">
              <strong className="text-xl font-extrabold tabular-nums">{faPrice(price)}</strong>
              <Toman className="text-sm" />
            </span>
          </div>
          <ul className="flex flex-col gap-3 px-4 py-4 m-0 text-[13px] list-none border-0 border-t border-dashed border-[#DCE5FF] text-slate-700">
            {FEATURES.map(feature => (
              <li key={feature} className="flex items-center gap-2.5">
                <Check />
                {feature}
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2.5 px-4 pt-3.5 pb-4 border-0 border-t border-solid border-slate-100" data-testid="dabbeh-plan-terms">
            <span className="text-[13px] font-bold text-slate-800">پیش از پرداخت بدانید</span>
            <span className="flex items-start gap-2 text-[13px] leading-[1.9] text-slate-700">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden className="mt-1 shrink-0 text-primary">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v5M12 8h.01" />
              </svg>
              مبلغ اشتراک شامل هزینهٔ ویزیت نیست؛ هزینهٔ ویزیت طبق روال همیشگی پزشک پرداخت می‌شود.
            </span>
          </div>
        </div>
      </section>

      <section className="px-5 pt-4 pb-1.5 bg-white shadow-card md:rounded-lg">
        <h2 className="m-0 mb-1 text-sm font-bold text-slate-900">پرسش‌های متداول</h2>
        {FAQ.map((item, index) => (
          <div key={item.q} className="border-0 border-b border-solid border-slate-100">
            <button
              type="button"
              aria-expanded={openFaq === index}
              onClick={() => setOpenFaq(openFaq === index ? null : index)}
              className="flex items-center justify-between w-full gap-2 p-0 text-[13px] font-medium text-right bg-transparent border-0 min-h-[48px] text-[#2B2F33]"
            >
              <span>{item.q}</span>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#737373"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden
                className={`shrink-0 transition-transform ${openFaq === index ? 'rotate-180' : ''}`}
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            {openFaq === index && <p className="m-0 pb-3 text-[13px] leading-[1.9] text-slate-600">{item.a}</p>}
          </div>
        ))}
        <a
          href={DABBEH_SUPPORT_URL}
          target="_blank"
          rel="noreferrer"
          data-testid="dabbeh-checkout-support"
          className="flex items-center justify-between min-h-[48px] text-[13px] text-slate-600"
        >
          <span>
            پرسش دیگری دارید؟ <b className="font-bold text-primary">ارتباط با پشتیبانی</b>
          </span>
          <ChevronIcon dir="left" className="text-primary" />
        </a>
      </section>

      <footer className="fixed bottom-0 left-0 right-0 z-10 px-4 pt-3 pb-4 bg-white shadow-[0_-7px_25px_rgba(152,161,169,0.145)] md:max-w-md md:mx-auto">
        {failure && (
          <div className="p-3 mb-2.5 text-[13px] leading-[1.85] text-red-800 border border-solid rounded-lg bg-red-50 border-red-300" role="alert" data-testid="dabbeh-pay-failed">
            {failure}
          </div>
        )}
        <button
          type="button"
          onClick={handlePay}
          disabled={paying}
          data-testid="dabbeh-pay"
          className="w-full h-12 text-sm font-bold text-white border border-solid rounded-lg bg-primary border-primary disabled:opacity-70"
        >
          {paying ? 'لطفاً صبر کنید…' : 'پرداخت و ورود به صف'}
        </button>
      </footer>
    </div>
  );
};

export default DabbehCheckoutView;
