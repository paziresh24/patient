import { useDoctorCenterServices } from '@/common/apis/services/doctor/getDoctorCenterServices';
import Alert from '@/common/components/atom/alert';
import Button from '@/common/components/atom/button';
import Card from '@/common/components/atom/card';
import Loading from '@/common/components/atom/loading';
import Modal from '@/common/components/atom/modal';
import Skeleton from '@/common/components/atom/skeleton';
import Text from '@/common/components/atom/text';
import PresenceIcon from '@/common/components/icons/presence';
import useApplication from '@/common/hooks/useApplication';
import useModal from '@/common/hooks/useModal';
import useWebView from '@/common/hooks/useWebView';
import classNames from '@/common/utils/classNames';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore, type UserInfo } from '@/modules/login/store/userInfo';
import ServiceCard from '@/modules/profile/components/serviceCard/serviceCard';
import { digitsEnToFa } from '@persian-tools/persian-tools';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { sendOpeningQueueEvent } from '../../events/openingQueue';
import { mapDoctorCenterServices } from '../../functions/mapDoctorCenterServices';
import {
  formatLeft,
  formatUntil,
  queueNeedsNationalCode,
  tehranClock,
  tehranDayAndClock,
  tehranDaysAway,
} from '../../functions/openingQueue';
import useOpeningQueue, { QUEUE_ANY_SERVICE } from '../../hooks/useOpeningQueue';
import SelectUser from '../../views/selectUser/selectUser';
import CountdownDigits from './countdownDigits';
import ResultFeedback from './resultFeedback';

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
  /** what a patient who got no turn is offered next (the profile's own «پزشک جایگزین» button) */
  substitute?: React.ReactNode;
  /**
   * The usual in-person card. It is given the centers whose queue holds now and draws the others: none held is the
   * card as always, and a doctor with a second center keeps that one's booking while the first is in its queue.
   */
  children: (held: string[]) => React.ReactNode;
}

type CenterState = { holds: boolean; live: boolean };

/** the last seconds before the button lights: the countdown takes the primary colour */
const LAST_SECONDS_MS = 10_000;

/**
 * «ارجاع» (referral) services are not offered in the queue (owner 2026-11-30: «ارجاع رو توی صف نشون نده»): at the
 * Kermanshah offices they never had a turn at the opening (62 requests in 9 openings, none booked), so a patient who
 * picked one waited for nothing. A center whose every service is a referral keeps them (nothing else to enter with).
 */
export const isReferralService = (service: { alias_title?: string | null; title?: string | null }) =>
  /ارجاع/.test(`${service.alias_title ?? ''} ${service.title ?? ''}`);

export const withoutReferral = <T extends { alias_title?: string | null; title?: string | null }>(services: T[]): T[] => {
  const rest = services.filter(service => !isReferralService(service));
  return rest.length ? rest : services;
};

/**
 * Tickets this page has seen waiting: their turn, when it comes, opens its receipt. Kept outside the component, so a
 * box that is mounted again (the profile's card changes place when Saman is read again) still knows.
 */
const watchedTickets = new Set<string>();

/** the receipt carries the ticket (?oq=…): it asks «این روش نوبت‌دهی چطور بود؟» there (resultFeedback.tsx) */
const receiptPath = (book: { requires_payment?: boolean; center_id: string; book_id: string }, ticketId?: string) =>
  book.requires_payment
    ? `/factor/${book.center_id}/${book.book_id}`
    : `/receipt/${book.center_id}/${book.book_id}${ticketId ? `?oq=${encodeURIComponent(ticketId)}` : ''}`;

/** a value on its way into a line of the card that is set as HTML (ServiceCard body): never markup */
const plain = (value: unknown) => String(value ?? '').replace(/[<>&"]/g, '');

/** what the patient is told when the request was not taken (the service's own messages are not shown) */
const ENTRY_ERRORS: Record<string, string> = {
  not_open: 'نوبت‌دهی پزشک هنوز شروع نشده است.',
  national_code: 'کد ملی مراجعه‌کننده ثبت نشده است.',
  duplicate: 'برای این مراجعه‌کننده قبلاً درخواست نوبت ثبت شده است.',
  login: 'برای ثبت درخواست نوبت، وارد حساب کاربری شوید.',
};

/**
 * /dr, the queue service lists the doctor: the opening of an in-person center, on the profile itself, in the profile's
 * own card (ServiceCard, the frame of «نوبت اینترنتی و مراجعه حضوری»). There is no page of its own.
 *
 *   before   when the new turns are announced, a countdown, the button grey (a visitor who is not signed in is
 *            asked to sign in now)
 *   open     «دریافت نوبت» is lit; it asks who the turn is for (signing in first when needed) and «ثبت درخواست نوبت»
 *            there registers the request
 *   waiting  the request is registered, no turn yet: the time left to the result
 *   closed   whoever is not in: registering is over, turns that are left show here at result_at
 *   booked   straight to the turn's receipt (the factor when the center takes a payment first)
 *   not_booked  why no turn came and what helps next time, with when new turns are announced and a substitute doctor
 *
 * The wording is the site's (owner 2026-11-21): no «صف» anywhere — a queue promises a turn or says there is none, and
 * this does neither: the patient registers a request and is answered at result_at.
 *
 * Client-only (the caller loads it with ssr:false): the /dr HTML is cached at the CDN for hours, so no time of an
 * opening is ever rendered by the server. The usual in-person card is its `children`: drawn for the centers no queue holds.
 * The page is never told a place, a count of turns or of people, nor how the turns are shared out.
 */
export const OpeningQueueProfile = ({ slug, centers, onRelease, substitute, children }: OpeningQueueProfileProps) => {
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
          substitute={substitute}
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
  /** several in-person centers: the card says whose opening it is */
  named: boolean;
  substitute?: React.ReactNode;
  onState: (state: CenterState) => void;
}

const CenterQueue = ({ slug, center, named, substitute, onState }: CenterQueueProps) => {
  const router = useRouter();
  const isWebView = useWebView();
  const isApplication = useApplication();
  const isLogin = useUserInfoStore(state => state.isLogin);
  const userPending = useUserInfoStore(state => state.pending);
  const accountId = useUserInfoStore(state => state.info?.id);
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

  // the center's services (drprofile, as the booking page reads them), only while its opening is on
  const servicesQuery = useDoctorCenterServices(slug, centerId, { enabled: queue.active });
  const services = useMemo(() => {
    const fromProfile = () =>
      (center.services ?? []).filter(service => service.id != null && String(service.id) !== '-1' && service.can_booking != 0);
    const all = (() => {
      if (servicesQuery.isSuccess && Array.isArray(servicesQuery.data)) {
        const bookable = mapDoctorCenterServices(servicesQuery.data, center.user_center_id).filter(service => service.can_booking === 1);
        return bookable.length ? bookable : fromProfile();
      }
      return servicesQuery.isError ? fromProfile() : [];
    })();
    return withoutReferral(all);
  }, [servicesQuery.isSuccess, servicesQuery.isError, servicesQuery.data, center.services, center.user_center_id]);
  const [pickedService, setPickedService] = useState<string>();
  const serviceId = pickedService ?? (services.length === 1 ? String(services[0].id) : undefined);

  const { handleOpen: openSheet, handleClose: closeSheet, modalProps: sheetProps } = useModal();
  const [selected, setSelected] = useState<UserInfo>({});
  const selectedName = [selected?.name, selected?.family].filter(Boolean).join(' ');

  // the sheet belongs to the open minute: once registering is over (or this account is in) it goes
  useEffect(() => {
    if (sheetProps.isOpen && phase !== 'open' && phase !== 'loading') closeSheet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, sheetProps.isOpen]);

  // A turn that comes while the patient is watching goes straight to its receipt. Someone who opens the profile
  // later, with the result already there, is not carried away from the page: the card shows it with a button.
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!ticket) return;
    if (ticket.state === 'waiting') watchedTickets.add(ticket.ticket_id);
    if (ticket.state === 'booked' && ticket.book && watchedTickets.delete(ticket.ticket_id)) {
      setLeaving(true);
      sendOpeningQueueEvent(
        'receipt_open',
        {
          slug,
          center_id: centerId,
          user_center_id: center.user_center_id,
          opens_at: window?.opens_at,
          phase: 'booked',
          now,
          user_id: accountId,
          ticket_id: ticket.ticket_id,
          ticket_state: ticket.state,
        },
        { auto: true, requires_payment: !!ticket.book.requires_payment },
      );
      router.push(receiptPath(ticket.book, ticket.ticket_id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket?.ticket_id, ticket?.state]);

  // analytics (events/openingQueue.ts): every event carries who, which office and how far from the start
  const eventContext = () => ({
    slug,
    center_id: centerId,
    user_center_id: center.user_center_id,
    server_id: center.server_id != null ? String(center.server_id) : undefined,
    opens_at: window?.opens_at,
    phase,
    now,
    user_id: accountId,
    ticket_id: ticket?.ticket_id,
    ticket_state: ticket?.state,
  });
  const track = (type: string, extra?: Record<string, unknown>) => sendOpeningQueueEvent(type, eventContext(), extra);
  const viewed = useRef<string>();
  useEffect(() => {
    if (!holds || phase === 'loading' || !window) return;
    const key = `${window.opens_at}|${phase}`;
    if (viewed.current === key) return;
    viewed.current = key;
    track('phase_view', { is_login: !!isLogin, has_ticket: !!ticket, booked_from: ticket?.book?.from ?? null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holds, phase, window?.opens_at]);

  if (!holds) return null;

  if (phase === 'loading' || !window) {
    return (
      <Card className="!rounded-none md:!rounded-lg" data-testid="opening-queue-profile" data-phase="loading">
        <Skeleton w="100%" h="180px" rounded="lg" />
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
  const nextOpening = ticket?.next_opening ?? window.next_opening;
  const nextAt = nextOpening ? Date.parse(nextOpening) : NaN;
  // the site's own line for when a doctor's turns come («زمان اعلام نوبت های جدید» on the usual card)
  const announced = (at: string) => `زمان اعلام نوبت‌های جدید: <strong style="white-space:nowrap">${plain(at)}</strong>`;

  const start = () => {
    track('get_turn_click', { is_login: !!isLogin });
    if (isLogin) return openSheet();
    // signing in is part of the same press: the sheet comes right after it
    handleOpenLoginModal({ state: true, postLogin: () => openSheet() });
  };
  const submit = async () => {
    const asked = { patient_id: selected?.id ? String(selected.id) : null, service_id: serviceId ?? null, is_webview: !!(isWebView || isApplication) };
    if (!selected?.id) {
      track('submit', { ...asked, result: 'error', error_code: 'no_patient' });
      return toast.error('لطفاً مراجعه‌کننده مورد نظر خود را انتخاب کنید');
    }
    if (!serviceId) {
      track('submit', { ...asked, result: 'error', error_code: 'no_service' });
      return toast.error('لطفاً خدمت مورد نظر خود را انتخاب کنید');
    }
    const startedAt = Date.now();
    try {
      const next = await queue.enter(selected, { isWebView: !!(isWebView || isApplication), serviceId });
      track('submit', { ...asked, result: next ? 'ok' : 'late', response_ms: Date.now() - startedAt, new_ticket_id: (next as any)?.ticket_id ?? null });
      closeSheet();
      if (!next) toast('زمان ثبت درخواست نوبت به پایان رسیده است.');
    } catch (error: any) {
      const code = error?.response?.data?.code;
      track('submit', { ...asked, result: 'error', error_code: code ?? null, http_status: error?.response?.status ?? null, response_ms: Date.now() - startedAt });
      toast.error(ENTRY_ERRORS[code] ?? 'درخواست نوبت ثبت نشد. لطفاً دوباره تلاش کنید.');
    }
  };

  /** the card's first line: what has happened, in the colours the profile's own cards say it with */
  const status = (severity: 'info' | 'success' | 'warning' | 'error', title: string, sub?: string) => (
    <Alert severity={severity} className="flex flex-col gap-1 p-3">
      <Text
        fontSize="sm"
        fontWeight="medium"
        className={classNames({
          'text-blue-800': severity === 'info',
          'text-green-800': severity === 'success',
          'text-amber-800': severity === 'warning',
          'text-red-500': severity === 'error',
        })}
      >
        {title}
      </Text>
      {sub && (
        <Text fontSize="xs" className="text-slate-600">
          {sub}
        </Text>
      )}
    </Alert>
  );
  const counter = (ms: number, caption: string) => (
    <div className="flex flex-col items-center gap-2 p-3 border rounded-lg border-slate-200">
      <CountdownDigits size="md" value={formatUntil(ms)} label={`${formatLeft(ms)} ${caption}`} urgent={ms <= LAST_SECONDS_MS} />
      <Text fontSize="xs" className="text-slate-500">
        {caption}
      </Text>
    </div>
  );
  const frame = (content: Omit<React.ComponentProps<typeof ServiceCard>, 'header'>) => (
    <div data-testid="opening-queue-profile" data-phase={phase} aria-live="polite">
      <ServiceCard
        header={{
          icon: <PresenceIcon />,
          title: 'نوبت اینترنتی و مراجعه حضوری',
          badge:
            named && center.name ? (
              <span className="px-2 py-0.5 text-xs rounded-full bg-slate-100 text-slate-600">{center.name}</span>
            ) : undefined,
        }}
        {...content}
      />
    </div>
  );

  // drawn in every phase and closed by its own state: it never goes by being unmounted while open
  const sheet = (
    <Modal name="opening-queue-who" title="انتخاب مراجعه‌کننده" {...sheetProps} bodyClassName="flex flex-col gap-4">
      {services.length > 1 && (
        <div className="flex flex-col gap-2" data-testid="opening-queue-services">
          <Text fontSize="sm" fontWeight="bold">
            انتخاب خدمت
          </Text>
          {services.map(service => {
            const chosen = String(service.id) === serviceId;
            return (
              <button
                key={String(service.id)}
                type="button"
                onClick={() => {
                  setPickedService(String(service.id));
                  track('service_select', { service_id: String(service.id), services: services.length });
                }}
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
      {/* a long list of sub-users scrolls in its own box: the request button below stays on screen (owner 2026-11-22) */}
      {sheetProps.isOpen && isLogin && (
        <div
          data-testid="opening-queue-who-list"
          data-vaul-no-drag
          className="max-h-[45dvh] min-h-0 overflow-y-auto overscroll-contain -mx-1 px-1"
        >
          <SelectUser
            shouldShowMessengers={false}
            loading={queue.entering}
            onSelect={user => {
              setSelected(user);
              track('patient_select', {
                patient_id: user?.id != null ? String(user.id) : null,
                is_self: user?.id != null && String(user.id) === String(accountId ?? ''),
                has_national_code: !queueNeedsNationalCode(user),
              });
            }}
          />
        </div>
      )}
      <div className="flex flex-col gap-2 shrink-0">
        {/* the service turns this person away at the button (422 national_code): said here, while there is time */}
        {queueNeedsNationalCode(selected) && (
          <span className="px-3 py-2 text-xs font-medium leading-5 rounded-lg text-amber-800 bg-amber-50" role="alert">
            {`کد ملی ${selectedName || 'مراجعه‌کننده'} ثبت نشده است. برای ادامه، از گزینهٔ «ویرایش» کد ملی را وارد کنید.`}
          </span>
        )}
        <Button block loading={queue.entering} onClick={submit} data-testid="opening-queue-enter">
          ثبت درخواست نوبت
        </Button>
      </div>
    </Modal>
  );

  const screen = () => {
    if (phase === 'before') {
      const day = tehranDaysAway(opensAt, now);
      return frame({
        body: {
          description: [
            announced([day, `ساعت ${opens}`].filter(Boolean).join(' ')),
            `ثبت درخواست از ${opens} تا ${closes} انجام می‌شود و نتیجه ساعت ${result} اعلام خواهد شد.`,
          ],
        },
        alert: counter(opensAt - now, 'تا شروع نوبت‌دهی'),
        footer: {
          actions: [{ text: 'دریافت نوبت', onClick: () => undefined, disabled: true }],
          // registering is one minute long: signing in (a code by SMS) is better done before it than inside it
          component: !isLogin && !userPending && (
            <Button
              block
              variant="secondary"
              className="mt-3"
              onClick={() => {
                track('login_click');
                handleOpenLoginModal({ state: true });
              }}
              data-testid="opening-queue-login"
            >
              ورود به حساب کاربری
            </Button>
          ),
        },
      });
    }

    if (phase === 'open') {
      return frame({
        top: status('info', 'نوبت‌دهی پزشک شروع شد'),
        body: { description: [`امکان ثبت درخواست تا ساعت ${closes} فعال است.`] },
        footer: { actions: [{ text: 'دریافت نوبت', onClick: start, bookingCta: true }] },
      });
    }

    if (phase === 'waiting' && ticket) {
      const untilResult = resultAt - now;
      return frame({
        top: status('info', 'درخواست نوبت شما ثبت شد', `برای ${ticket.patient.name}`),
        body: {
          description: [
            // the doctor's turns (or the center's server) are late: the service keeps trying for up to ten minutes
            ticket.awaiting_release && untilResult <= 0
              ? window.result_sms
                ? 'نوبت‌های پزشک هنوز در سامانهٔ مرکز باز نشده است. تا ۱۰ دقیقه منتظر می‌مانیم و نتیجه را همین‌جا اعلام و پیامک می‌کنیم.'
                : 'نوبت‌های پزشک هنوز در سامانهٔ مرکز باز نشده است. تا ۱۰ دقیقه منتظر می‌مانیم و نتیجه را همین‌جا اعلام می‌کنیم.'
              : // the service says when it texts the result itself; until then the page is where the answer comes
                window.result_sms
              ? `نتیجهٔ درخواست شما ساعت ${result} در همین صفحه اعلام و از طریق پیامک نیز ارسال می‌شود.`
              : `نتیجهٔ درخواست شما ساعت ${result} در همین صفحه اعلام می‌شود.`,
          ],
        },
        alert:
          untilResult > 0 ? (
            counter(untilResult, 'تا اعلام نتیجه')
          ) : (
            <div className="flex justify-center p-3">
              <Loading className="w-8 h-5 fill-primary" />
            </div>
          ),
      });
    }

    if (phase === 'booked' && ticket?.book) {
      const { book } = ticket;
      if (leaving) {
        return frame({
          top: status('success', 'نوبت شما با موفقیت ثبت شد'),
          alert: (
            <div className="flex justify-center p-3">
              <Loading className="w-8 h-5 fill-primary" />
            </div>
          ),
        });
      }
      return frame({
        top: status('success', 'نوبت شما با موفقیت ثبت شد', `برای ${ticket.patient.name}`),
        body: {
          description: [
            `زمان نوبت: <strong style="white-space:nowrap">${plain(tehranDayAndClock(book.from * 1000))}</strong>`,
            book.ref_id ? `کد پیگیری: <strong>${plain(digitsEnToFa(String(book.ref_id)))}</strong>` : undefined,
          ].filter(Boolean),
        },
        footer: {
          actions: [
            {
              text: book.requires_payment ? 'پرداخت' : 'مشاهده قبض نوبت',
              onClick: () => {
                track('receipt_open', { auto: false, requires_payment: !!book.requires_payment });
                router.push(receiptPath(book, ticket.ticket_id));
              },
            },
          ],
          component: <ResultFeedback ticket={ticket} onAnswer={score => track('feedback', { score, state: 'booked' })} />,
        },
      });
    }

    if (phase === 'not_booked') {
      const mine = !ticket || String(ticket.patient.id) === String(accountId ?? '');
      const nextKnown = Number.isFinite(nextAt) && nextAt > resultAt;
      // Not a dead end and not a bare «full» (owner 2026-11-21): the patient is told why no turn came (more requests
      // than turns, given in the order the requests were registered) and what helps next time, when that is.
      // the honest reason (owner 2026-11-23: «حق به حق‌دار برسد»): our failure is said to be ours, and only those the
      // service really moves up next time are promised it
      const kind = ticket?.reason_kind ?? 'full';
      const why =
        kind === 'ours'
          ? ['به‌دلیل مشکلی از سمت ما، نوبت برای شما ثبت نشد.', 'در نوبت‌دهی بعدی این پزشک، درخواست شما پیش از بقیه بررسی می‌شود.']
          : kind === 'patient'
          ? ['سامانهٔ پزشک نوبت را برای این مراجعه‌کننده ثبت نکرد؛ برای نمونه، اگر از قبل نوبت فعالی نزد همین پزشک داشته باشد.']
          : [
              'تعداد درخواست‌ها بیشتر از نوبت‌های پزشک بود.',
              // the service moves a patient who got nothing a few seconds up in this doctor's next openings
              'در نوبت‌دهی بعدی این پزشک، درخواست شما با اولویت بررسی می‌شود.',
            ];
      return frame({
        top: status('warning', 'این بار موفق به دریافت نوبت نشدید', mine ? undefined : `برای ${ticket.patient.name}`),
        body: {
          description: [
            ...why,
            nextKnown ? announced(tehranDayAndClock(nextAt)) : undefined,
            kind === 'full' ? 'هرچه درخواست زودتر ثبت شود، احتمال دریافت نوبت بیشتر است.' : undefined,
          ].filter(Boolean),
        },
        footer: {
          component: (
            <>
              {substitute && (
                <div onClickCapture={() => track('substitute_click')} data-testid="opening-queue-substitute">
                  {substitute}
                </div>
              )}
              {ticket && (
                <ResultFeedback ticket={ticket} onAnswer={score => track('feedback', { score, state: 'not_booked', reason_kind: kind })} />
              )}
            </>
          ),
        },
      });
    }

    // closed: registering is over and this account is not in. Whatever is left is booked the usual way from result_at
    // (the hook lets go of the card then, and the usual card is back).
    return frame({
      top: status('error', 'زمان ثبت درخواست نوبت به پایان رسیده است.'),
      body: { description: [`در صورت باقی ماندن نوبت خالی، ساعت ${result} در همین صفحه نمایش داده می‌شود.`] },
    });
  };

  return (
    <>
      {screen()}
      {sheet}
    </>
  );
};

export default OpeningQueueProfile;
