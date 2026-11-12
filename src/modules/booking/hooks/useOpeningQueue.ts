import {
  enterOpeningQueue,
  getMyOpeningQueueTicket,
  getOpeningQueueWindow,
  type OpeningQueueParams,
  type OpeningQueueTicket,
} from '@/common/apis/services/booking/openingQueue';
import { serverNow } from '@/modules/dabbeh/functions/serverClock';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RESULT_RETRY_MS, openingQueuePhase, resultAskAt, untilNextSecond } from '../functions/openingQueue';

interface UseOpeningQueueProps {
  /** flag on, time step of an in-person center with its service chosen */
  enabled: boolean;
  centerId?: string;
  serviceId?: string;
  userCenterId?: string;
  serverId?: string;
}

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
 * edge-cached), this account's ticket (once on open / reload, then at result_at), and one entry.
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

  const mineQuery = useQuery(['opening-queue-mine', params], () => getMyOpeningQueueTicket(params), {
    enabled: ready && active,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: 2,
  });

  const [ticket, setTicket] = useState<OpeningQueueTicket | null>(null);
  const [entering, setEntering] = useState(false);
  const [closedByService, setClosedByService] = useState(false);
  useEffect(() => {
    setTicket(null);
    setClosedByService(false);
  }, [params]);

  const current = ticket ?? mineQuery.data ?? null;
  const now = useServerNow(ready && active);

  // the result: asked once at this ticket's moment after result_at, then every few seconds until it is final
  useEffect(() => {
    if (!ready || !current || current.state !== 'waiting') return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const ask = async () => {
      try {
        const next = await getMyOpeningQueueTicket(params);
        if (stopped) return;
        if (next) setTicket(next);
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

  // after the results the center leaves the queue (window.active false) and the normal path takes over
  const resultAt = windowQuery.data ? Date.parse(windowQuery.data.result_at) : NaN;
  useEffect(() => {
    if (!ready || !active || current || !Number.isFinite(resultAt)) return;
    const timer = setTimeout(() => windowQuery.refetch(), Math.max(0, resultAt - serverNow()) + 1_000);
    return () => clearTimeout(timer);
  }, [ready, active, !!current, resultAt]);

  const enter = useCallback(
    async (patientId: string) => {
      if (entering) return null;
      setEntering(true);
      try {
        const next = await enterOpeningQueue({ ...params, server_id: serverId ?? '', patient_id: patientId });
        setTicket(next);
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
    [entering, params, serverId],
  );

  const phase = openingQueuePhase({ window: windowQuery.data, ticket: current, closedByService, now });

  return {
    /** the page must not ask getFreeTurn: the queue is on, or it is still being asked whether it is */
    holdsTimeStep: ready && (windowQuery.isLoading || (active && !windowQuery.isError) || !!current),
    active,
    failed: windowQuery.isError,
    retry: () => windowQuery.refetch(),
    window: windowQuery.data ?? null,
    ticket: current,
    phase: mineQuery.isLoading && active ? ('loading' as const) : phase,
    now,
    entering,
    enter,
  };
};

export type OpeningQueue = ReturnType<typeof useOpeningQueue>;

export default useOpeningQueue;
