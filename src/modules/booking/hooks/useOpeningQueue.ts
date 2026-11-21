import {
  enterOpeningQueue,
  getMyOpeningQueueTicket,
  getOpeningQueueWindow,
  type OpeningQueueParams,
  type OpeningQueueTicket,
} from '@/common/apis/services/booking/openingQueue';
import { setTerminal } from '@/common/apis/services/auth/setTerminal';
import { serverNow } from '@/modules/dabbeh/functions/serverClock';
import { useUserInfoStore, type UserInfo } from '@/modules/login/store/userInfo';
import { getCookie } from 'cookies-next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  RESULT_RETRY_MS,
  openingQueuePhase,
  queueBookingForm,
  queueHandoverAt,
  resultAskAt,
  resultStillRecallable,
  untilNextSecond,
} from '../functions/openingQueue';

interface UseOpeningQueueProps {
  /** flag on, an in-person center */
  enabled: boolean;
  centerId?: string;
  /**
   * The window and the ticket are the center's, whatever the service: the profile's box, where the service is chosen
   * only at entry, passes QUEUE_ANY_SERVICE here and the chosen one to enter().
   */
  serviceId?: string;
  userCenterId?: string;
  serverId?: string;
}

/** the hook's serviceId while no service is chosen yet (the queue service does not read it for a window or a ticket) */
export const QUEUE_ANY_SERVICE = 'any';

/** Ticks on every whole second of the queue's clock while the queue is shown (functions untilNextSecond). */
const useServerNow = (enabled: boolean) => {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const current = serverNow();
      setNow(current);
      timer = setTimeout(tick, untilNextSecond(current));
    };
    tick();
    return () => clearTimeout(timer);
  }, [enabled]);
  return now;
};

/**
 * The time step's opening queue (functions/openingQueue.ts). Three calls only: the center's window (shared,
 * edge-cached), this account's ticket (once each time the page opens, then at result_at), and one entry.
 *
 * The ticket lives on the service, never in this browser: leaving the page, Back, a reload, a crashed browser or
 * another device all come back to the same place in the queue, and for an hour after the result to the same
 * answer (resultStillRecallable).
 */
export const useOpeningQueue = ({ enabled, centerId, serviceId, userCenterId, serverId }: UseOpeningQueueProps) => {
  const ready = enabled && !!centerId && !!serviceId && !!userCenterId;
  const params: OpeningQueueParams = useMemo(
    () => ({ center_id: centerId ?? '', service_id: serviceId ?? '', user_center_id: userCenterId ?? '' }),
    [centerId, serviceId, userCenterId],
  );

  const windowQuery = useQuery(['opening-queue-window', params], () => getOpeningQueueWindow(params), {
    enabled: ready,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: 2,
  });
  const active = !!windowQuery.data?.active;
  // the opening is over but its result is recent: someone who comes back still gets the answer of their entry
  const recall = useMemo(() => resultStillRecallable(windowQuery.data, serverNow()), [windowQuery.data]);

  const queryClient = useQueryClient();
  // asked again once the visitor signs in on this page (the profile's box signs in at the button): the account may
  // already hold a ticket of this opening
  const isLogin = useUserInfoStore(state => state.isLogin);
  const mineKey = useMemo(() => ['opening-queue-mine', params, isLogin], [params, isLogin]);
  // asked again each time the page opens (a tab left open must not answer from before the entry)
  const mineQuery = useQuery(mineKey, () => getMyOpeningQueueTicket(params), {
    enabled: ready && (active || recall),
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: 2,
  });
  const asksMine = ready && (active || recall) && mineQuery.isLoading;

  const [entering, setEntering] = useState(false);
  const [closedByService, setClosedByService] = useState(false);
  // after a result without a turn the patient may still look for a turn left over: the normal path, on request
  const [released, setReleased] = useState(false);
  useEffect(() => {
    setClosedByService(false);
    setReleased(false);
  }, [params]);

  const current: OpeningQueueTicket | null = mineQuery.data ?? null;
  const keepTicket = useCallback(
    async (next: OpeningQueueTicket) => {
      // an answer still on its way from before the entry must not put «no ticket» back
      await queryClient.cancelQueries(mineKey);
      queryClient.setQueryData(mineKey, next);
    },
    [queryClient, mineKey],
  );
  const now = useServerNow(ready && (active || current?.state === 'waiting'));

  // the result: asked once at this ticket's moment after result_at, then every few seconds until it is final
  useEffect(() => {
    if (!ready || !current || current.state !== 'waiting') return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const ask = async () => {
      try {
        const next = await getMyOpeningQueueTicket(params);
        if (stopped) return;
        if (next) await keepTicket(next);
        if (next && next.state !== 'waiting') return;
      } catch {
        // keep the waiting screen, ask again
      }
      if (!stopped) timer = setTimeout(ask, RESULT_RETRY_MS);
    };
    timer = setTimeout(ask, Math.max(0, resultAskAt(current) - serverNow()));
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [ready, current?.ticket_id, current?.state, params]);

  // After the results the center leaves the queue (window.active false) and the normal path takes over: turns
  // left over are booked the usual way. The edge may answer «active» a little longer, so it is asked until it
  // says the opening is over.
  const resultAt = windowQuery.data ? Date.parse(windowQuery.data.result_at) : NaN;
  useEffect(() => {
    if (!ready || !active || current || !Number.isFinite(resultAt)) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const ask = async () => {
      const { data } = await windowQuery.refetch();
      if (!stopped && data?.active !== false) timer = setTimeout(ask, RESULT_RETRY_MS);
    };
    timer = setTimeout(ask, Math.max(0, queueHandoverAt(resultAt, String(getCookie('terminal_id') || Math.random())) - serverNow()));
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [ready, active, !!current, resultAt]);

  const enter = useCallback(
    async (user: UserInfo, { isWebView, serviceId: chosenServiceId }: { isWebView: boolean; serviceId?: string }) => {
      if (entering) return null;
      setEntering(true);
      try {
        // the terminal the page books from (book.ts sends it too): made once per browser
        await setTerminal().catch(() => undefined);
        const terminal = getCookie('terminal_id');
        const next = await enterOpeningQueue({
          ...params,
          ...(chosenServiceId && { service_id: chosenServiceId }),
          server_id: serverId ?? '',
          patient_id: String(user.id ?? ''),
          patient: queueBookingForm(user, { isWebView }),
          ...(typeof terminal === 'string' && terminal && { terminal_id: terminal }),
        });
        await keepTicket(next);
        return next;
      } catch (error: any) {
        if (error?.response?.status === 409 && error?.response?.data?.code === 'closed') {
          setClosedByService(true);
          return null;
        }
        throw error;
      } finally {
        setEntering(false);
      }
    },
    [entering, params, serverId, keepTicket],
  );

  const phase = openingQueuePhase({ window: windowQuery.data, ticket: current, closedByService, now });
  const holds =
    ready &&
    !(released && current?.state !== 'waiting') &&
    (windowQuery.isLoading || (active && !windowQuery.isError) || !!current || asksMine);

  // someone who came after entry closed waits on «closed»; at result_at the page turns into the usual time step on
  // its own. Testers did not see why the page changed: one line says it.
  // only a «closed» that was on screen: while this account's ticket is still being asked the bare phase reads
  // «closed» for a moment, and a patient with a result who then asks for the turns left was told «صف تمام شد»
  const wasClosed = useRef(false);
  useEffect(() => {
    if (holds && !asksMine && phase === 'closed') wasClosed.current = true;
    if (current) wasClosed.current = false;
    if (!holds && wasClosed.current) {
      wasClosed.current = false;
      toast('صف تمام شد. اگر نوبتی مانده باشد، همین‌جا می‌بینید.', { duration: 6000 });
    }
  }, [holds, phase, asksMine, current]);

  return {
    /**
     * the page must not ask getFreeTurn (it would hold a turn for five minutes): the queue is on, it is still
     * being asked whether it is, or this account has a ticket of this opening
     */
    holdsTimeStep: holds,
    /** after a result without a turn: show the usual time step (turns left over, or the usual «full» answer) */
    release: () => setReleased(true),
    active,
    failed: windowQuery.isError,
    retry: () => windowQuery.refetch(),
    window: windowQuery.data ?? null,
    ticket: current,
    phase: asksMine ? ('loading' as const) : phase,
    now,
    entering,
    enter,
  };
};

export type OpeningQueue = ReturnType<typeof useOpeningQueue>;

export default useOpeningQueue;
