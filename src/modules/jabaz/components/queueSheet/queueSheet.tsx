import Modal from '@/common/components/atom/modal/modal';
import CloseIcon from '@/common/components/icons/close';
import { TomanPrice } from '@/common/components/atom/toman/toman';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { sendDoctorProfileEvent } from '@/modules/profile/events/nightBatEvents';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { QueueApiError, isQueueApi } from '../../api';
import { fetchSubscription, isRealBilling } from '../../billing';
import { JABAZ_PRICE_TOMAN, JABAZ_ROUTES, JABAZ_SMS_LIVE, faNumber, faPrice } from '../../constants';
import { fetchQueueSummary, joinQueue } from '../../queue';
import { isSubscriptionActive, useJabazStore } from '../../store/jabazStore';
import type { JabazDoctor } from '../../types';
import { DoctorAvatar, PrimaryButton, releaseText } from '../shared';

interface JabazQueueSheetProps {
  isOpen: boolean;
  onClose: () => void;
  doctor: JabazDoctor;
}

/**
 * TP2 — the queue sheet (the site's Modal: bottom sheet on mobile, modal on desktop). The doctor and the
 * clinic up top, then what the queue does, one line on the queue right now, and the price by the button.
 * Four modes: not in the queue (→ checkout), nobody waiting yet, an active subscription (joins at once,
 * nothing to pay) and already in this queue (→ the seat).
 */
export const JabazQueueSheet = ({ isOpen, onClose, doctor }: JabazQueueSheetProps) => {
  const router = useRouter();
  const { handleOpenLoginModal } = useLoginModalContext();
  const isLogin = useUserInfoStore(state => state.isLogin);
  const membership = useJabazStore(state => state.memberships[doctor.slug]);
  const subscription = useJabazStore(state => state.subscription);
  const queueAhead = useJabazStore(state => state.queueAhead);
  const setDraft = useJabazStore(state => state.setDraft);
  const setSubscription = useJabazStore(state => state.setSubscription);
  const setQueueAhead = useJabazStore(state => state.setQueueAhead);
  const [joining, setJoining] = useState(false);
  /** The number of people waiting is shown only once the service has said it (never the placeholder). */
  const [countKnown, setCountKnown] = useState(!isQueueApi());

  // with the queue service: how many people really wait (no login needed)
  useEffect(() => {
    if (!isOpen || !isQueueApi()) return;
    let cancelled = false;
    fetchQueueSummary(doctor.slug).then(summary => {
      if (cancelled || summary?.waiting == null) return;
      setQueueAhead(summary.waiting);
      setCountKnown(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, doctor.slug, setQueueAhead]);

  // with real billing, an active subscription bought on another device counts here too
  useEffect(() => {
    if (!isOpen || !isLogin || !isRealBilling()) return;
    let cancelled = false;
    fetchSubscription().then(active => !cancelled && active && setSubscription(active));
    return () => {
      cancelled = true;
    };
  }, [isOpen, isLogin, setSubscription]);

  const subscribed = isSubscriptionActive(subscription);
  const mode = membership ? 'member' : subscribed ? 'subscriber' : queueAhead === 0 ? 'empty' : 'new';
  /** Nobody waiting yet (also for a subscriber, whose mode is `subscriber`): no people in the picture, no «۰ نفر». */
  const emptyQueue = !membership && queueAhead === 0;
  const release = releaseText(doctor.releaseAt);

  const withLogin = (action: () => void) => {
    if (isLogin) return action();
    handleOpenLoginModal({ state: true, postLogin: () => action() });
  };

  const handleAction = () => {
    sendDoctorProfileEvent('jabaz_sheet', 'continue', { slug: doctor.slug, mode });
    if (mode === 'member') {
      onClose();
      router.push(`${JABAZ_ROUTES.receipt}?slug=${encodeURIComponent(doctor.slug)}`);
      return;
    }
    withLogin(async () => {
      setDraft(doctor);
      if (mode === 'subscriber') {
        if (joining) return;
        setJoining(true);
        try {
          await joinQueue({ viaSubscription: true });
          onClose();
          router.push(`${JABAZ_ROUTES.receipt}?slug=${encodeURIComponent(doctor.slug)}&joined=1`);
        } catch (error) {
          // the service sees no active subscription (ended, or refunded): buy one
          if (error instanceof QueueApiError && error.status === 402) {
            onClose();
            router.push(JABAZ_ROUTES.checkout);
            return;
          }
          toast.error(error instanceof Error ? error.message : 'ورود به صف انجام نشد؛ دوباره تلاش کنید.');
        } finally {
          setJoining(false);
        }
        return;
      }
      onClose();
      router.push(JABAZ_ROUTES.checkout);
    });
  };

  // one phrasing in every mode: «… صف انتظار دریافت نوبت این پزشک …»
  const title = {
    new: 'در صف انتظار دریافت نوبت این پزشک قرار بگیرید',
    empty: 'اولین نفر صف انتظار دریافت نوبت این پزشک باشید',
    subscriber: 'بدون پرداخت دوباره، در صف انتظار دریافت نوبت این پزشک قرار بگیرید',
    member: 'شما در صف انتظار دریافت نوبت این پزشک هستید',
  }[mode];
  // what reaches the patient: the SMS only once it really goes out (JABAZ_SMS_LIVE); until then «نوبت‌های من»
  const reach = JABAZ_SMS_LIVE ? 'رزرو و پیامک می‌شود' : 'رزرو می‌شود و در «نوبت‌های من» نمایش داده می‌شود';
  const howItWorks = {
    new: `با رصد ۲۴ ساعته کنسلی‌ها و سهمیهٔ آیندهٔ پزشکان پرنوبت، اولین نوبت خالی به‌طور خودکار به ترتیب صف برای شما ${reach}.`,
    empty: `با رصد ۲۴ ساعته کنسلی‌ها و سهمیهٔ آیندهٔ این پزشک، اولین نوبت خالی به‌طور خودکار برای شما ${reach}.`,
    subscriber: `اشتراک شما فعال است؛ با ورود به صف، اولین نوبت خالی به‌طور خودکار به ترتیب صف برای شما ${reach}.`,
    member: JABAZ_SMS_LIVE
      ? 'اولین نوبت خالی به‌طور خودکار به ترتیب صف برای شما رزرو و پیامک می‌شود؛ وضعیت صف را از «نوبت‌های من» پیگیری کنید.'
      : 'اولین نوبت خالی به‌طور خودکار به ترتیب صف برای شما رزرو می‌شود؛ وضعیت صف را از «نوبت‌های من» پیگیری کنید.',
  }[mode];
  const clinic = doctor.centerName || doctor.expertise;

  return (
    <Modal name="jabaz-queue" noHeader isOpen={isOpen} onClose={onClose} bodyClassName="!p-0">
      <div className="flex flex-col" data-testid="jabaz-queue-sheet" data-mode={mode}>
        <div className="flex items-center gap-3 py-3 pl-3 pr-5 border-0 border-b border-solid border-slate-100">
          <DoctorAvatar src={doctor.avatar} name={doctor.name} size={40} />
          <div className="flex flex-col flex-1 min-w-0">
            <span className="text-sm font-bold truncate text-slate-800">دکتر {doctor.name}</span>
            {clinic && (
              <span className="text-xs truncate text-slate-500" data-testid="jabaz-sheet-clinic">
                {clinic}
              </span>
            )}
          </div>
          <button
            type="button"
            aria-label="بستن"
            onClick={onClose}
            className="flex items-center justify-center bg-transparent border-0 rounded-full w-9 h-9 shrink-0 text-slate-600"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-1.5 px-5 pt-5 pb-6">
          <span className="text-[15px] font-bold leading-[1.7] text-slate-800">{title}</span>
          <p className="m-0 text-[13.5px] leading-[1.95] text-slate-600">{howItWorks}</p>
          <div className="flex flex-wrap items-center gap-x-[18px] gap-y-1.5 mt-3 text-[12.5px] text-slate-500" data-testid="jabaz-sheet-count">
            {/* figures only once the service has said them — never a placeholder number */}
            {mode === 'member' ? (
              <span>
                جایگاه شما: <b className="text-[15px] font-extrabold text-primary">نفر {faNumber(membership!.position)} ام</b>
              </span>
            ) : !countKnown ? null : emptyQueue ? (
              <span>هنوز کسی در صف نیست</span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <ListIcon />
                <b className="text-[15px] font-extrabold text-primary">{faNumber(queueAhead)} نفر</b> در صف
              </span>
            )}
            {release && (
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon />
                بازگشایی بعدی: <b className="font-bold text-slate-700">{release}</b>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1.5 px-5 pt-3 pb-5 border-0 border-t border-solid border-slate-100">
          {(mode === 'new' || mode === 'empty') && (
            <div className="flex items-center justify-between px-0.5 text-xs" data-testid="jabaz-sheet-price">
              <span className="text-slate-600">اشتراک یک‌ماهه</span>
              <TomanPrice className="text-[13px] font-bold text-slate-900">{faPrice(JABAZ_PRICE_TOMAN)}</TomanPrice>
            </div>
          )}
          <PrimaryButton onClick={handleAction} testId="jabaz-sheet-cta" loading={joining}>
            {mode === 'member' ? 'مشاهده وضعیت' : mode === 'subscriber' ? 'ورود به صف' : 'ادامه و خرید اشتراک'}
          </PrimaryButton>
        </div>
      </div>
    </Modal>
  );
};

const ListIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden className="shrink-0 text-slate-400">
    <path d="M9 6h11M9 12h11M9 18h11" />
    <path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeWidth="2.6" />
  </svg>
);

const CalendarIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-slate-400">
    <rect x="4" y="5" width="16" height="15" rx="2.5" />
    <path d="M4 10h16M9 3v4M15 3v4" />
  </svg>
);

export default JabazQueueSheet;
