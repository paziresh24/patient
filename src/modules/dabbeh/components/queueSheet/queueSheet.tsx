import Modal from '@/common/components/atom/modal/modal';
import CloseIcon from '@/common/components/icons/close';
import { TomanPrice } from '@/common/components/atom/toman/toman';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore, type UserInfo } from '@/modules/login/store/userInfo';
import { sendDoctorProfileEvent } from '@/modules/profile/events/nightBatEvents';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { QueueApiError, isQueueApi } from '../../api';
import { checkSubscription, isRealBilling } from '../../billing';
import { DABBEH_ROUTES, faNumber, faSeat, faPrice } from '../../constants';
import { formatReleaseLine } from '../../functions/formatReleaseAt';
import { fetchQueueSummary, joinQueue } from '../../queue';
import { isSubscriptionActive, useDabbehStore } from '../../store/dabbehStore';
import type { DabbehDoctor } from '../../types';
import { personName, toPatient } from '../../functions/patient';
import { usePatients } from '../../usePatients';
import { usePlanPrice } from '../../usePlanPrice';
import DabbehPatientPicker from '../patientPicker/patientPicker';
import { DoctorAvatar, PrimaryButton } from '../shared';

interface DabbehQueueSheetProps {
  isOpen: boolean;
  onClose: () => void;
  doctor: DabbehDoctor;
}

/**
 * TP2 — the queue sheet (the site's Modal: bottom sheet on mobile, modal on desktop). The doctor and the
 * clinic up top, then what the queue does, one line on the queue right now, and the price by the button.
 * Four modes: not in the queue (→ checkout), nobody waiting yet, an active subscription (joins at once,
 * nothing to pay) and already in this queue (→ the seat).
 */
export const DabbehQueueSheet = ({ isOpen, onClose, doctor }: DabbehQueueSheetProps) => {
  const router = useRouter();
  const { handleOpenLoginModal } = useLoginModalContext();
  const isLogin = useUserInfoStore(state => state.isLogin);
  const membership = useDabbehStore(state => state.memberships[doctor.slug]);
  const subscription = useDabbehStore(state => state.subscription);
  const queueAhead = useDabbehStore(state => state.queueAhead);
  const setDraft = useDabbehStore(state => state.setDraft);
  const setSubscription = useDabbehStore(state => state.setSubscription);
  const setQueueAhead = useDabbehStore(state => state.setQueueAhead);
  const [joining, setJoining] = useState(false);
  /** «نوبت به نام»: the account owner until another of their people is picked. */
  const [patientId, setPatientId] = useState<string | null>(null);
  /** The number of people waiting is shown only once the service has said it (never the placeholder). */
  const [countKnown, setCountKnown] = useState(!isQueueApi());
  /**
   * With real billing, «no payment needed» only once Plus has said so during this opening: a subscription
   * left on this device (an earlier test, another account, a refund) never skips the payment by itself.
   */
  const [plusConfirmed, setPlusConfirmed] = useState(false);
  /** The price checkout will charge (Plus's plan), asked while the sheet is open. */
  const price = usePlanPrice(isOpen);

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

  // with real billing, Plus decides: its subscription replaces this device's, and «none» clears it
  useEffect(() => {
    setPlusConfirmed(false);
    if (!isOpen || !isLogin || !isRealBilling()) return;
    let cancelled = false;
    checkSubscription().then(result => {
      if (cancelled || result === undefined) return;
      if (result) setSubscription(result);
      else useDabbehStore.getState().endSubscription();
      setPlusConfirmed(!!result && isSubscriptionActive(result));
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, isLogin, setSubscription]);

  const subscribed = isLogin && isSubscriptionActive(subscription) && (!isRealBilling() || plusConfirmed);
  const mode = membership ? 'member' : subscribed ? 'subscriber' : queueAhead === 0 ? 'empty' : 'new';
  // the account's people, for «نوبت به نام» (asked only once signed in and not already in this queue)
  const patients = usePatients(isOpen && isLogin && !membership);
  // the person tapped (or just added) is kept here too: the list is read again on every open and after an
  // add, and while it reloads it would otherwise fall back to the owner — and lock the owner on the seat
  const [picked, setPicked] = useState<UserInfo | null>(null);
  // another account signed in on this page: its people, never the previous account's choice
  const ownerId = patients.owner.id ? String(patients.owner.id) : null;
  useEffect(() => {
    setPatientId(null);
    setPicked(null);
  }, [ownerId]);
  const chosen = patients.find(patientId) ?? (picked && String(picked.id) === patientId ? picked : null) ?? (patients.owner.id ? patients.owner : null);
  /** Nobody waiting yet (also for a subscriber, whose mode is `subscriber`): no people in the picture, no «۰ نفر». */
  const emptyQueue = !membership && queueAhead === 0;

  const handleAction = () => {
    // no slug in events (no slug/path/query in metrics)
    sendDoctorProfileEvent('dabbeh_sheet', 'continue', { mode });
    if (mode === 'member') {
      onClose();
      router.push(`${DABBEH_ROUTES.receipt}?slug=${encodeURIComponent(doctor.slug)}`);
      return;
    }
    // signed in first; the sheet then stays open with «نوبت به نام», picked before going on
    if (!isLogin) return void handleOpenLoginModal({ state: true });
    void (async () => {
      setDraft(doctor, chosen ? toPatient(chosen) : null, patients.owner.id ? String(patients.owner.id) : null);
      if (mode === 'subscriber') {
        if (joining) return;
        setJoining(true);
        try {
          await joinQueue({ viaSubscription: true });
          onClose();
          router.push(`${DABBEH_ROUTES.receipt}?slug=${encodeURIComponent(doctor.slug)}&joined=1`);
        } catch (error) {
          // the service sees no active subscription (ended, or refunded): buy one
          if (error instanceof QueueApiError && error.status === 402) {
            onClose();
            router.push(DABBEH_ROUTES.checkout);
            return;
          }
          toast.error(error instanceof Error ? error.message : 'ورود به صف انجام نشد؛ دوباره تلاش کنید.');
        } finally {
          setJoining(false);
        }
        return;
      }
      onClose();
      router.push(DABBEH_ROUTES.checkout);
    })();
  };

  // one title for everyone not in this queue yet; only someone already in it reads where they stand
  const title = mode === 'member' ? 'شما در صف انتظار دریافت نوبت این پزشک هستید' : 'در صف انتظار دریافت نوبت این پزشک قرار بگیرید';
  // the team's approved wording (canvas TP2), as asked by the owner
  const reach = 'رزرو و پیامک می‌شود';
  const join = `با رصد ۲۴ ساعته کنسلی‌ها و سهمیهٔ آیندهٔ پزشکان پرنوبت، اولین نوبت خالی به‌طور خودکار به ترتیب صف برای شما ${reach}.`;
  const howItWorks = {
    new: join,
    empty: join,
    subscriber: join,
    member: `اولین نوبت خالی به‌طور خودکار به ترتیب صف برای شما ${reach}.`,
  }[mode];
  const clinic = doctor.centerName || doctor.expertise;
  // the same line as the profile's full-capacity card
  const releaseLine = formatReleaseLine(doctor.releaseAt);

  return (
    // the title names the dialog for screen readers; the sheet draws its own header
    <Modal name="dabbeh-queue" noHeader title="صف انتظار دریافت نوبت" isOpen={isOpen} onClose={onClose} bodyClassName="!p-0">
      <div className="flex flex-col" data-testid="dabbeh-queue-sheet" data-mode={mode}>
        <div className="flex items-center gap-3 py-3 pl-3 pr-5 border-0 border-b border-solid border-slate-100">
          <DoctorAvatar src={doctor.avatar} name={doctor.name} size={40} />
          <div className="flex flex-col flex-1 min-w-0">
            <span className="text-sm font-bold truncate text-slate-800">دکتر {doctor.name}</span>
            {clinic && (
              <span className="text-xs truncate text-slate-500" data-testid="dabbeh-sheet-clinic">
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
          {/* always one line: the size follows the phone's width (the line is ~20 em; 15px from ~350px up) */}
          <span
            className="text-[length:min(15px,calc((100vw-40px)/21))] font-bold leading-[1.7] whitespace-nowrap text-slate-800"
            data-testid="dabbeh-sheet-title"
          >
            {title}
          </span>
          <p className="m-0 text-[13.5px] leading-[1.95] text-slate-600">{howItWorks}</p>
          {/* figures only once the service has said them — never a placeholder number, never an empty row */}
          {(mode === 'member' || countKnown || releaseLine) && (
            <div
              className="flex flex-wrap items-center gap-x-[18px] gap-y-1.5 mt-3 text-[12.5px] text-slate-500"
              data-testid="dabbeh-sheet-count"
            >
              {!(mode === 'member' || countKnown) ? null : mode === 'member' ? (
                <span>
                  جایگاه شما: <b className="text-[15px] font-extrabold text-primary">{faSeat(membership!.position)}</b>
                </span>
              ) : emptyQueue ? (
                <span>هنوز کسی در صف نیست</span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <ListIcon />
                  <b className="text-[15px] font-extrabold text-primary">{faNumber(queueAhead)} نفر</b> در صف
                </span>
              )}
              {releaseLine && (
                <span className="inline-flex items-center gap-1.5" data-testid="dabbeh-sheet-release">
                  <CalendarIcon />
                  زمان اعلام نوبت های جدید: <b className="font-bold text-slate-700">{releaseLine}</b>
                </span>
              )}
            </div>
          )}
          {/* «نوبت به نام»: chosen here, once — the confirm step later only shows it */}
          {mode !== 'member' && isLogin && (
            <DabbehPatientPicker
              people={picked && !patients.find(String(picked.id)) ? [...patients.people, picked] : patients.people}
              ownerId={patients.owner.id ? String(patients.owner.id) : undefined}
              selectedId={chosen?.id ? String(chosen.id) : null}
              onSelect={person => {
                setPatientId(String(person.id));
                setPicked(person);
              }}
              loading={patients.loading}
              refresh={patients.refresh}
            />
          )}
          {mode === 'member' && (
            <div className="flex flex-col px-3.5 py-2.5 mt-3.5 border border-solid rounded-xl border-slate-200" data-testid="dabbeh-sheet-patient">
              <small className="text-xs text-slate-500">جایگاه صف به نام</small>
              <b className="text-sm font-bold text-slate-800">
                {membership?.patient ? membership.patient.name || 'بیمار انتخاب‌شده' : personName(patients.owner) || 'خودم'}
              </b>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5 px-5 pt-3 pb-5 border-0 border-t border-solid border-slate-100">
          {(mode === 'new' || mode === 'empty') && (
            <div className="flex items-center justify-between px-0.5 text-xs" data-testid="dabbeh-sheet-price">
              <span className="text-slate-600">اشتراک یک‌ماهه</span>
              <TomanPrice className="text-[13px] font-bold text-slate-900">{faPrice(price)}</TomanPrice>
            </div>
          )}
          <PrimaryButton onClick={handleAction} testId="dabbeh-sheet-cta" loading={joining}>
            {mode === 'member' ? 'مشاهده وضعیت' : mode === 'subscriber' ? 'ورود به صف' : 'ادامه و خرید اشتراک'}
          </PrimaryButton>
        </div>
      </div>
    </Modal>
  );
};

const ListIcon = () => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    aria-hidden
    className="shrink-0 text-slate-400"
  >
    <path d="M9 6h11M9 12h11M9 18h11" />
    <path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeWidth="2.6" />
  </svg>
);

const CalendarIcon = () => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
    className="shrink-0 text-slate-400"
  >
    <rect x="4" y="5" width="16" height="15" rx="2.5" />
    <path d="M4 10h16M9 3v4M15 3v4" />
  </svg>
);

export default DabbehQueueSheet;
