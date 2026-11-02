import Alert from '@/common/components/atom/alert/alert';
import Chips from '@/common/components/atom/chips/chips';
import DropDown from '@/common/components/atom/dropDown';
import Modal from '@/common/components/atom/modal/modal';
import { TomanPrice } from '@/common/components/atom/toman/toman';
import { ReceiptIcon } from '@/common/components/icons/receipt';
import ThreeDotsIcon from '@/common/components/icons/threeDots';
import TrashIcon from '@/common/components/icons/trash';
import useApplication from '@/common/hooks/useApplication';
import useModal from '@/common/hooks/useModal';
import useWebView from '@/common/hooks/useWebView';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import type { UserInfo } from '@/modules/login/store/userInfo';
import { digitsEnToFa } from '@persian-tools/persian-tools';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { checkSubscription, isRealBilling } from '../../billing';
import { DABBEH_ROUTES, faNumber, faSeat, faPrice } from '../../constants';
import { bookingLink } from '../../functions/bookingLink';
import { formatClock, formatDate, formatOfferVisit } from '../../functions/formatDateTime';
import { formatHoldLeft } from '../../functions/formatHoldLeft';
import { formatReleaseLine } from '../../functions/formatReleaseAt';
import { serverNow } from '../../functions/serverClock';
import type { BookedAppointment } from '../../pendingBooking';
import { useMounted } from '../../prototype';
import {
  confirmQueueOffer,
  holdEnded,
  loadedUser,
  leaveQueue,
  passQueueOffer,
  reconcileBookings,
  rememberFormBooking,
  useQueueSync,
} from '../../queue';
import { isDabbehRolloutSlug } from '../../rollout';
import { isSubscriptionActive, useDabbehStore } from '../../store/dabbehStore';
import type { DabbehMembership } from '../../types';
import { usePlanPrice } from '../../usePlanPrice';
import DabbehConfirmSheet from '../confirmSheet/confirmSheet';
import DabbehLeaveSheet from '../leaveSheet/leaveSheet';
import { DoctorAvatar, InfoRows, OutlineButton, PrimaryButton } from '../shared';

const InfoIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden className="shrink-0 text-blue-600">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </svg>
);

/** The site's warning Alert (amber, with its icon), as the appointment card uses it. */
const WarningAlert = ({ children, testId }: { children: React.ReactNode; testId?: string }) => (
  <Alert severity="warning" className="flex items-center gap-3 p-3 text-[13px] leading-[1.85]">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-amber-600">
      <path d="M12 3.5l9 16H3z" />
      <path d="M12 10v4M12 17h.01" />
    </svg>
    <span data-testid={testId}>{children}</span>
  </Alert>
);

/**
 * «۱۲:۴۸» left of the hold, by the queue service's clock (not the device's); at zero the hold is gone and
 * the seat moves to the end of the line — `onEnd` runs once per deadline.
 */
const useCountdown = (until?: string, onEnd?: () => void) => {
  const [left, setLeft] = useState(() => (until ? new Date(until).getTime() - serverNow() : 0));
  useEffect(() => {
    if (!until) return;
    let ended = false;
    const tick = () => {
      const ms = new Date(until).getTime() - serverNow();
      setLeft(ms);
      if (ms <= 0 && !ended) {
        ended = true;
        onEnd?.();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [until]);
  const total = Math.max(0, Math.floor(left / 1000));
  return {
    text: digitsEnToFa(`${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`),
    /** «۱۷ دقیقه و ۵۲ ثانیه» for the confirm sheet; null at zero */
    words: formatHoldLeft(total),
    /** the last two minutes: the number turns orange, nothing else changes */
    urgent: total > 0 && total < 120,
  };
};

/** One queue seat card (exported for the Sokan preview). */
export const SeatCard = ({ seat, subscriptionKnown = true }: { seat: DabbehMembership; subscriptionKnown?: boolean }) => {
  const router = useRouter();
  const subscription = useDabbehStore(state => state.subscription);
  const setDraft = useDabbehStore(state => state.setDraft);
  const isWebView = useWebView();
  // the app shell opens the payment gateway the way the regular booking flow does
  const isApplication = useApplication();
  const { handleOpenLoginModal } = useLoginModalContext();
  const [busy, setBusy] = useState<'confirm' | 'pass' | 'leave' | null>(null);
  // read by the countdown's end (set once per deadline): a booking on its way is not ended under it
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const { handleOpen: openLeave, handleClose: closeLeave, modalProps: leaveProps } = useModal();
  const { handleOpen: openPass, handleClose: closePass, modalProps: passProps } = useModal();
  const slug = seat.doctor.slug;
  // Plus is the source of truth for the subscription (this device may never have seen the purchase), so
  // «ended» is shown only once Plus has answered. A slot the service already holds for the patient is
  // theirs either way: the service checked the subscription when they joined.
  const heldForPatient = seat.status === 'offered' && !!seat.offer;
  const expired = subscriptionKnown && !heldForPatient && !isSubscriptionActive(subscription);
  const state = expired ? 'expired' : seat.status;
  // a booking still on its way at zero: the service decides (it accepts a booking right after the deadline)
  const countdown = useCountdown(state === 'offered' ? seat.offer?.holdExpiresAt : undefined, () => busyRef.current !== 'confirm' && holdEnded(seat));
  // the renewal price: what checkout charges (Plus's plan), asked only when the button shows
  const price = usePlanPrice(state === 'expired');
  /** The regular booking form for the held slot; remembered so the service still hears `booked`. */
  const toForm = () => {
    rememberFormBooking(seat);
    router.push(bookingLink(seat));
  };
  // the profile card's «زمان اعلام نوبت های جدید», kept from the visit the patient joined on
  const releaseLine = formatReleaseLine(seat.doctor.releaseAt, new Date(), { daily: true });
  const receipt = () => router.push(`${DABBEH_ROUTES.receipt}?slug=${encodeURIComponent(slug)}`);

  /** «زمان این نوبت تغییر کرده است…», for the offer it was said about only (a later offer starts clean). */
  const [changed, setChanged] = useState<{ offerId?: number; message: string } | null>(null);
  const changedNotice = changed && seat.offer && changed.offerId === seat.offer.id ? changed.message : null;
  const { handleOpen: openConfirmSheet, handleClose: closeConfirm, modalProps: confirmProps } = useModal();
  /** The held slot the sheet was opened for: it stays on screen (with «مهلت … تمام شد») if the hold runs out. */
  const [confirmSeat, setConfirmSeat] = useState<DabbehMembership | null>(null);
  const sheetSeat = state === 'offered' && seat.offer ? seat : confirmSeat;

  /** «تأیید و ثبت نوبت»: signed in first, then the sheet with the slot and its locked «نوبت به نام» (TP5). */
  const openConfirm = async () => {
    setConfirmSeat(seat);
    const { isLogin } = await loadedUser();
    if (!isLogin) {
      handleOpenLoginModal({ state: true, postLogin: () => openConfirmSheet() });
      return;
    }
    openConfirmSheet();
  };

  /** Books the held slot for the locked person; anything the clinic still asks goes to the regular form. */
  const confirm = async (person: UserInfo) => {
    // the hold ran out while the sheet was open: nothing to book any more (the sheet says so)
    if (busy || state !== 'offered' || !seat.offer) return;
    setBusy('confirm');
    let booked = false;
    try {
      const result = await confirmQueueOffer(seat, person, { formUrl: bookingLink, isWebView, isApplication });
      if (result.kind === 'done') {
        booked = true;
        if (result.external) {
          if (isApplication) return void window.open(result.url);
          return void window.location.replace(result.url);
        }
        return void router.replace(result.url);
      }
      if (result.kind === 'form') {
        if (result.message) toast.error(result.message, { duration: 8000 });
        return void router.push(result.url);
      }
      closeConfirm();
      // a different time was held instead: say it on the card, above the new time (TP4d)
      if (result.kind === 'changed') {
        const now = useDabbehStore.getState().memberships[slug]?.offer?.id ?? seat.offer?.id;
        return void setChanged({ offerId: now, message: result.message });
      }
      toast.error(result.message, { duration: 8000 });
    } catch {
      // the held slot stays the patient's: the regular form books it the usual way
      toast.error('ثبت نوبت انجام نشد؛ لطفاً ثبت را در صفحهٔ نوبت‌دهی ادامه دهید.', { duration: 8000 });
      toForm();
    } finally {
      setBusy(null);
      // the countdown reached zero while this was on its way (and skipped its end): end it now, unless booked
      const expiresAt = seat.offer?.holdExpiresAt ? Date.parse(seat.offer.holdExpiresAt) : NaN;
      if (!booked && Number.isFinite(expiresAt) && serverNow() >= expiresAt) holdEnded(seat);
    }
  };

  const pass = async () => {
    if (busy) return;
    setBusy('pass');
    try {
      await passQueueOffer(seat);
      closePass();
      // the card then says «مهلت تأیید تمام شد» (the service reports both the same way): say what happened
      toast.success('از این نوبت انصراف دادید و به انتهای صف منتقل شدید.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'انصراف انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(null);
    }
  };

  // the site's own status chip (grey, as on every appointment card)
  const chip = {
    waiting: 'صف انتظار',
    offered: 'نوبت آزاد شد',
    missed: 'مهلت تأیید تمام شد',
    expired: 'اشتراک پایان یافته',
  }[state];

  const waitingRows = (label: string) => (
    <InfoRows
      rows={[
        {
          label,
          // right after a hold ran out on this page the new place comes from the service — never the old one
          value: seat.positionPending ? <span className="text-slate-400">در حال به‌روزرسانی…</span> : <span className="text-primary">{faSeat(seat.position)}</span>,
        },
        { label: 'وضعیت:', value: 'در انتظار رسیدن نوبت' },
        ...(releaseLine ? [{ label: 'زمان اعلام نوبت های جدید:', value: releaseLine }] : []),
        ...(seat.trackingCode
          ? [{ label: 'کد پیگیری:', value: <span data-testid="dabbeh-tracking-code">{digitsEnToFa(seat.trackingCode)}</span> }]
          : []),
      ]}
    />
  );

  const leaveButtons = (
    <div className="flex gap-3 pt-1">
      <OutlineButton danger onClick={openLeave} testId="dabbeh-card-leave">
        خروج از صف
      </OutlineButton>
      <OutlineButton onClick={receipt} testId="dabbeh-card-receipt">
        رسید صف انتظار
      </OutlineButton>
    </div>
  );

  return (
    <article className="relative flex flex-col gap-2 p-4 bg-white shadow-card md:rounded-lg" data-testid="dabbeh-turn-card" data-state={state}>
      <div className="relative flex flex-col items-end">
        <div className="flex items-center self-start w-9/12 gap-3">
          <DoctorAvatar src={seat.doctor.avatar} name={seat.doctor.name} size={64} />
          <div className="flex flex-col min-w-0">
            <span className="text-sm font-bold truncate">{seat.doctor.name}</span>
            {seat.doctor.expertise && <span className="mt-2 text-xs truncate">{seat.doctor.expertise}</span>}
          </div>
        </div>
        <Chips className="absolute mx-5 top-2" data-testid="dabbeh-card-status">
          {chip}
        </Chips>
        <DropDown
          element={
            <div className="absolute flex items-center justify-center w-8 h-8 -mx-3 cursor-pointer top-1" data-testid="dabbeh-turn-menu">
              <ThreeDotsIcon color="#000" />
            </div>
          }
          items={[
            { id: 0, name: 'رسید صف انتظار', icon: <ReceiptIcon />, action: receipt },
            { id: 1, name: 'خروج از صف', icon: <TrashIcon />, action: openLeave },
          ]}
        />
      </div>

      {state === 'waiting' && (
        <>
          {waitingRows('جایگاه شما در صف:')}
          {leaveButtons}
        </>
      )}

      {state === 'missed' && (
        <>
          {waitingRows('جایگاه جدید شما در صف:')}
          <WarningAlert testId="dabbeh-missed-note">مهلت تأیید تمام شد و به انتهای صف منتقل شدید.</WarningAlert>
          {leaveButtons}
        </>
      )}

      {state === 'offered' && seat.offer && (
        <>
          {changedNotice && (
            <Alert severity="info" className="flex items-center gap-3 p-3 text-[13px] leading-[1.85]">
              <InfoIcon />
              <span data-testid="dabbeh-offer-changed">{changedNotice}</span>
            </Alert>
          )}
          <InfoRows
            rows={[
              { label: 'زمان نوبت پیشنهادی:', value: <span data-testid="dabbeh-offer-visit">{formatOfferVisit(seat.offer)}</span> },
              {
                label: 'زمان باقی‌مانده برای تأیید:',
                value: (
                  <span className={countdown.urgent ? 'text-orange-700' : 'text-primary'} data-testid="dabbeh-countdown">
                    {countdown.text}
                  </span>
                ),
              },
            ]}
          />
          <WarningAlert testId="dabbeh-offer-consequence">
            این نوبت تا ساعت {formatClock(seat.offer.holdExpiresAt)} برای شما رزرو است و پس از آن به نفر بعدی صف می‌رسد.
          </WarningAlert>
          <PrimaryButton chevron={false} testId="dabbeh-confirm-offer" onClick={openConfirm} disabled={!!busy}>
            تأیید و ثبت نوبت
          </PrimaryButton>
          <OutlineButton danger onClick={openPass} testId="dabbeh-pass-offer">
            انصراف از این نوبت
          </OutlineButton>
          <Modal name="dabbeh-pass" title="انصراف از این نوبت" isOpen={passProps.isOpen} onClose={closePass} bodyClassName="!p-0">
            <div className="flex flex-col" data-testid="dabbeh-pass-sheet">
              <div className="flex flex-col gap-1.5 px-5 pt-4 pb-5">
                <span className="text-[15px] font-bold">از این نوبت انصراف می‌دهید؟</span>
                <span className="text-[13px] leading-[1.9] text-slate-500">
                  نوبت {formatOfferVisit(seat.offer)} به نفر بعدی می‌رسد و شما به انتهای صف منتقل می‌شوید.
                </span>
              </div>
              <div className="flex gap-3 px-5 pt-3 pb-4 border-0 border-t border-solid border-slate-100">
                <button
                  type="button"
                  onClick={closePass}
                  className="flex-1 h-12 text-sm font-bold text-white border border-solid rounded-lg bg-primary border-primary"
                >
                  ماندن روی این نوبت
                </button>
                <button
                  type="button"
                  onClick={pass}
                  disabled={busy === 'pass'}
                  data-testid="dabbeh-pass-confirm"
                  className="flex-1 h-12 text-sm font-bold text-red-500 bg-white border border-red-500 border-solid rounded-lg disabled:opacity-70"
                >
                  انصراف
                </button>
              </div>
            </div>
          </Modal>
        </>
      )}

      {state === 'expired' && (
        <>
          <InfoRows
            rows={[
              { label: 'جایگاه شما در صف:', value: <span className="text-slate-400">{faSeat(seat.position)}</span> },
              ...(subscription?.endsAt ? [{ label: 'پایان اشتراک:', value: formatDate(subscription.endsAt, true) }] : []),
            ]}
          />
          <WarningAlert testId="dabbeh-expired-note">
            اشتراک شما تمام شده است؛ تا تمدید آن، نوبتی برایتان رزرو نمی‌شود.
          </WarningAlert>
          <PrimaryButton
            chevron={false}
            testId="dabbeh-renew"
            onClick={() => {
              setDraft(seat.doctor);
              router.push(DABBEH_ROUTES.checkout);
            }}
          >
            تمدید اشتراک · <TomanPrice>{faPrice(price)}</TomanPrice>
          </PrimaryButton>
        </>
      )}

      {/* outside the states: when the hold runs out while it is open, it says so instead of vanishing */}
      {sheetSeat?.offer && (
        <DabbehConfirmSheet
          isOpen={confirmProps.isOpen}
          onClose={closeConfirm}
          seat={sheetSeat}
          countdown={state === 'offered' ? countdown.words : null}
          urgent={countdown.urgent}
          busy={busy === 'confirm'}
          onConfirm={confirm}
          onOtherPerson={toForm}
        />
      )}

      <DabbehLeaveSheet
        isOpen={leaveProps.isOpen}
        onClose={closeLeave}
        busy={busy === 'leave'}
        membership={seat}
        onConfirm={async () => {
          if (busy) return;
          setBusy('leave');
          try {
            await leaveQueue(slug);
            closeLeave();
            toast.success(`از صف دکتر ${seat.doctor.name} خارج شدید.`);
          } catch (error) {
            toast.error(error instanceof Error ? error.message : 'خروج از صف انجام نشد؛ دوباره تلاش کنید.');
          } finally {
            setBusy(null);
          }
        }}
      />
    </article>
  );
};

/**
 * The subscription from Plus once per page, into the store (the same on every device). True once the
 * subscription is known: Plus answered, or there is no Plus (prototype).
 */
const usePlusSubscription = () => {
  const [known, setKnown] = useState(!isRealBilling());
  useEffect(() => {
    if (!isRealBilling()) return;
    let cancelled = false;
    checkSubscription().then(live => {
      if (cancelled || live === undefined) return;
      const store = useDabbehStore.getState();
      if (live) store.setSubscription(live);
      else store.endSubscription();
      setKnown(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return known;
};

/**
 * TP5 — «صف‌های انتظار شما» at the top of «نوبت‌های من»: one card per queue seat, in the regular
 * appointment card's layout. Only seats of the rollout doctor exist (see ../../rollout.ts).
 */
export const DabbehTurnCards = ({
  onSeats,
  books,
}: {
  onSeats?: (count: number) => void;
  /** «نوبت‌های من»'s own list: a held slot booked through the regular form is told to the service from it. */
  books?: readonly BookedAppointment[];
}) => {
  const mounted = useMounted();
  useQueueSync();
  const subscriptionKnown = usePlusSubscription();
  const memberships = useDabbehStore(state => state.memberships);
  const seats = Object.values(memberships).filter(seat => isDabbehRolloutSlug(seat.doctor.slug));
  // the held slots on screen: a new one (after a sync) is looked up in the list again
  const offeredKey = seats
    .map(seat => (seat.status === 'offered' ? seat.offer?.id : undefined))
    .filter(Boolean)
    .join(',');
  useEffect(() => {
    if (!mounted || !books?.length) return;
    void reconcileBookings(books).catch(() => undefined);
  }, [mounted, books, offeredKey]);
  // tells «نوبت‌های من» whether to keep its «نوبتی وجود ندارد.» line
  const count = mounted ? seats.length : 0;
  useEffect(() => {
    onSeats?.(count);
  }, [count, onSeats]);
  if (!mounted || !seats.length) return null;
  return (
    <div className="flex flex-col gap-2" data-testid="dabbeh-turn-cards">
      <div className="flex items-center justify-between px-4 pt-1">
        <h2 className="m-0 text-sm font-bold text-slate-700">صف‌های انتظار شما</h2>
        <span className="text-xs text-slate-500">{faNumber(seats.length)} صف فعال</span>
      </div>
      {seats.map(seat => (
        <SeatCard key={seat.doctor.slug} seat={seat} subscriptionKnown={subscriptionKnown} />
      ))}
    </div>
  );
};

export default DabbehTurnCards;
