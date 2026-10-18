import Modal from '@/common/components/atom/modal/modal';
import useModal from '@/common/hooks/useModal';
import ChevronIcon from '@/common/components/icons/chevron';
import { useRouter } from 'next/router';
import { useEffect, useRef } from 'react';
import { JABAZ_HOLD_MINUTES, JABAZ_NAME, JABAZ_PRICE_TOMAN, JABAZ_ROUTES, JABAZ_SUBSCRIPTION_DAYS, JABAZ_SUPPORT_URL, faNumber, faPrice } from '../../constants';
import { formatDate } from '../../functions/formatDateTime';
import { useMounted } from '../../prototype';
import { isJabazRolloutSlug } from '../../rollout';
import { isSubscriptionActive, useJabazStore } from '../../store/jabazStore';
import type { JabazDoctor, JabazSubscription } from '../../types';
import JabazLeaveSheet from '../leaveSheet/leaveSheet';
import * as scenes from '../scene/scenes';
import { DoctorAvatar, Note, OutlineButton, Scene, releaseText } from '../shared';

const DAY = 24 * 3600_000;

const DoctorHead = ({ doctor, divider }: { doctor: JabazDoctor; divider: string }) => (
  <div className={`flex items-center gap-2.5 px-4 py-3 border-0 border-b border-solid ${divider}`}>
    <DoctorAvatar src={doctor.avatar} name={doctor.name} size={40} />
    <div className="flex flex-col min-w-0 gap-0.5">
      <span className="text-sm font-bold truncate">دکتر {doctor.name}</span>
      {doctor.expertise && <span className="text-xs truncate text-slate-500">{doctor.expertise}</span>}
    </div>
  </div>
);

/** TP4c — the active subscription at a glance: remaining-days ring, plan, validity. */
const SubscriptionStatus = ({ subscription }: { subscription: JabazSubscription }) => {
  const left = Math.max(0, Math.ceil((new Date(subscription.endsAt).getTime() - Date.now()) / DAY));
  const circumference = 2 * Math.PI * 23;
  const offset = circumference * (1 - Math.min(1, left / JABAZ_SUBSCRIPTION_DAYS));
  return (
    <div className="flex items-center gap-3.5 px-4 py-3.5 border border-solid rounded-[14px] bg-[#F5F8FF] border-[#DCE5FF]" data-testid="jabaz-subscription-status">
      <div className="relative w-[60px] h-[60px] shrink-0">
        <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden>
          <circle cx="30" cy="30" r="23" fill="#ffffff" stroke="#DCE5FF" strokeWidth="5" />
          <circle
            cx="30"
            cy="30"
            r="23"
            fill="none"
            stroke="#3861FB"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference.toFixed(1)}
            strokeDashoffset={offset.toFixed(1)}
            transform="rotate(-90 30 30)"
          />
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
          <span className="text-base font-extrabold text-[#2B2F33]">{faNumber(left)}</span>
          <span className="text-[10px] text-slate-500">روز</span>
        </span>
      </div>
      <div className="flex flex-col flex-grow min-w-0 gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold">اشتراک {JABAZ_NAME}</span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-bold text-green-700 rounded-full bg-green-50">
            <span className="w-1.5 h-1.5 rounded-full bg-green-600" />
            فعال
          </span>
        </div>
        <span className="text-xs text-slate-600">
          باقی‌مانده از {faNumber(JABAZ_SUBSCRIPTION_DAYS)} روز · اعتبار تا {formatDate(subscription.endsAt)}
        </span>
      </div>
    </div>
  );
};

const PurchaseRow = ({ subscription }: { subscription: JabazSubscription }) => {
  const { handleOpen, handleClose, modalProps } = useModal();
  const rows = [
    { label: 'نوع اشتراک', value: `یک‌ماهه ${JABAZ_NAME}` },
    { label: 'مبلغ', value: `${faPrice(subscription.pricePaid)} تومان` },
    { label: 'تاریخ پرداخت', value: formatDate(subscription.startedAt, true) },
    { label: 'اعتبار تا', value: formatDate(subscription.endsAt, true) },
    { label: 'کد پیگیری', value: <span dir="ltr">{subscription.trackingCode}</span> },
  ];
  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        data-testid="jabaz-purchase-receipt"
        className="flex items-center w-full gap-3 px-4 py-3 text-right bg-white border border-solid rounded-lg border-slate-200 text-[#2B2F33]"
      >
        <span className="flex items-center justify-center w-10 h-10 rounded-lg shrink-0 bg-[#F8FAFB] text-slate-600">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
            <path d="M9 8h6M9 12h6" />
          </svg>
        </span>
        <span className="flex flex-col flex-grow gap-0.5">
          <span className="text-sm font-bold">رسید خرید اشتراک</span>
          <span className="text-xs text-slate-500">یک‌ماهه {JABAZ_NAME}، اعتبار تا {formatDate(subscription.endsAt, true)}</span>
        </span>
        <ChevronIcon dir="left" className="text-slate-500 shrink-0" />
      </button>
      <Modal name="jabaz-purchase" title="رسید خرید اشتراک" isOpen={modalProps.isOpen} onClose={handleClose}>
        <div className="flex flex-col gap-3.5 text-sm">
          {rows.map(row => (
            <div key={row.label} className="flex items-center justify-between gap-3">
              <span className="text-slate-500">{row.label}</span>
              <span className="font-bold">{row.value}</span>
            </div>
          ))}
        </div>
      </Modal>
    </>
  );
};

/** TP4b — the payment did not go through; nothing was joined. */
const FailedReceipt = ({ doctor }: { doctor: JabazDoctor }) => {
  const router = useRouter();
  return (
    <>
      <section className="flex flex-col gap-5 px-5 pt-6 pb-5 bg-white shadow-card" data-testid="jabaz-receipt-failed">
        <div className="flex flex-col items-center gap-2 text-center">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="10" />
            <path d="M9 9l6 6M15 9l-6 6" />
          </svg>
          <h1 className="m-0 mt-1 text-[17px] font-bold text-red-500">پرداخت ناموفق بود</h1>
          <p className="m-0 text-[13px] leading-[1.8] text-slate-500">
            اگر مبلغی از حساب شما کسر شده باشد، حداکثر تا ۷۲ ساعت آینده به حساب شما بازگردانده می‌شود.
          </p>
        </div>
        <div className="overflow-hidden border border-solid rounded-xl border-slate-200">
          <DoctorHead doctor={doctor} divider="border-slate-200" />
          <div className="flex flex-col gap-3 px-4 py-3 text-[13px]">
            <div className="flex justify-between">
              <span className="text-slate-500">اشتراک:</span>
              <span className="font-bold">یک‌ماهه {JABAZ_NAME}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">مبلغ:</span>
              <span className="font-bold">{faPrice(JABAZ_PRICE_TOMAN)} تومان</span>
            </div>
          </div>
        </div>
        <Note tone="plain">شما هنوز وارد صف این پزشک نشده‌اید. پس از پرداخت موفق، جایگاه شما در صف ثبت می‌شود.</Note>
      </section>
      <section className="flex flex-col gap-3 p-5 bg-white shadow-card">
        <button
          type="button"
          onClick={() => router.push(JABAZ_ROUTES.checkout)}
          className="h-12 text-sm font-bold text-white border border-solid rounded-lg bg-primary border-primary"
        >
          پرداخت دوباره
        </button>
        <OutlineButton onClick={() => router.push(`/dr/${doctor.slug}/`)}>بازگشت به صفحهٔ پزشک</OutlineButton>
        <a href={JABAZ_SUPPORT_URL} target="_blank" rel="noreferrer" className="py-2.5 text-xs font-bold text-center text-slate-600">
          ارتباط با پشتیبانی
        </a>
      </section>
    </>
  );
};

/**
 * TP4 — after joining: the seat (with «شما» in the picture), the hold rule, the purchase receipt (or,
 * when joined with an active subscription, the subscription status — TP4c), and the next steps.
 */
export const JabazReceiptView = () => {
  const router = useRouter();
  const mounted = useMounted();
  const slug = typeof router.query.slug === 'string' ? router.query.slug : '';
  // not `status`: the site's wallet sheet reacts to `?status=failed` globally
  const failed = router.query.payment === 'failed';
  const membership = useJabazStore(state => (slug ? state.memberships[slug] : undefined));
  const draft = useJabazStore(state => state.draft);
  const subscription = useJabazStore(state => state.subscription);
  const leave = useJabazStore(state => state.leave);
  const { handleOpen: openLeave, handleClose: closeLeave, modalProps: leaveProps } = useModal();
  /** Set while leaving: the seat is gone on purpose, the page goes to the doctor, not home. */
  const leavingRef = useRef(false);

  const failedDoctor = failed && draft && isJabazRolloutSlug(draft.slug) ? draft : null;
  const allowed = failedDoctor || (membership && isJabazRolloutSlug(membership.doctor.slug));
  useEffect(() => {
    if (mounted && router.isReady && !allowed && !leavingRef.current) router.replace('/');
  }, [mounted, allowed, router]);

  if (!mounted || !allowed) return null;

  if (failedDoctor) {
    return (
      <div className="flex flex-col w-full gap-2 bg-[#F2F3F5] md:max-w-md md:mx-auto md:pt-4">
        <FailedReceipt doctor={failedDoctor} />
      </div>
    );
  }

  const seat = membership!;
  const release = releaseText(seat.doctor.releaseAt);
  const showSubscription = seat.viaSubscription && subscription && isSubscriptionActive(subscription);

  return (
    <div className="flex flex-col w-full gap-2 bg-[#F2F3F5] md:max-w-md md:mx-auto md:pt-4" data-testid="jabaz-receipt">
      <section className="flex flex-col gap-5 px-5 pt-6 pb-5 bg-white shadow-card">
        <div className="flex flex-col items-center gap-2 text-center">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#16A34A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="10" />
            <path d="M7.5 12.5l3 3 6-6.5" />
          </svg>
          <h1 className="m-0 mt-1 text-[17px] font-bold text-green-600">عضویت شما در صف انتظار ثبت شد</h1>
          <p className="m-0 text-[13px] leading-[1.8] text-slate-500">وضعیت صف را می‌توانید از «نوبت‌های من» پیگیری کنید.</p>
        </div>

        <div className="overflow-hidden border border-solid rounded-xl border-[#DCE5FF]">
          <DoctorHead doctor={seat.doctor} divider="border-[#DCE5FF]" />
          <div className="flex flex-col gap-3.5 p-4 bg-[#F5F8FF]">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[13px] text-slate-600">جایگاه شما در صف:</span>
              <span className="text-[26px] font-extrabold leading-tight text-primary">نفر {faNumber(seat.position)}</span>
            </div>
            <div className="flex flex-col gap-2">
              <Scene svg={scenes.queueWithYou} />
              <span className="-mt-1 text-xs font-semibold text-right text-[#2A4FD9]">نوبت آزاد بعدی</span>
            </div>
            {release && (
              <div className="flex items-center justify-between px-3 py-2.5 text-[13px] bg-white rounded-lg">
                <span className="text-slate-500">بازگشایی بعدی نوبت‌ها</span>
                <span className="font-bold">{release}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4 p-5 bg-white shadow-card">
        <Note>
          پیامک نوبت حاوی لینک تأیید است. نوبت تا {faNumber(JABAZ_HOLD_MINUTES)} دقیقه پس از ارسال پیامک برای شما رزرو می‌ماند.
        </Note>
        {showSubscription ? <SubscriptionStatus subscription={subscription!} /> : subscription && <PurchaseRow subscription={subscription} />}
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => router.push(JABAZ_ROUTES.myTurns)}
            data-testid="jabaz-receipt-my-turns"
            className="h-12 text-sm font-bold text-white border border-solid rounded-lg bg-primary border-primary"
          >
            نوبت‌های من
          </button>
          <OutlineButton onClick={() => router.push('/')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
            ورود به صف پزشک دیگر
          </OutlineButton>
          <div className="flex items-center justify-center gap-2">
            <a href={JABAZ_SUPPORT_URL} target="_blank" rel="noreferrer" className="px-3 py-2.5 text-xs font-bold text-slate-600">
              ارتباط با پشتیبانی
            </a>
            <span className="w-px h-4 bg-slate-200" />
            <button type="button" onClick={openLeave} data-testid="jabaz-receipt-leave" className="px-3 py-2.5 text-xs font-bold text-red-500 bg-transparent border-0">
              خروج از صف
            </button>
          </div>
        </div>
      </section>

      <JabazLeaveSheet
        isOpen={leaveProps.isOpen}
        onClose={closeLeave}
        membership={seat}
        onConfirm={() => {
          closeLeave();
          leavingRef.current = true;
          leave(seat.doctor.slug);
          router.replace(`/dr/${seat.doctor.slug}/`);
        }}
      />
    </div>
  );
};

export default JabazReceiptView;
