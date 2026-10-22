import Modal from '@/common/components/atom/modal/modal';
import { TomanPrice } from '@/common/components/atom/toman/toman';
import useModal from '@/common/hooks/useModal';
import ChevronIcon from '@/common/components/icons/chevron';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useRouter } from 'next/router';
import { toast } from 'react-hot-toast';
import { useEffect, useRef } from 'react';
import {
  JABAZ_HOLD_MINUTES,
  JABAZ_PRICE_TOMAN,
  JABAZ_ROUTES,
  JABAZ_SUBSCRIPTION_DAYS,
  JABAZ_SUPPORT_URL,
  faNumber,
  faSeat,
  faPrice,
} from '../../constants';
import { checkSubscription, isRealBilling } from '../../billing';
import { formatDate } from '../../functions/formatDateTime';
import { useMounted } from '../../prototype';
import { isJabazRolloutSlug } from '../../rollout';
import { leaveQueue, useQueueSync } from '../../queue';
import { isSubscriptionActive, useJabazStore } from '../../store/jabazStore';
import type { JabazDoctor, JabazSubscription } from '../../types';
import JabazLeaveSheet from '../leaveSheet/leaveSheet';
import { DoctorAvatar, Note, OutlineButton, StatusChip } from '../shared';

const DAY = 24 * 3600_000;

const DoctorHead = ({ doctor, divider }: { doctor: JabazDoctor; divider: string }) => (
  <div className={`flex items-center gap-2.5 px-4 py-3 border-0 border-b border-solid ${divider}`}>
    <DoctorAvatar src={doctor.avatar} name={doctor.name} size={40} />
    <div className="flex flex-col flex-1 min-w-0 gap-0.5">
      <span className="text-sm font-bold truncate">دکتر {doctor.name}</span>
      {/* the clinic, one line («…» when long); the expertise only when the clinic is unknown */}
      {(doctor.centerName || doctor.expertise) && (
        <span className="text-xs truncate text-slate-500" data-testid="jabaz-receipt-clinic">
          {doctor.centerName || doctor.expertise}
        </span>
      )}
    </div>
  </div>
);

/** The purchase receipt (sheet on mobile). */
const PurchaseModal = ({ subscription, isOpen, onClose }: { subscription: JabazSubscription; isOpen: boolean; onClose: () => void }) => {
  const rows = [
    { label: 'نوع اشتراک', value: 'یک‌ماهه' },
    { label: 'مبلغ', value: <TomanPrice>{faPrice(subscription.pricePaid)}</TomanPrice> },
    { label: 'تاریخ پرداخت', value: formatDate(subscription.startedAt, true) },
    { label: 'اعتبار تا', value: formatDate(subscription.endsAt, true) },
    ...(subscription.trackingCode
      ? [
          {
            label: 'کد پیگیری',
            value: (
              <span dir="ltr" className="break-all">
                {subscription.trackingCode}
              </span>
            ),
          },
        ]
      : []),
  ];
  return (
    <Modal name="jabaz-purchase" title="رسید خرید اشتراک" isOpen={isOpen} onClose={onClose}>
      <div className="flex flex-col gap-3.5 text-sm">
        {rows.map(row => (
          <div key={row.label} className="flex items-center justify-between gap-3">
            <span className="text-slate-500 whitespace-nowrap">{row.label}</span>
            <span className="min-w-0 font-bold text-left">{row.value}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
};

/**
 * TP4c — the subscription at a glance, on every visit after the first: plan, days left as a thin bar,
 * end date; the purchase receipt one tap away.
 */
const SubscriptionStatus = ({ subscription, onRenew }: { subscription: JabazSubscription | null; onRenew: () => void }) => {
  const { handleOpen, handleClose, modalProps } = useModal();
  // null: Plus says there is no active subscription and its dates were not seen on this page
  const active = isSubscriptionActive(subscription);
  const msLeft = subscription ? new Date(subscription.endsAt).getTime() - Date.now() : 0;
  const left = Math.min(JABAZ_SUBSCRIPTION_DAYS, Math.max(0, Math.ceil(msLeft / DAY)));
  const share = Math.min(1, Math.max(0, msLeft / (JABAZ_SUBSCRIPTION_DAYS * DAY)));
  return (
    <div
      className="flex flex-col gap-2.5 px-4 py-3.5 bg-white border border-solid rounded-xl border-slate-200"
      data-testid="jabaz-subscription-status"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          <span className="text-sm font-bold text-[#2B2F33]">اشتراک یک‌ماهه</span>
          <StatusChip tone={active ? 'green' : 'gray'} dot={active}>
            {active ? 'فعال' : 'پایان یافته'}
          </StatusChip>
        </span>
        {active && (
          <span className="text-xs text-slate-500 whitespace-nowrap" data-testid="jabaz-subscription-left">
            {left > 1 ? (
              <>
                <b className="text-sm font-extrabold text-[#2B2F33]">{faNumber(left)}</b> روز مانده
              </>
            ) : (
              'کمتر از یک روز مانده'
            )}
          </span>
        )}
      </div>
      {active && (
        <div className="h-1.5 overflow-hidden rounded-full bg-[#EFF3FF]" role="presentation">
          {/* fills from the right (RTL start) and empties as the days pass */}
          <div className="h-full rounded-full bg-primary" style={{ width: `${(share * 100).toFixed(1)}%` }} />
        </div>
      )}
      <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
        <span>{subscription ? `${active ? 'اعتبار تا' : 'پایان اعتبار:'} ${formatDate(subscription.endsAt, true)}` : ''}</span>
        {!active && (
          <button
            type="button"
            onClick={onRenew}
            data-testid="jabaz-subscription-renew"
            className="p-0 text-xs font-bold bg-transparent border-0 text-primary"
          >
            تمدید اشتراک
          </button>
        )}
        {active && (
          <button
            type="button"
            onClick={handleOpen}
            data-testid="jabaz-purchase-receipt"
            className="p-0 text-xs font-bold bg-transparent border-0 text-primary"
          >
            رسید خرید
          </button>
        )}
      </div>
      {subscription && <PurchaseModal subscription={subscription} isOpen={modalProps.isOpen} onClose={handleClose} />}
    </div>
  );
};

const PurchaseRow = ({ subscription }: { subscription: JabazSubscription }) => {
  const { handleOpen, handleClose, modalProps } = useModal();
  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        data-testid="jabaz-purchase-receipt"
        className="flex items-center w-full gap-3 px-4 py-3 text-right bg-white border border-solid rounded-lg border-slate-200 text-[#2B2F33]"
      >
        <span className="flex items-center justify-center w-10 h-10 rounded-lg shrink-0 bg-[#F8FAFB] text-slate-600">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
            <path d="M9 8h6M9 12h6" />
          </svg>
        </span>
        <span className="flex flex-col flex-grow min-w-0 gap-0.5">
          <span className="text-sm font-bold">رسید خرید اشتراک یک‌ماهه</span>
          <span className="text-xs truncate text-slate-500">اعتبار تا {formatDate(subscription.endsAt, true)}</span>
        </span>
        <ChevronIcon dir="left" className="text-slate-500 shrink-0" />
      </button>
      <PurchaseModal subscription={subscription} isOpen={modalProps.isOpen} onClose={handleClose} />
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
          <svg
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#EF4444"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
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
              <span className="font-bold">یک‌ماهه</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">مبلغ:</span>
              <TomanPrice className="font-bold">{faPrice(JABAZ_PRICE_TOMAN)}</TomanPrice>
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
  /** Right after paying / joining (`&joined=1`): the confirmation. Any later visit is the queue's status page. */
  const joined = router.query.joined === '1';
  const membership = useJabazStore(state => (slug ? state.memberships[slug] : undefined));
  const draft = useJabazStore(state => state.draft);
  const subscription = useJabazStore(state => state.subscription);
  const plusAnswer = useJabazStore(state => state.plusAnswer);
  const setSubscription = useJabazStore(state => state.setSubscription);
  const setDraft = useJabazStore(state => state.setDraft);
  const isLogin = useUserInfoStore(state => state.isLogin);
  const synced = useQueueSync();
  // with real billing the card shows what Plus says, not what this device remembers
  useEffect(() => {
    if (!isLogin || !isRealBilling()) return;
    let cancelled = false;
    checkSubscription().then(result => {
      if (cancelled || result === undefined) return;
      if (result) setSubscription(result);
      else useJabazStore.getState().endSubscription();
    });
    return () => {
      cancelled = true;
    };
  }, [isLogin, setSubscription]);
  const { handleOpen: openLeave, handleClose: closeLeave, modalProps: leaveProps } = useModal();
  /** Set while leaving: the seat is gone on purpose, the page goes to the doctor, not home. */
  const leavingRef = useRef(false);

  const failedDoctor = failed && draft && isJabazRolloutSlug(draft.slug) ? draft : null;
  const allowed = failedDoctor || (membership && isJabazRolloutSlug(membership.doctor.slug));
  useEffect(() => {
    // with the queue service, a seat this device does not know yet may still come from it
    if (mounted && router.isReady && synced && !allowed && !leavingRef.current) router.replace('/');
  }, [mounted, synced, allowed, router]);

  if (!mounted || !allowed) return null;

  if (failedDoctor) {
    return (
      <div className="flex flex-col w-full gap-2 bg-[#F2F2F2] md:max-w-md md:mx-auto md:pt-4">
        <FailedReceipt doctor={failedDoctor} />
      </div>
    );
  }

  const seat = membership!;
  // just paid → the purchase receipt; joined with a subscription, or any later visit → the subscription status
  const showReceipt = joined && !seat.viaSubscription;
  /** Plus says the subscription is not active: nothing is reserved until renewal (same words as the card). */
  const subscriptionEnded = plusAnswer === 'none' || (!!subscription && !isSubscriptionActive(subscription));

  return (
    <div className="flex flex-col w-full gap-2 bg-[#F2F2F2] md:max-w-md md:mx-auto md:pt-4" data-testid="jabaz-receipt">
      <section className={`flex flex-col gap-5 px-5 pb-5 bg-white shadow-card ${joined ? 'pt-6' : 'pt-5'}`}>
        {joined && (
          <div className="flex flex-col items-center gap-2 text-center" data-testid="jabaz-receipt-joined">
            <svg
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#16A34A"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M7.5 12.5l3 3 6-6.5" />
            </svg>
            <h1 className="m-0 mt-1 text-[17px] font-bold text-green-600">ورود شما در صف دریافت نوبت ثبت شد</h1>
            <p className="m-0 text-[13px] leading-[1.8] text-slate-500">وضعیت صف را می‌توانید از «نوبت‌های من» پیگیری کنید.</p>
          </div>
        )}

        <div className="overflow-hidden border border-solid rounded-xl border-[#DCE5FF]">
          <DoctorHead doctor={seat.doctor} divider="border-[#DCE5FF]" />
          <div className="flex flex-col gap-3.5 p-4 bg-[#F5F8FF]">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[13px] text-slate-600">جایگاه شما در صف:</span>
              <span className="text-[26px] font-extrabold leading-tight text-primary" data-testid="jabaz-receipt-position">
                {faSeat(seat.position)}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4 p-5 bg-white shadow-card">
        <Note tone={subscriptionEnded ? 'warning' : 'info'}>
          {subscriptionEnded
            ? 'اشتراک شما تمام شده است؛ تا تمدید آن، نوبتی برایتان رزرو نمی‌شود.'
            : `پس از رزرو نوبت برای شما، ${faNumber(JABAZ_HOLD_MINUTES)} دقیقه برای تأیید آن فرصت دارید.`}
        </Note>
        {(subscription || subscriptionEnded) &&
          (showReceipt && subscription && !subscriptionEnded ? (
            <PurchaseRow subscription={subscription} />
          ) : (
            <SubscriptionStatus
              subscription={subscription}
              onRenew={() => {
                setDraft(seat.doctor);
                router.push(JABAZ_ROUTES.checkout);
              }}
            />
          ))}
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
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            ورود به صف پزشک دیگر
          </OutlineButton>
          <div className="flex items-center justify-center gap-2">
            <a href={JABAZ_SUPPORT_URL} target="_blank" rel="noreferrer" className="px-3 py-2.5 text-xs font-bold text-slate-600">
              ارتباط با پشتیبانی
            </a>
            <span className="w-px h-4 bg-slate-200" />
            <button
              type="button"
              onClick={openLeave}
              data-testid="jabaz-receipt-leave"
              className="px-3 py-2.5 text-xs font-bold text-red-500 bg-transparent border-0"
            >
              خروج از صف
            </button>
          </div>
        </div>
      </section>

      <JabazLeaveSheet
        isOpen={leaveProps.isOpen}
        onClose={closeLeave}
        membership={seat}
        onConfirm={async () => {
          if (leavingRef.current) return;
          leavingRef.current = true;
          try {
            await leaveQueue(seat.doctor.slug);
          } catch (error) {
            leavingRef.current = false;
            toast.error(error instanceof Error ? error.message : 'خروج از صف انجام نشد؛ دوباره تلاش کنید.');
            return;
          }
          closeLeave();
          router.replace(`/dr/${seat.doctor.slug}/`);
        }}
      />
    </div>
  );
};

export default JabazReceiptView;
