import { Toman } from '@/common/components/atom/toman/toman';
import ChevronIcon from '@/common/components/icons/chevron';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { JABAZ_HOLD_MINUTES, JABAZ_NAME, JABAZ_PRICE_TOMAN, JABAZ_ROUTES, JABAZ_SUPPORT_URL, faNumber, faPrice } from '../../constants';
import { useMounted } from '../../prototype';
import { isJabazRolloutSlug } from '../../rollout';
import { useJabazStore } from '../../store/jabazStore';
import * as scenes from '../scene/scenes';
import { Scene } from '../shared';

/**
 * What the patient gets, as outcomes (docs: booking-waitlist requirements §۱, §۴): the opening-minute rush
 * that feels like a lottery replaced by a fair order, a one-tap confirmation, a seat they can always see.
 */
const FEATURES = [
  'رزرو خودکار به ترتیب صف، بدون رقابت سر ساعت',
  `پیامک فوری و ${faNumber(JABAZ_HOLD_MINUTES)} دقیقه فرصت برای تأیید با یک لمس`,
  'ورود به صف پزشکان پرنوبت با یک اشتراک',
  'مشاهدهٔ جایگاه شما در صف، در هر لحظه',
  'پشتیبانی اختصاصی نوبت‌دهی، ۲۴ ساعته',
];

const FAQ = [
  {
    q: 'نوبت چگونه به من می‌رسد؟',
    a: 'هر نوبتی که برای این پزشک باز شود، چه نوبت‌های تازه و چه نوبت‌هایی که لغو می‌شوند، به ترتیب صف برای اعضای صف رزرو می‌شود. نوبت شما که رسید، پیامکی با لینک تأیید برایتان ارسال می‌شود.',
  },
  {
    q: `اگر نوبت را در مهلت ${faNumber(JABAZ_HOLD_MINUTES)} دقیقه تأیید نکنم، چه می‌شود؟`,
    a: 'نوبت به نفر بعدی صف می‌رسد و شما به انتهای صف منتقل می‌شوید؛ اشتراک شما همچنان فعال است.',
  },
  {
    q: 'آیا هزینهٔ ویزیت هم در مبلغ اشتراک است؟',
    a: 'خیر. مبلغ اشتراک فقط برای خدمت صف است. ثبت نوبت مثل همیشه در پذیرش۲۴ انجام می‌شود و هزینهٔ ویزیت جدا و طبق روال همیشگی پزشک است.',
  },
  {
    q: 'با یک اشتراک چند نوبت می‌توانم دریافت کنم؟',
    a: 'با یک اشتراک می‌توانید هم‌زمان در صف چند پزشک باشید؛ از هر پزشک یک نوبت.',
  },
  {
    q: 'جایگاهم در صف را کجا ببینم؟',
    a: 'جایگاه و وضعیت صف شما همیشه در «نوبت‌های من» در دسترس است و هر زمان بخواهید می‌توانید از همان‌جا از صف خارج شوید.',
  },
  {
    q: 'پس از پایان یک ماه، اشتراک چگونه تمدید می‌شود؟',
    a: 'تمدید خودکار نیست. سه روز پیش از پایان اشتراک پیامک یادآوری ارسال می‌شود و می‌توانید آن را تمدید کنید.',
  },
  {
    q: 'آیا مبلغ اشتراک بازگردانده می‌شود؟',
    a: 'مبلغ اشتراک به‌طور معمول بازگردانده نمی‌شود، اما در موارد استثنایی امکان بازگشت وجه وجود دارد. کافی است درخواست خود را از طریق پشتیبانی ثبت کنید؛ درخواست شما بررسی می‌شود و در صورت تأیید، مبلغ به حساب شما بازگردانده می‌شود.',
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
 * «ثبت نوبت» never sits next to the price. Payment is not wired yet: the button succeeds at once.
 */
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
    <div className="flex flex-col w-full gap-2 pb-28 bg-[#F2F3F5] md:max-w-md md:mx-auto md:pt-4 md:gap-3" data-testid="jabaz-checkout">
      <section className="flex flex-col gap-5 px-5 pt-5 pb-6 bg-white shadow-card md:rounded-lg">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="w-full px-4 pt-4 pb-2 rounded-xl bg-[#F5F8FF]">
            <Scene svg={scenes.front} className="w-[232px] mx-auto" />
          </div>
          <h1 className="m-0 mt-2 text-[17px] font-bold text-[#2B2F33]">اشتراک یک‌ماهه {JABAZ_NAME}</h1>
          <p className="m-0 text-[13px] leading-[1.8] text-slate-500">ورود به صف دریافت نوبت پزشکان پرمراجعه</p>
        </div>

        <div className="overflow-hidden border-2 border-solid rounded-xl border-primary" data-testid="jabaz-plan">
          <div className="flex items-center justify-between gap-3 px-4 py-3.5 bg-[#F5F8FF]">
            <span className="flex items-center gap-2.5">
              <span aria-hidden className="flex items-center justify-center w-5 h-5 rounded-full shrink-0 bg-primary">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-bold text-[#2B2F33]">اشتراک یک‌ماهه</span>
                <span className="text-[11px] text-slate-500">اعتبار: یک ماه از زمان پرداخت</span>
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-slate-900 whitespace-nowrap" data-testid="jabaz-plan-price">
              <strong className="text-xl font-extrabold tabular-nums">{faPrice(JABAZ_PRICE_TOMAN)}</strong>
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
        <a
          href={JABAZ_SUPPORT_URL}
          target="_blank"
          rel="noreferrer"
          data-testid="jabaz-checkout-support"
          className="flex items-center justify-between min-h-[48px] text-[13px] text-slate-600"
        >
          <span>
            پرسش دیگری دارید؟ <b className="font-bold text-primary">ارتباط با پشتیبانی</b>
          </span>
          <ChevronIcon dir="left" className="text-primary" />
        </a>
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
