import DropDown from '@/common/components/atom/dropDown';
import { TomanPrice } from '@/common/components/atom/toman/toman';
import { ReceiptIcon } from '@/common/components/icons/receipt';
import ThreeDotsIcon from '@/common/components/icons/threeDots';
import TrashIcon from '@/common/components/icons/trash';
import useModal from '@/common/hooks/useModal';
import useWebView from '@/common/hooks/useWebView';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { digitsEnToFa } from '@persian-tools/persian-tools';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { checkSubscription, isRealBilling } from '../../billing';
import { JABAZ_NAME, JABAZ_PRICE_TOMAN, JABAZ_ROUTES, faNumber, faPrice } from '../../constants';
import { bookingLink } from '../../functions/bookingLink';
import { formatClock, formatDate, formatVisit } from '../../functions/formatDateTime';
import { useMounted } from '../../prototype';
import { confirmQueueOffer, holdEnded, loadedUser, leaveQueue, passQueueOffer, useQueueSync } from '../../queue';
import { isJabazRolloutSlug } from '../../rollout';
import { isSubscriptionActive, useJabazStore } from '../../store/jabazStore';
import type { JabazMembership } from '../../types';
import JabazLeaveSheet from '../leaveSheet/leaveSheet';
import * as scenes from '../scene/scenes';
import { DoctorAvatar, InfoRows, Note, OutlineButton, PrimaryButton, Scene, StatusChip, releaseText } from '../shared';

const Code = ({ value }: { value: string }) => <span dir="ltr">{digitsEnToFa(value)}</span>;

const Dot = ({ children }: { children: string }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
    {children}
  </span>
);

/** «۱۲:۴۸» left of the 15-minute hold; at zero the hold is gone and the seat moves to the end of the line. */
const useCountdown = (until?: string, onEnd?: () => void) => {
  const [left, setLeft] = useState(() => (until ? new Date(until).getTime() - Date.now() : 0));
  useEffect(() => {
    if (!until) return;
    const tick = () => {
      const ms = new Date(until).getTime() - Date.now();
      setLeft(ms);
      if (ms <= 0) onEnd?.();
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [until]);
  const total = Math.max(0, Math.floor(left / 1000));
  return digitsEnToFa(`${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`);
};

/** The framed queue picture with its label row (TP5 family). */
const Panel = ({ label, value, extra, svg }: { label: string; value: React.ReactNode; extra?: React.ReactNode; svg: string }) => (
  <div className="flex flex-col gap-1.5 px-3 pt-3 pb-2 border border-solid rounded-xl bg-[#F5F8FF] border-[#DCE5FF]">
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-[13px] text-slate-600">{label}</span>
      {value}
    </div>
    {extra}
    <Scene svg={svg} className="w-[248px] self-center" />
  </div>
);

/** One queue seat card (exported for the Sokan preview). */
export const SeatCard = ({ seat, subscriptionKnown = true }: { seat: JabazMembership; subscriptionKnown?: boolean }) => {
  const router = useRouter();
  const subscription = useJabazStore(state => state.subscription);
  const setDraft = useJabazStore(state => state.setDraft);
  const isWebView = useWebView();
  const { handleOpenLoginModal } = useLoginModalContext();
  const [busy, setBusy] = useState<'confirm' | 'pass' | 'leave' | null>(null);
  const { handleOpen: openLeave, handleClose: closeLeave, modalProps: leaveProps } = useModal();
  const slug = seat.doctor.slug;
  // Plus is the source of truth for the subscription (this device may never have seen the purchase), so
  // «ended» is shown only once Plus has answered. A slot the service already holds for the patient is
  // theirs either way: the service checked the subscription when they joined.
  const heldForPatient = seat.status === 'offered' && !!seat.offer;
  const expired = subscriptionKnown && !heldForPatient && !isSubscriptionActive(subscription);
  const state = expired ? 'expired' : seat.status;
  const countdown = useCountdown(state === 'offered' ? seat.offer?.holdExpiresAt : undefined, () => holdEnded(seat));
  const release = releaseText(seat.doctor.releaseAt) ?? '—';
  const receipt = () => router.push(`${JABAZ_ROUTES.receipt}?slug=${encodeURIComponent(slug)}`);

  /** Books the held slot in the patient's own name; anything the clinic still asks goes to the regular form. */
  const confirm = async () => {
    if (busy) return;
    setBusy('confirm');
    try {
      const { isLogin, info } = await loadedUser();
      if (!isLogin) {
        handleOpenLoginModal({ state: true, postLogin: () => void confirm() });
        return;
      }
      const result = await confirmQueueOffer(seat, info, { formUrl: bookingLink, isWebView });
      if (result.kind === 'done') {
        if (result.external) return void window.location.replace(result.url);
        return void router.replace(result.url);
      }
      if (result.kind === 'form') {
        if (result.message) toast.error(result.message, { duration: 8000 });
        return void router.push(result.url);
      }
      toast.error(result.message, { duration: 8000 });
    } catch {
      // the held slot stays the patient's: the regular form books it the usual way
      toast.error('ثبت نوبت انجام نشد؛ لطفاً ثبت را در صفحهٔ نوبت‌دهی ادامه دهید.', { duration: 8000 });
      router.push(bookingLink(seat));
    } finally {
      setBusy(null);
    }
  };

  const pass = async () => {
    if (busy) return;
    setBusy('pass');
    try {
      await passQueueOffer(seat);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'انصراف انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(null);
    }
  };

  const chip = {
    waiting: <StatusChip tone="blue">صف انتظار</StatusChip>,
    offered: <StatusChip tone="green">نوبت آزاد شد</StatusChip>,
    missed: <StatusChip tone="gray">مهلت تأیید تمام شد</StatusChip>,
    expired: <StatusChip tone="orange">اشتراک پایان یافته</StatusChip>,
  }[state];

  const leaveButtons = (
    <div className="flex gap-3 pt-1">
      <OutlineButton danger onClick={openLeave} testId="jabaz-card-leave">
        خروج از صف
      </OutlineButton>
      <OutlineButton onClick={receipt} testId="jabaz-card-receipt">
        رسید صف انتظار
      </OutlineButton>
    </div>
  );

  return (
    <article className="flex flex-col gap-3 p-4 bg-white shadow-card md:rounded-lg" data-testid="jabaz-turn-card" data-state={state}>
      <div className="relative flex flex-col">
        <div className="flex items-center w-[70%] gap-3">
          <DoctorAvatar src={seat.doctor.avatar} name={seat.doctor.name} size={56} />
          <div className="flex flex-col min-w-0 gap-1.5">
            <span className="text-sm font-bold truncate">{seat.doctor.name}</span>
            {seat.doctor.expertise && <span className="text-xs truncate text-slate-500">{seat.doctor.expertise}</span>}
          </div>
        </div>
        <div className="absolute top-1.5 left-5">{chip}</div>
        <DropDown
          element={
            <div className="absolute flex items-center justify-center w-8 h-8 -left-3 top-0.5 cursor-pointer" data-testid="jabaz-turn-menu">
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
          <Panel
            label="جایگاه شما در صف"
            value={<span className="text-xl font-extrabold leading-tight text-primary">نفر {faNumber(seat.position)}</span>}
            svg={seat.position <= 1 ? scenes.firstCompact : scenes.compact}
          />
          <InfoRows
            rows={[
              { label: 'وضعیت:', value: <Dot>در انتظار رسیدن نوبت</Dot> },
              { label: 'بازگشایی بعدی نوبت‌ها:', value: release },
              { label: 'اعتبار اشتراک:', value: `تا ${formatDate(subscription!.endsAt, true)}` },
              { label: 'کد پیگیری:', value: <Code value={seat.trackingCode} /> },
            ]}
          />
          {leaveButtons}
        </>
      )}

      {state === 'offered' && seat.offer && (
        <>
          <Panel
            label="نوبت برای شما رزرو شده است"
            value={
              <span className="flex items-baseline gap-1.5">
                <span className="text-xs text-slate-500">زمان باقی‌مانده</span>
                <span className="text-xl font-extrabold leading-tight text-primary" data-testid="jabaz-countdown">
                  {countdown}
                </span>
              </span>
            }
            svg={scenes.front}
          />
          <InfoRows
            rows={[
              { label: 'زمان نوبت:', value: <span data-testid="jabaz-offer-visit">{formatVisit(seat.offer.visitAt)}</span> },
              { label: 'مهلت تأیید:', value: `تا ساعت ${formatClock(seat.offer.holdExpiresAt)}` },
              { label: 'کد پیگیری:', value: <Code value={seat.trackingCode} /> },
            ]}
          />
          <div className="flex flex-col gap-1 pt-1">
            <PrimaryButton testId="jabaz-confirm-offer" onClick={confirm} loading={busy === 'confirm'} disabled={!!busy}>
              تأیید و دریافت نوبت
            </PrimaryButton>
            <button
              type="button"
              onClick={pass}
              disabled={!!busy}
              data-testid="jabaz-pass-offer"
              className="h-10 text-[13px] font-bold bg-transparent border-0 text-slate-500"
            >
              انصراف از این نوبت
            </button>
          </div>
        </>
      )}

      {state === 'missed' && (
        <>
          <Panel
            label="جایگاه جدید شما در صف"
            value={<span className="text-xl font-extrabold leading-tight text-primary">نفر {faNumber(seat.position)}</span>}
            extra={
              <span className="self-start inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-semibold text-orange-700 rounded-full bg-orange-50">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                مهلت تأیید تمام شد؛ به انتهای صف منتقل شدید
              </span>
            }
            svg={seat.position <= 1 ? scenes.firstCompact : scenes.compact}
          />
          <InfoRows
            rows={[
              { label: 'بازگشایی بعدی نوبت‌ها:', value: release },
              { label: 'کد پیگیری:', value: <Code value={seat.trackingCode} /> },
            ]}
          />
          {leaveButtons}
        </>
      )}

      {state === 'expired' && (
        <>
          <Note tone="warning">اشتراک {JABAZ_NAME} شما به پایان رسیده است. برای ادامهٔ حضور در صف این پزشک، اشتراک را تمدید کنید.</Note>
          <Panel
            label="آخرین جایگاه شما در صف"
            value={<span className="text-xl font-extrabold leading-tight text-slate-400">نفر {faNumber(seat.position)}</span>}
            svg={scenes.faded}
          />
          <InfoRows
            rows={[
              { label: 'پایان اشتراک:', value: subscription ? formatDate(subscription.endsAt, true) : '—' },
              { label: 'هزینهٔ تمدید یک‌ماهه:', value: <TomanPrice>{faPrice(JABAZ_PRICE_TOMAN)}</TomanPrice> },
            ]}
          />
          <div className="pt-1">
            <PrimaryButton
              testId="jabaz-renew"
              onClick={() => {
                setDraft(seat.doctor);
                router.push(JABAZ_ROUTES.checkout);
              }}
            >
              تمدید اشتراک
            </PrimaryButton>
          </div>
        </>
      )}

      <JabazLeaveSheet
        isOpen={leaveProps.isOpen}
        onClose={closeLeave}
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
      const store = useJabazStore.getState();
      if (live) store.setSubscription(live);
      else if (isSubscriptionActive(store.subscription)) store.setSubscription({ ...store.subscription!, endsAt: new Date(Date.now() - 60_000).toISOString() });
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
export const JabazTurnCards = ({ onSeats }: { onSeats?: (count: number) => void }) => {
  const mounted = useMounted();
  useQueueSync();
  const subscriptionKnown = usePlusSubscription();
  const memberships = useJabazStore(state => state.memberships);
  const seats = Object.values(memberships).filter(seat => isJabazRolloutSlug(seat.doctor.slug));
  // tells «نوبت‌های من» whether to keep its «نوبتی وجود ندارد.» line
  const count = mounted ? seats.length : 0;
  useEffect(() => {
    onSeats?.(count);
  }, [count, onSeats]);
  if (!mounted || !seats.length) return null;
  return (
    <div className="flex flex-col gap-2" data-testid="jabaz-turn-cards">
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

export default JabazTurnCards;
