import Modal from '@/common/components/atom/modal/modal';
import { TomanPrice } from '@/common/components/atom/toman/toman';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { sendDoctorProfileEvent } from '@/modules/profile/events/nightBatEvents';
import { useRouter } from 'next/router';
import { JABAZ_NAME, JABAZ_PRICE_TOMAN, JABAZ_ROUTES, faNumber, faPrice } from '../../constants';
import { formatDate } from '../../functions/formatDateTime';
import { isSubscriptionActive, useJabazStore } from '../../store/jabazStore';
import type { JabazDoctor } from '../../types';
import * as scenes from '../scene/scenes';
import { DoctorAvatar, PrimaryButton, Scene, SceneCaption, StatusChip, releaseText } from '../shared';

interface JabazQueueSheetProps {
  isOpen: boolean;
  onClose: () => void;
  doctor: JabazDoctor;
}

/**
 * TP2 — the queue sheet (the site's Modal: bottom sheet on mobile, modal on desktop). Four states:
 * - TP2  not in the queue: «ادامه و ورود به صف» → checkout
 * - TP2b already in this queue: own place + «شما» in the picture → «نوبت‌های من»
 * - TP2c nobody waiting yet
 * - TP2d active subscription (another doctor): joins at once, nothing to pay
 */
export const JabazQueueSheet = ({ isOpen, onClose, doctor }: JabazQueueSheetProps) => {
  const router = useRouter();
  const { handleOpenLoginModal } = useLoginModalContext();
  const isLogin = useUserInfoStore(state => state.isLogin);
  const membership = useJabazStore(state => state.memberships[doctor.slug]);
  const subscription = useJabazStore(state => state.subscription);
  const queueAhead = useJabazStore(state => state.queueAhead);
  const setDraft = useJabazStore(state => state.setDraft);
  const joinWithSubscription = useJabazStore(state => state.joinWithSubscription);

  const subscribed = isSubscriptionActive(subscription);
  const mode = membership ? 'member' : subscribed ? 'subscriber' : queueAhead === 0 ? 'empty' : 'new';
  const release = releaseText(doctor.releaseAt);

  const withLogin = (action: () => void) => {
    if (isLogin) return action();
    handleOpenLoginModal({ state: true, postLogin: () => action() });
  };

  const handleAction = () => {
    sendDoctorProfileEvent('jabaz_sheet', 'continue', { slug: doctor.slug, mode });
    if (mode === 'member') {
      onClose();
      router.push(JABAZ_ROUTES.myTurns);
      return;
    }
    withLogin(() => {
      if (mode === 'subscriber') {
        joinWithSubscription(doctor);
        onClose();
        router.push(`${JABAZ_ROUTES.receipt}?slug=${encodeURIComponent(doctor.slug)}`);
        return;
      }
      setDraft(doctor);
      onClose();
      router.push(JABAZ_ROUTES.checkout);
    });
  };

  const title = {
    new: 'در صف انتظار ثبت نوبت این پزشک قرار بگیرید',
    empty: 'اولین نفر صف انتظار این پزشک باشید',
    subscriber: 'با اشتراک فعال خود در صف این پزشک قرار بگیرید',
    member: 'شما در صف انتظار این پزشک هستید',
  }[mode];

  return (
    <Modal name="jabaz-queue" title="صف انتظار دریافت نوبت" isOpen={isOpen} onClose={onClose} bodyClassName="!p-0">
      <div className="flex flex-col" data-testid="jabaz-queue-sheet" data-mode={mode}>
        <div className="flex flex-col gap-4 px-5 pt-4 pb-6">
          <div className="flex flex-col gap-1">
            <span className="text-[15px] font-bold text-[#2B2F33]">{title}</span>
            <span className="text-[13px] leading-[1.8] text-slate-500">
              دیگر لازم نیست سر ساعت بازگشایی منتظر بمانید؛ نوبت‌های این پزشک به ترتیب صف به اعضا می‌رسد و هر زمان نوبت شما شد، با
              پیامک اطلاع می‌دهیم.
            </span>
            {mode === 'subscriber' && subscription && (
              <span className="self-start inline-flex items-center gap-1.5 mt-1.5 px-3 py-1 text-xs font-semibold text-green-700 rounded-full bg-green-50">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
                اشتراک {JABAZ_NAME} شما تا {formatDate(subscription.endsAt, true)} فعال است
              </span>
            )}
          </div>

          <div className="overflow-hidden border border-solid rounded-xl border-[#DCE5FF]">
            <div className="flex items-center gap-3 px-4 py-3 border-0 border-b border-solid border-[#DCE5FF]">
              <DoctorAvatar src={doctor.avatar} name={doctor.name} size={40} />
              <div className="flex flex-col flex-grow min-w-0 gap-0.5">
                <span className="text-sm font-bold truncate">دکتر {doctor.name}</span>
                {doctor.expertise && <span className="text-xs truncate text-slate-500">{doctor.expertise}</span>}
              </div>
              <StatusChip tone="green" dot>
                صف فعال
              </StatusChip>
            </div>

            <div className="flex flex-col gap-4 p-4 bg-[#F5F8FF]">
              <div className="flex items-baseline gap-2">
                {mode === 'member' ? (
                  <>
                    <span className="text-[13px] text-slate-600">جایگاه شما در صف:</span>
                    <span className="text-lg font-extrabold leading-tight text-primary">نفر {faNumber(membership!.position)}</span>
                  </>
                ) : mode === 'empty' ? (
                  <>
                    <span className="text-[13px] text-slate-600">وضعیت صف:</span>
                    <span className="text-base font-extrabold leading-tight text-[#2B2F33]">هنوز کسی در صف نیست</span>
                  </>
                ) : (
                  <>
                    <span className="text-[13px] text-slate-600">جایگاه شما با ورود به صف:</span>
                    <span className="text-lg font-extrabold leading-tight text-primary">نفر {faNumber(queueAhead + 1)}</span>
                  </>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <Scene svg={mode === 'member' ? scenes.queueWithYou : mode === 'empty' ? scenes.queueEmpty : scenes.queue} />
                <SceneCaption />
              </div>

              {release && (
                <div className="flex items-center justify-between px-4 py-3 text-[13px] bg-white rounded-lg">
                  <span className="text-slate-500">بازگشایی بعدی نوبت‌ها</span>
                  <span className="font-bold">{release}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 px-5 pt-3 pb-4 border-0 border-t border-solid border-slate-100">
          {(mode === 'new' || mode === 'empty') && (
            <div className="flex items-center justify-between text-[13px]" data-testid="jabaz-sheet-price">
              <span className="text-slate-600">اشتراک یک‌ماهه</span>
              <TomanPrice className="font-bold text-slate-900">{faPrice(JABAZ_PRICE_TOMAN)}</TomanPrice>
            </div>
          )}
          <PrimaryButton onClick={handleAction} testId="jabaz-sheet-cta">
            {mode === 'member' ? 'مشاهده وضعیت در نوبت‌های من' : mode === 'subscriber' ? 'ورود به صف' : 'ادامه و خرید اشتراک'}
          </PrimaryButton>
        </div>
      </div>
    </Modal>
  );
};

export default JabazQueueSheet;
