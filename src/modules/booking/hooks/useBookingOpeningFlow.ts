import type { SamanDoctorAvailabilityStatus } from '@/common/apis/services/booking/samanDoctorAvailabilityStatus';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_RECHECKS,
  NETWORK_RETRY_DELAY_MS,
  OpeningTarget,
  RECHECK_DELAY_MS,
  classifyFreeTurnError,
  randomBetween,
  readOpeningTarget,
  writeOpeningTarget,
} from '../functions/bookingOpening';
import { formatSamanAvailabilityTime, isCenterBookingAvailable } from '../functions/mapSamanAvailabilityToCenters';

/**
 * /booking side of the opening countdown (flag on only): what happens at fireAt and after the one getFreeTurn.
 * - countdown: the chosen center is closed; the panel counts down (useBookingOpening)
 * - checking: fireAt came, Saman is being asked again
 * - ready: open, but this tab does not act (another tab does) or is hidden — a button (hidden: also on return)
 * - manual: still closed after MAX_RECHECKS looks — a button
 */
export type OpeningPhase = 'countdown' | 'checking' | 'ready' | 'manual';

export type OpeningNotice =
  /** 5100: «ظرفیت پر شد» with the next opening (Saman) or the server's text; no automatic retry */
  | { kind: 'full'; nextOpening: string | null; message: string }
  /** 429 / no network: one more getFreeTurn at retryAt */
  | { kind: 'retry'; retryAt: number };

type Step = 'SELECT_CENTER' | 'SELECT_SERVICES' | 'SELECT_TIME' | 'SELECT_USER' | 'BOOK_REQUEST';

type Params = {
  slug: string;
  /** flag on for this doctor */
  enabled: boolean;
  step: Step;
  /** no center chosen: the doctor's only in-person center, if there is exactly one */
  fallbackCenterId?: string | null;
  refetchSaman: () => Promise<{ data?: SamanDoctorAvailabilityStatus | undefined }>;
  /** go to the time step for the target (the page's own step/URL change); SelectTimeUi then sends getFreeTurn once */
  onAdvance: (target: OpeningTarget) => void;
  /** 4600 «not open yet»: back to the center step, where the panel looks again */
  onBackToCountdown: () => void;
  random?: () => number;
  now?: () => number;
  isVisible?: () => boolean;
};

const documentVisible = () => typeof document === 'undefined' || document.visibilityState === 'visible';

export const useBookingOpeningFlow = ({
  slug,
  enabled,
  step,
  fallbackCenterId,
  refetchSaman,
  onAdvance,
  onBackToCountdown,
  random = Math.random,
  now = Date.now,
  isVisible = documentVisible,
}: Params) => {
  const [savedTarget, setSavedTarget] = useState<OpeningTarget | null>(null);
  useEffect(() => {
    setSavedTarget(enabled && slug ? readOpeningTarget(slug) : null);
  }, [enabled, slug]);
  const target: OpeningTarget | null = enabled ? savedTarget ?? (fallbackCenterId ? { centerId: fallbackCenterId } : null) : null;

  const [phase, setPhase] = useState<OpeningPhase>('countdown');
  const [notice, setNotice] = useState<OpeningNotice | null>(null);
  const [recheckAt, setRecheckAt] = useState<number | null>(null);
  const checksUsed = useRef(0);
  const networkRetried = useRef(false);

  // the latest values for the async steps below (a refetch answers after a render or two)
  const live = useRef({ enabled, step, target, onAdvance, onBackToCountdown, refetchSaman, phase, recheckAt });
  live.current = { enabled, step, target, onAdvance, onBackToCountdown, refetchSaman, phase, recheckAt };

  const keepTarget = useCallback(
    (next: OpeningTarget) => {
      if (!enabled) return;
      writeOpeningTarget(slug, next);
      setSavedTarget(next);
      setPhase('countdown');
    },
    [enabled, slug],
  );

  const clearTarget = useCallback(() => {
    writeOpeningTarget(slug, null);
    setSavedTarget(null);
    setRecheckAt(null);
    checksUsed.current = 0;
    setPhase('countdown');
  }, [slug]);

  const advance = useCallback((to: OpeningTarget) => {
    setRecheckAt(null);
    setPhase('countdown');
    networkRetried.current = false;
    live.current.onAdvance(to);
  }, []);

  /** fireAt (or a re-check): ask Saman once; open → on to the time step, closed → look again later */
  const check = useCallback(
    async (actor: boolean) => {
      const { target: to } = live.current;
      setPhase('checking');
      let data: SamanDoctorAvailabilityStatus | undefined;
      try {
        data = (await live.current.refetchSaman())?.data;
      } catch {
        data = undefined;
      }
      // the patient moved on meanwhile: nothing automatic any more
      if (!live.current.enabled || live.current.step !== 'SELECT_CENTER') return setPhase('countdown');
      // no center chosen: the refreshed cards are the answer
      if (!to) return setPhase('countdown');
      if (data && isCenterBookingAvailable(to.centerId, data)) {
        if (actor && isVisible()) return advance(to);
        return setPhase('ready');
      }
      if (!actor) return setPhase('countdown');
      if (checksUsed.current >= MAX_RECHECKS) return setPhase('manual');
      checksUsed.current += 1;
      setRecheckAt(now() + randomBetween(RECHECK_DELAY_MS, random));
    },
    [advance, isVisible, now, random],
  );

  /**
   * for useBookingOpening's onFire. The panel mounts again when the page comes back to the center step (4600):
   * a look already scheduled, or the button, is not cut short by that.
   */
  const onFire = useCallback(
    ({ isLeader }: { isLeader: boolean }) => {
      if (live.current.recheckAt !== null || live.current.phase !== 'countdown') return;
      void check(isLeader);
    },
    [check],
  );

  /** the button of «ready» / «manual» */
  const manualGo = useCallback(async () => {
    const to = live.current.target;
    if (!to) return;
    if (phase === 'ready') return advance(to);
    checksUsed.current = MAX_RECHECKS;
    await check(true);
  }, [advance, check, phase]);

  // a re-check runs only while the center step is on screen
  useEffect(() => {
    if (!enabled || recheckAt === null || step !== 'SELECT_CENTER') return;
    const timer = setTimeout(() => {
      setRecheckAt(null);
      void check(true);
    }, Math.max(0, recheckAt - now()));
    return () => clearTimeout(timer);
  }, [enabled, recheckAt, step, check, now]);

  // open while the tab was hidden: go as soon as it is seen
  useEffect(() => {
    if (!enabled || phase !== 'ready' || step !== 'SELECT_CENTER' || typeof document === 'undefined') return;
    const onVisible = () => {
      const to = live.current.target;
      if (isVisible() && to) advance(to);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [enabled, phase, step, advance, isVisible]);

  // the 429 retry: SelectTimeUi is unmounted while the notice shows and mounts again (one getFreeTurn) after it
  useEffect(() => {
    if (notice?.kind !== 'retry' || step !== 'SELECT_TIME') return;
    const timer = setTimeout(() => setNotice(null), Math.max(0, notice.retryAt - now()));
    return () => clearTimeout(timer);
  }, [notice, step, now]);

  // a notice belongs to the time step it was shown on
  useEffect(() => {
    if (step !== 'SELECT_TIME') setNotice(null);
  }, [step]);

  /**
   * getFreeTurn's error, before the page's own handling. True when handled here (the page then shows nothing
   * of its own); false = the page goes on as before.
   */
  const handleFreeTurnError = useCallback(
    (message: string, status: number | undefined, current: { centerId?: string; serviceId?: string } = {}): boolean => {
      if (!enabled) return false;
      const outcome = classifyFreeTurnError(status);
      if (outcome === 'full') {
        clearTarget();
        setNotice({ kind: 'full', nextOpening: null, message });
        // the next opening Saman announces now, if any
        void Promise.resolve()
          .then(() => live.current.refetchSaman())
          .then(result => {
            const item = result?.data?.centers?.find(center => String(center.id) === String(current.centerId))?.availability_status;
            const next = item && !item.booking_available ? formatSamanAvailabilityTime(item.nearest_available_time) : '';
            if (next) setNotice(current => (current?.kind === 'full' ? { ...current, nextOpening: next } : current));
          })
          .catch(() => undefined);
        return true;
      }
      if (outcome === 'network') {
        if (networkRetried.current) return false;
        networkRetried.current = true;
        setNotice({ kind: 'retry', retryAt: now() + randomBetween(NETWORK_RETRY_DELAY_MS, random) });
        return true;
      }
      if (outcome === 'not-open' && (live.current.target || current.centerId)) {
        // the center/service this time step was for is the one to come back to
        if (current.centerId) keepTarget({ centerId: current.centerId, serviceId: current.serviceId });
        live.current.onBackToCountdown();
        if (checksUsed.current >= MAX_RECHECKS) {
          setPhase('manual');
        } else {
          checksUsed.current += 1;
          setPhase('checking');
          setRecheckAt(now() + randomBetween(RECHECK_DELAY_MS, random));
        }
        return true;
      }
      return false;
    },
    [enabled, clearTarget, keepTarget, now, random],
  );

  /** getFreeTurn held a turn: the opening is over for this tab */
  const handleHeldTurn = useCallback(() => {
    if (!enabled) return;
    networkRetried.current = false;
    clearTarget();
  }, [enabled, clearTarget]);

  return {
    target,
    phase,
    notice,
    keepTarget,
    clearTarget,
    onFire,
    manualGo,
    handleFreeTurnError,
    handleHeldTurn,
  };
};

export default useBookingOpeningFlow;
