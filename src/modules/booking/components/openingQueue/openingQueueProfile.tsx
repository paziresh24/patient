import { useDoctorCenterServices } from '@/common/apis/services/doctor/getDoctorCenterServices';
import Button from '@/common/components/atom/button';
import Card from '@/common/components/atom/card';
import Loading from '@/common/components/atom/loading';
import Modal from '@/common/components/atom/modal';
import Skeleton from '@/common/components/atom/skeleton';
import Text from '@/common/components/atom/text';
import useApplication from '@/common/hooks/useApplication';
import useModal from '@/common/hooks/useModal';
import useWebView from '@/common/hooks/useWebView';
import classNames from '@/common/utils/classNames';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore, type UserInfo } from '@/modules/login/store/userInfo';
import { digitsEnToFa } from '@persian-tools/persian-tools';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { mapDoctorCenterServices } from '../../functions/mapDoctorCenterServices';
import {
  formatEntryLength,
  formatLeft,
  formatUntil,
  openingProgress,
  queueNeedsNationalCode,
  tehranClock,
  tehranClockShort,
  tehranDayAndClockShort,
  tehranDaysAway,
} from '../../functions/openingQueue';
import useOpeningQueue, { QUEUE_ANY_SERVICE } from '../../hooks/useOpeningQueue';
import SelectUser from '../../views/selectUser/selectUser';
import CountdownDigits from './countdownDigits';
import QueueMarch from './queueMarch';
import QueueTimeline, { type QueueTimelineMark } from './queueTimeline';
import ResultMark from './resultMark';

/** an in-person center of the doctor, as the profile holds it */
export interface OpeningQueueCenter {
  id: string | number;
  user_center_id?: string;
  server_id?: string | number;
  name?: string;
  services?: Array<{ id?: string | number; alias_title?: string; can_booking?: number | boolean | null }>;
}

export interface OpeningQueueProfileProps {
  slug: string;
  /** the doctor's in-person centers; each one whose queue is on gets its box */
  centers: OpeningQueueCenter[];
  /**
   * The last box has let go of the card (the opening is over): the profile asks Saman again. While that answer is on
   * its way the card's place stays a skeleton: what Saman said before the opening («نوبت‌دهی به پایان رسیده») is stale.
   */
  onRelease?: () => unknown;
  /**
   * The usual in-person card. It is given the centers whose queue holds now and draws the others: none held is the
   * card as always, and a doctor with a second center keeps that one's booking while the first is in its queue.
   */
  children: (held: string[]) => React.ReactNode;
}

type CenterState = { holds: boolean; live: boolean };

const enterClass = 'animate-opening-queue-in motion-reduce:animate-none';
/** the last seconds before the button lights: the countdown takes the primary colour */
const LAST_SECONDS_MS = 10_000;

/**
 * Tickets this page has seen waiting: their turn, when it comes, opens its receipt. Kept outside the component, so a
 * box that is mounted again (the profile's card changes place when Saman is read again) still knows.
 */
const watchedTickets = new Set<string>();

const receiptPath = (book: { requires_payment?: boolean; center_id: string; book_id: string }) =>
  `/${book.requires_payment ? 'factor' : 'receipt'}/${book.center_id}/${book.book_id}`;

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-center justify-between gap-4 py-3 border-b border-slate-100 last:border-none">
    <Text fontSize="sm" className="text-slate-500 shrink-0">
      {label}
    </Text>
    <Text fontSize="sm" fontWeight="semiBold" align="end">
      {value}
    </Text>
  </div>
);

/**
 * /dr, queue flag on (`booking-opening-queue`): the whole opening queue of an in-person center, on the profile itself.
 * There is no page of its own any more (owner 2026-11-21: «صفحات اضافه دیزاین رو میخوایم حذف کنیم»):
 *
 *   before   the countdown and the three times, the button grey (a visitor who is not signed in is asked to sign in now)
 *   open     «دریافت نوبت» lights up; it asks who the turn is for (signing in first when needed) and that one
 *            press enters the queue
 *   waiting  in the queue, no turn yet: the row of people, the time left to the result
 *   closed   everyone who is not in: the row of people, and that entry is over
 *   booked   straight to the turn's receipt (the factor when the center takes a payment first)
 *   not_booked  said plainly, with the next opening
 *
 * Client-only (the caller loads it with ssr:false): the /dr HTML is cached at the CDN for hours, so no time of an
 * opening is ever rendered by the server. The usual in-person card is its `children`: drawn for the centers no queue holds.
 * The page is never told a place, a count of turns or of people, nor how the turns are shared out.
 */
export const OpeningQueueProfile = ({ slug, centers, onRelease, children }: OpeningQueueProfileProps) => {
  // until a center has answered it holds the card's place (a skeleton): the usual button must not flash before the box
  const [states, setStates] = useState<Record<string, CenterState>>({});
  const held = centers.map(center => String(center.id)).filter(id => states[id]?.holds ?? true);
  const anyHolds = held.length > 0;
  const anyLive = centers.some(center => states[String(center.id)]?.live);

  const wasLive = useRef(false);
  const onReleaseRef = useRef(onRelease);
  onReleaseRef.current = onRelease;
  const [settling, setSettling] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (anyLive) wasLive.current = true;
    if (!anyHolds && wasLive.current) {
      wasLive.current = false;
      const asked = onReleaseRef.current?.();
      if (asked instanceof Promise) {
        setSettling(true);
        // never longer than a few seconds: a Saman that does not answer must not hide the card
        const timer = setTimeout(() => mounted.current && setSettling(false), 4000);
        asked
          .catch(() => undefined)
          .then(() => {
            clearTimeout(timer);
            if (mounted.current) setSettling(false);
          });
      }
    }
  }, [anyLive, anyHolds]);

  return (
    <>
      {centers.map(center => (
        <CenterQueue
          key={String(center.id)}
          slug={slug}
          center={center}
          named={centers.length > 1}
          onState={next =>
            setStates(prev => {
              const old = prev[String(center.id)];
              return old && old.holds === next.holds && old.live === next.live ? prev : { ...prev, [String(center.id)]: next };
            })
          }
        />
      ))}
      {!anyHolds && settling ? (
        <Card className="!rounded-none md:!rounded-lg" data-testid="opening-queue-profile" data-phase="settling">
          <Skeleton w="100%" h="120px" rounded="lg" />
        </Card>
      ) : (
        children(held)
      )}
    </>
  );
};

interface CenterQueueProps {
  slug: string;
  center: OpeningQueueCenter;
  /** several in-person centers: the box says whose queue it is */
  named: boolean;
  onState: (state: CenterState) => void;
}

const CenterQueue = ({ slug, center, named, onState }: CenterQueueProps) => {
  const router = useRouter();
  const isWebView = useWebView();
  const isApplication = useApplication();
  const isLogin = useUserInfoStore(state => state.isLogin);
  const userPending = useUserInfoStore(state => state.pending);
  const { handleOpenLoginModal } = useLoginModalContext();
  const centerId = String(center.id);

  const queue = useOpeningQueue({
    enabled: true,
    centerId,
    serviceId: QUEUE_ANY_SERVICE,
    userCenterId: center.user_center_id,
    serverId: center.server_id != null ? String(center.server_id) : undefined,
  });
  const { phase, window, ticket, now } = queue;
  const holds = queue.holdsTimeStep;
  const live = holds && phase !== 'loading';

  const onStateRef = useRef(onState);
  onStateRef.current = onState;
  useEffect(() => {
    onStateRef.current({ holds, live });
  }, [holds, live]);

  // the center's services (drprofile, as the booking page reads them), only while its queue is on
  const servicesQuery = useDoctorCenterServices(slug, centerId, { enabled: queue.active });
  const services = useMemo(() => {
    const fromProfile = () =>
      (center.services ?? []).filter(service => service.id != null && String(service.id) !== '-1' && service.can_booking != 0);
    if (servicesQuery.isSuccess && Array.isArray(servicesQuery.data)) {
      const bookable = mapDoctorCenterServices(servicesQuery.data, center.user_center_id).filter(service => service.can_booking === 1);
      return bookable.length ? bookable : fromProfile();
    }
    return servicesQuery.isError ? fromProfile() : [];
  }, [servicesQuery.isSuccess, servicesQuery.isError, servicesQuery.data, center.services, center.user_center_id]);
  const [pickedService, setPickedService] = useState<string>();
  const serviceId = pickedService ?? (services.length === 1 ? String(services[0].id) : undefined);

  const { handleOpen: openSheet, handleClose: closeSheet, modalProps: sheetProps } = useModal();
  const [selected, setSelected] = useState<UserInfo>({});
  const selectedName = [selected?.name, selected?.family].filter(Boolean).join(' ');

  // the sheet belongs to the open minute: once entry is over (or this account is in) it goes
  useEffect(() => {
    if (sheetProps.isOpen && phase !== 'open' && phase !== 'loading') closeSheet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, sheetProps.isOpen]);

  // A turn that comes while the patient is watching goes straight to its receipt. Someone who opens the profile
  // later, with the result already there, is not carried away from the page: the box shows it with a button.
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!ticket) return;
    if (ticket.state === 'waiting') watchedTickets.add(ticket.ticket_id);
    if (ticket.state === 'booked' && ticket.book && watchedTickets.delete(ticket.ticket_id)) {
      setLeaving(true);
      router.push(receiptPath(ticket.book));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket?.ticket_id, ticket?.state]);

  if (!holds) return null;

  const card = (body: React.ReactNode, tone: 'queue' | 'plain' = 'queue') => (
    <Card className="!rounded-none md:!rounded-lg" data-testid="opening-queue-profile" data-phase={phase}>
      <div
        className={classNames('flex flex-col gap-4 p-4 border rounded-2xl', {
          'border-primary/20 bg-primary/5': tone === 'queue',
          'border-slate-200 bg-slate-50': tone === 'plain',
        })}
      >
        {named && center.name && (
          <Text fontSize="xs" className="text-center text-slate-500">
            {center.name}
          </Text>
        )}
        {body}
      </div>
    </Card>
  );

  if (phase === 'loading' || !window) {
    return (
      <Card className="!rounded-none md:!rounded-lg" data-testid="opening-queue-profile" data-phase="loading">
        <Skeleton w="100%" h="220px" rounded="lg" />
      </Card>
    );
  }

  const times = { ...window, result_at: ticket?.result_at ?? window.result_at };
  const opensAt = Date.parse(times.opens_at);
  const closesAt = Date.parse(times.closes_at);
  const resultAt = Date.parse(times.result_at);
  const opens = tehranClock(times.opens_at);
  const closes = tehranClock(times.closes_at);
  const result = tehranClock(times.result_at);
  const opensShort = tehranClockShort(times.opens_at);
  const marks: [QueueTimelineMark, QueueTimelineMark, QueueTimelineMark] = [
    { time: opens, label: 'شروع نوبت‌دهی' },
    { time: closes, label: 'بسته شدن صف' },
    { time: result, label: 'اعلام نتیجه' },
  ];
  const timeline = (
    <QueueTimeline
      progress={openingProgress(times, now)}
      reached={[opensAt, closesAt, resultAt].filter(at => now >= at).length}
      marks={marks}
    />
  );
  const nextOpening = ticket?.next_opening ?? window.next_opening;
  const nextAt = nextOpening ? Date.parse(nextOpening) : NaN;
  const nextLine = Number.isFinite(nextAt) && nextAt > resultAt && (
    <Text fontSize="xs" className="text-center text-slate-600">
      {'نوبت‌دهی بعدی: '}
      <b>{tehranDayAndClockShort(nextAt)}</b>
    </Text>
  );

  const start = () => {
    if (isLogin) return openSheet();
    // signing in is part of the same press: the sheet comes right after it
    handleOpenLoginModal({ state: true, postLogin: () => openSheet() });
  };
  const submit = async () => {
    if (!selected?.id) return toast.error('لطفاً مراجعه‌کننده مورد نظر خود را انتخاب کنید');
    if (!serviceId) return toast.error('خدمت را انتخاب کنید.');
    try {
      const next = await queue.enter(selected, { isWebView: !!(isWebView || isApplication), serviceId });
      closeSheet();
      if (!next) toast('صف بسته شد.');
    } catch (error: any) {
      toast.error(error?.response?.data?.message ?? 'وارد صف نشدید. دوباره دکمه را بزنید.');
    }
  };

  // drawn in every phase and closed by its own state: it never goes by being unmounted while open
  const sheet = (
    <Modal name="opening-queue-who" title="نوبت برای چه کسی است؟" {...sheetProps} bodyClassName="flex flex-col gap-4">
      {services.length > 1 && (
        <div className="flex flex-col gap-2" data-testid="opening-queue-services">
          <Text fontSize="sm" fontWeight="bold">
            کدام خدمت؟
          </Text>
          {services.map(service => {
            const chosen = String(service.id) === serviceId;
            return (
              <button
                key={String(service.id)}
                type="button"
                onClick={() => setPickedService(String(service.id))}
                className={classNames(
                  'flex items-center gap-3 px-3 py-2 text-sm text-start border rounded-lg transition-colors',
                  chosen ? 'border-primary bg-primary/5' : 'border-slate-200',
                )}
              >
                <span
                  className={classNames(
                    'w-4 h-4 rounded-full shrink-0',
                    chosen ? 'border-[5px] border-primary' : 'border-2 border-slate-300',
                  )}
                />
                {service.alias_title}
              </button>
            );
          })}
        </div>
      )}
      {/* only once signed in: the list opens the sign-in itself otherwise, and leaves the page when that is closed */}
      {sheetProps.isOpen && isLogin && (
        <SelectUser shouldShowMessengers={false} loading={queue.entering} onSelect={user => setSelected(user)} />
      )}
      <div className="flex flex-col gap-2">
        {/* the service turns this person away at the button (422 national_code): said here, while there is time */}
        {queueNeedsNationalCode(selected) && (
          <span className="px-3 py-2 text-xs font-medium leading-5 rounded-lg text-amber-800 bg-amber-50" role="alert">
            {`کد ملی ${selectedName || 'این بیمار'} ثبت نشده است. با «ویرایش» در کارت بیمار اضافه کنید؛ بدون آن نمی‌توانید وارد صف شوید.`}
          </span>
        )}
        <Text fontSize="xs" align="center" className="text-slate-600 tabular-nums" aria-live="polite">
          {queue.entering ? 'در حال فرستادن… صفحه را نبندید و دوباره نزنید.' : `${formatLeft(closesAt - now)} تا بسته شدن صف`}
        </Text>
        <Button block loading={queue.entering} onClick={submit} data-testid="opening-queue-enter">
          {selectedName ? `ثبت در صف برای ${selectedName}` : 'ثبت در صف'}
        </Button>
        <span className="text-xs leading-5 text-center text-slate-500">
          {'با ثبت در صف '}
          <a className="underline" href="/home/rules/" target="_blank" rel="noreferrer">
            شرایط استفاده از پذیرش۲۴
          </a>
          {' را می‌پذیرید.'}
        </span>
      </div>
    </Modal>
  );

  const screen = () => {
    if (phase === 'before') {
      const untilOpening = opensAt - now;
      return card(
        <div key="before" className={`flex flex-col gap-4 ${enterClass}`}>
          <Text fontWeight="bold" align="center">
            {['نوبت‌دهی', tehranDaysAway(opensAt, now), `ساعت ${opensShort} شروع می‌شود`].filter(Boolean).join(' ')}
          </Text>
          <CountdownDigits
            value={formatUntil(untilOpening)}
            label={`${formatLeft(untilOpening)} تا شروع نوبت‌دهی`}
            urgent={untilOpening <= LAST_SECONDS_MS}
          />
          {timeline}
          <Text fontSize="sm" align="center" className="leading-6 text-slate-700">
            {`ساعت ${opensShort} دکمهٔ «دریافت نوبت» همین‌جا روشن می‌شود و فقط ${formatEntryLength(closesAt - opensAt)} فرصت دارید.`}
          </Text>
          <Button block disabled>
            {`دریافت نوبت، ساعت ${opensShort}`}
          </Button>
          {/* entry is one minute long: signing in (a code by SMS) is better done before it than inside it */}
          {!isLogin && !userPending && (
            <div className="flex items-center justify-between gap-3 px-3 py-2 bg-white border rounded-lg border-slate-100">
              <span className="text-xs leading-5 text-slate-600">
                {`وارد حساب نشده‌اید. از همین حالا وارد شوید تا ساعت ${opensShort} معطل نمانید.`}
              </span>
              <Button
                size="sm"
                variant="secondary"
                className="shrink-0"
                onClick={() => handleOpenLoginModal({ state: true })}
                data-testid="opening-queue-login"
              >
                ورود به حساب
              </Button>
            </div>
          )}
        </div>,
      );
    }

    if (phase === 'open') {
      return card(
        <div key="open" className={`flex flex-col gap-4 ${enterClass}`}>
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="inline-flex items-center gap-2 px-3 py-1 text-xs font-bold rounded-full bg-primary/10 text-primary">
              <span className="relative flex w-2 h-2" aria-hidden>
                <span className="absolute inline-flex w-full h-full rounded-full opacity-75 bg-primary animate-ping motion-reduce:animate-none" />
                <span className="relative inline-flex w-2 h-2 rounded-full bg-primary" />
              </span>
              نوبت‌دهی شروع شد
            </span>
            <Text fontSize="xl" fontWeight="bold" aria-live="polite">
              {`تا ساعت ${closes} فرصت دارید`}
            </Text>
            <Text fontSize="sm" className="text-slate-700 tabular-nums" aria-hidden>
              {`${formatLeft(closesAt - now)} مانده`}
            </Text>
          </div>
          {timeline}
          <Button
            block
            onClick={start}
            className={sheetProps.isOpen ? undefined : 'animate-opening-queue-nudge motion-reduce:animate-none'}
            data-testid="opening-queue-get"
          >
            دریافت نوبت
          </Button>
        </div>,
      );
    }

    if (phase === 'waiting' && ticket) {
      const untilResult = resultAt - now;
      const step = now < closesAt ? 'entry' : untilResult > 0 ? 'giving' : 'result';
      return card(
        <div key="waiting" className={`flex flex-col gap-4 ${enterClass}`}>
          {/* being in the queue is not having a turn: the first thing read here says so */}
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="inline-flex items-center px-3 py-1 text-xs font-bold rounded-full bg-amber-50 text-amber-800">
              نوبت هنوز ثبت نشده
            </span>
            <Text fontSize="xl" fontWeight="bold">
              در صف هستید
            </Text>
            <Text fontSize="sm" className="text-slate-700">{`برای ${ticket.patient.name}`}</Text>
          </div>
          <QueueMarch moving={step !== 'entry'} />
          <div className="flex flex-col items-center gap-3 p-4 text-center bg-white border rounded-xl border-slate-100">
            <Text key={step} fontSize="sm" fontWeight="semiBold" className={`leading-6 ${enterClass}`} aria-live="polite">
              {step === 'entry' && `درخواست‌تان رسید. نتیجه ساعت ${result} همین‌جا اعلام می‌شود.`}
              {step === 'giving' && `صف بسته شد. نتیجه ساعت ${result} همین‌جا اعلام می‌شود.`}
              {step === 'result' && 'نتیجه همین حالا می‌رسد…'}
            </Text>
            {untilResult > 0 ? (
              <>
                <CountdownDigits size="md" value={formatUntil(untilResult)} label={`${formatLeft(untilResult)} تا اعلام نتیجه`} />
                <Text fontSize="xs" className="text-slate-500">
                  تا اعلام نتیجه
                </Text>
              </>
            ) : (
              <Loading className="w-8 h-5 fill-primary" />
            )}
          </div>
          <Text fontSize="xs" align="center" className="leading-6 text-slate-600">
            {/* the service says when it texts the result itself; until then the page is where the answer comes */}
            {window.result_sms
              ? 'نوبت‌ها محدود است و ممکن است به همه نرسد. نتیجه با پیامک هم برایتان می‌آید.'
              : 'نوبت‌ها محدود است و ممکن است به همه نرسد. این صفحه را باز نگه دارید؛ اگر بسته شد، دوباره بازش کنید.'}
          </Text>
        </div>,
      );
    }

    if (phase === 'booked' && ticket?.book) {
      const { book } = ticket;
      return card(
        <div key="booked" className="flex flex-col items-center gap-4" aria-live="polite">
          <ResultMark tone="booked" />
          <Text fontSize="xl" fontWeight="bold">
            نوبت ثبت شد
          </Text>
          {leaving ? (
            <>
              <Text fontSize="sm" className="text-slate-700">
                در حال رفتن به قبض نوبت…
              </Text>
              <Loading className="w-8 h-5 fill-primary" />
            </>
          ) : (
            <>
              <div className="flex flex-col w-full px-4 bg-white rounded-xl">
                <Row label="برای" value={ticket.patient.name} />
                <Row
                  label="زمان نوبت"
                  value={[tehranDayAndClockShort(book.from * 1000), tehranDaysAway(book.from * 1000, now)].filter(Boolean).join(' • ')}
                />
                {book.ref_id && <Row label="کد پیگیری" value={digitsEnToFa(book.ref_id)} />}
              </div>
              <Button block onClick={() => router.push(receiptPath(book))}>
                {book.requires_payment ? 'پرداخت' : 'مشاهدهٔ قبض نوبت'}
              </Button>
            </>
          )}
        </div>,
        'plain',
      );
    }

    if (phase === 'not_booked') {
      return card(
        <div key="not_booked" className="flex flex-col items-center gap-4 text-center" aria-live="polite">
          <ResultMark tone="ended" />
          <Text fontSize="xl" fontWeight="bold" className={enterClass}>
            {`این بار نوبتی برای ${ticket?.patient.name ?? 'شما'} ثبت نشد`}
          </Text>
          <Text fontSize="sm" className={`leading-7 text-slate-700 ${enterClass}`}>
            نوبت‌های این نوبت‌دهی تمام شد. لازم نیست منتظر بمانید.
          </Text>
          {nextLine}
          <Button variant="secondary" block onClick={() => queue.release()}>
            دیدن نوبت‌های خالی مانده
          </Button>
        </div>,
        'plain',
      );
    }

    // closed: entry is over and this account is not in. Everyone sees the queue at work and that nobody gets in now;
    // whatever is left is booked the usual way from result_at (the hook lets go of the card then).
    const untilLeftover = resultAt - now;
    return card(
      <div key="closed" className={`flex flex-col gap-4 ${enterClass}`}>
        <div className="flex flex-col items-center gap-1 text-center">
          <Text fontSize="xl" fontWeight="bold">
            صف بسته شد
          </Text>
          <Text fontSize="sm" className="leading-6 text-slate-700">
            ورود به این نوبت‌دهی تمام شده است و دیگر نمی‌شود وارد صف شد.
          </Text>
        </div>
        <QueueMarch moving />
        {timeline}
        <div className="flex flex-col items-center gap-2 p-4 text-center bg-white border rounded-xl border-slate-100" aria-live="polite">
          {untilLeftover > 0 ? (
            <>
              <Text fontSize="sm" className="leading-6 text-slate-700">
                {`اگر نوبتی بماند، از ساعت ${result} همین‌جا می‌توانید بگیرید.`}
              </Text>
              <CountdownDigits size="md" value={formatUntil(untilLeftover)} label={`${formatLeft(untilLeftover)} تا ساعت ${result}`} />
            </>
          ) : (
            <>
              <Text fontSize="sm" fontWeight="semiBold" className="leading-6">
                نتیجه همین حالا می‌رسد…
              </Text>
              <Loading className="w-8 h-5 fill-primary" />
            </>
          )}
        </div>
        {nextLine}
      </div>,
    );
  };

  return (
    <>
      {screen()}
      {sheet}
    </>
  );
};

export default OpeningQueueProfile;
