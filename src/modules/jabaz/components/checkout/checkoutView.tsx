import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { JABAZ_HOLD_MINUTES, JABAZ_NAME, JABAZ_PRICE_TOMAN, JABAZ_ROUTES, faNumber, faPrice } from '../../constants';
import { useMounted } from '../../prototype';
import { isJabazRolloutSlug } from '../../rollout';
import { useJabazStore } from '../../store/jabazStore';

const FEATURES = [
  'اطلاع‌رسانی فوری با پیامک',
  `رزرو ${faNumber(JABAZ_HOLD_MINUTES)} دقیقه‌ای نوبت برای شما`,
  'ورود به صف چند پزشک با یک اشتراک',
  'پشتیبانی اختصاصی نوبت دهی ۲۴ ساعته',
];

const FAQ = [
  {
    q: `اگر نوبت را در مهلت ${faNumber(JABAZ_HOLD_MINUTES)} دقیقه تأیید نکنم، چه می‌شود؟`,
    a: 'نوبت به نفر بعدی صف داده می‌شود و شما به انتهای صف منتقل می‌شوید.',
  },
  {
    q: 'با یک اشتراک چند نوبت می‌توانم دریافت کنم؟',
    a: 'با یک اشتراک می‌توانید هم‌زمان در صف چند پزشک باشید؛ از هر پزشک یک نوبت.',
  },
  {
    q: 'پس از پایان یک ماه، اشتراک چگونه تمدید می‌شود؟',
    a: 'تمدید خودکار نیست. سه روز پیش از پایان اشتراک پیامک یادآوری ارسال می‌شود و می‌توانید آن را تمدید کنید.',
  },
];

const Check = () => (
  <span className="flex items-center justify-center w-5 h-5 rounded-full shrink-0 bg-[#EFF3FF] text-primary">
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  </span>
);

/** TP3 — the one-month subscription, on one screen. Payment is not wired yet: the button succeeds at once. */
export const JabazCheckoutView = () => {
  const router = useRouter();
  const mounted = useMounted();
  const draft = useJabazStore(state => state.draft);
  const purchase = useJabazStore(state => state.purchase);
  const isLogin = useUserInfoStore(state => state.isLogin);
  const { handleOpenLoginModal } = useLoginModalContext();
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [paying, setPaying] = useState(false);

  const allowed = !!draft && isJabazRolloutSlug(draft.slug);
  useEffect(() => {
    if (mounted && !allowed) router.replace('/');
  }, [mounted, allowed, router]);

  if (!mounted || !allowed) return null;

  const pay = () => {
    setPaying(true);
    const membership = purchase();
    router.replace(`${JABAZ_ROUTES.receipt}?slug=${encodeURIComponent(membership?.doctor.slug ?? '')}`);
  };

  const handlePay = () => {
    if (isLogin) return pay();
    handleOpenLoginModal({ state: true, postLogin: () => pay() });
  };

  return (
    <div className="flex flex-col w-full gap-2 pb-28 bg-[#F2F3F5] md:max-w-md md:mx-auto md:pt-4" data-testid="jabaz-checkout">
      <section className="flex flex-col gap-4 p-5 bg-white shadow-card">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-12 h-12 rounded-xl shrink-0 bg-[#EFF3FF] text-primary">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
              <path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4" />
            </svg>
          </span>
          <div className="flex flex-col gap-1">
            <h1 className="m-0 text-base font-bold">اشتراک یک‌ماهه {JABAZ_NAME}</h1>
            <span className="text-xs text-slate-500">دریافت نوبت پزشکان پرمراجعه، بدون پیگیری مداوم</span>
          </div>
        </div>

        <div className="flex items-center justify-between px-4 py-3 border border-solid rounded-lg bg-[#F8FAFB] border-slate-200">
          <span className="flex flex-col gap-0.5">
            <span className="text-sm text-slate-600">مبلغ اشتراک</span>
            <span className="text-[11px] text-slate-500">اعتبار: یک ماه از زمان پرداخت</span>
          </span>
          <span className="flex items-baseline gap-1">
            <span className="text-xl font-extrabold text-slate-900">{faPrice(JABAZ_PRICE_TOMAN)}</span>
            <span className="text-[13px] text-slate-600">تومان</span>
          </span>
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-[13px] font-semibold text-slate-600">امکانات اشتراک</span>
          <ul className="flex flex-col gap-3 p-0 m-0 text-sm list-none">
            {FEATURES.map(feature => (
              <li key={feature} className="flex items-center gap-2.5">
                <Check />
                {feature}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="px-5 pt-4 pb-1.5 bg-white shadow-card">
        <h2 className="m-0 mb-1 text-sm font-bold">پرسش‌های متداول</h2>
        {FAQ.map((item, index) => (
          <div key={item.q} className={index < FAQ.length - 1 ? 'border-0 border-b border-solid border-slate-100' : ''}>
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
                stroke="#64748B"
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
      </section>

      <footer className="fixed bottom-0 left-0 right-0 z-10 px-4 pt-3 pb-4 bg-white shadow-[0_-7px_25px_rgba(152,161,169,0.145)] md:max-w-md md:mx-auto">
        <button
          type="button"
          onClick={handlePay}
          disabled={paying}
          data-testid="jabaz-pay"
          className="w-full h-12 text-sm font-bold text-white border border-solid rounded-lg bg-primary border-primary disabled:opacity-70"
        >
          {paying ? 'لطفاً صبر کنید…' : 'پرداخت و ورود به صف'}
        </button>
      </footer>
    </div>
  );
};

export default JabazCheckoutView;
