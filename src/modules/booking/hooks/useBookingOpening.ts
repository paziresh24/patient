import { readSamanServerDate, type SamanDoctorAvailabilityStatus } from '@/common/apis/services/booking/samanDoctorAvailabilityStatus';
import { noteServerDate, serverNow } from '@/modules/dabbeh/functions/serverClock';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FIRE_GRACE_MS,
  FOLLOWER_REFRESH_DELAY_MS,
  OPENING_WINDOW_MS,
  getOrCreateFireAt,
  pickOpeningAvailability,
  readOpening,
} from '../functions/bookingOpening';
import { acquireTabLock } from '../functions/tabLock';

export type BookingOpening = {
  /** when booking opens (ms, server clock); null while it is open or Saman gives no time */
  opensAt: number | null;
  isOpen: boolean;
  /** ms until opensAt by the server's clock (≤ 0 once it passed); null without opensAt */
  msLeft: number | null;
  /** when this browser acts: opensAt + 0–20 s, the same across reloads and tabs */
  fireAt: number | null;
  /** this tab is the one that acts (see ../functions/tabLock) */
  isLeader: boolean;
  /** opensAt is at most an hour away (or just passed) — the countdown is worth showing */
  inWindow: boolean;
  /** fireAt has passed (and is not stale) */
  due: boolean;
};

type Params = {
  slug: string;
  samanData?: SamanDoctorAvailabilityStatus | null;
  /** the chosen center; none = the in-person center that opens first */
  centerId?: string | null;
  /** flag on and the page wants the countdown; off = no timers, no storage, no lock */
  enabled: boolean;
  /** `/booking` and `/dr` act separately: each page has its own one acting tab */
  scope: 'booking' | 'dr';
  /**
   * Once per opening: in the acting tab at fireAt, in the other tabs a few seconds later (they should only
   * refresh what they show — the acting tab is the one that sends the request).
   */
  onFire?: (info: { isLeader: boolean }) => void;
};

const SECOND = 1000;

/** Saman's own Date header (exposed to the browser since platform-gitops !3382); an answer with Age (from a cache) is skipped. */
const useSamanClock = (enabled: boolean, samanData: unknown) => {
  useEffect(() => {
    if (!enabled) return;
    const seen = readSamanServerDate();
    if (seen && !seen.age) noteServerDate(seen.date, seen.sentAt, seen.receivedAt);
  }, [enabled, samanData]);
};

export const useBookingOpening = ({ slug, samanData, centerId, enabled, scope, onFire }: Params): BookingOpening => {
  useSamanClock(enabled, samanData);
  const live = useMemo(() => readOpening(pickOpeningAvailability(samanData, centerId)), [samanData, centerId]);
  // Saman may turn «open» before this browser's fireAt (another refresh of the same query): keep counting to the
  // opening it announced, so the request still goes at fireAt and not at once.
  const announced = useRef<{ key: string; opensAt: number } | null>(null);
  const announcedKey = `${slug}|${centerId ?? ''}`;
  if (!live.isOpen && live.opensAt !== null) announced.current = { key: announcedKey, opensAt: live.opensAt };
  const isOpen = live.isOpen;
  const opensAt = live.opensAt ?? (isOpen && announced.current?.key === announcedKey ? announced.current.opensAt : null);
  const active = enabled && !!slug && opensAt !== null;

  const fireAt = useMemo(
    () => (active && opensAt !== null ? getOrCreateFireAt(slug, opensAt, { now: serverNow() }) : null),
    [active, slug, opensAt],
  );

  // one acting tab per browser and page
  const [isLeader, setIsLeader] = useState(false);
  const [lockSettled, setLockSettled] = useState(false);
  useEffect(() => {
    if (!active) return;
    const release = acquireTabLock(`p24:open-lock:${scope}:${slug}`, leader => {
      setIsLeader(leader);
      setLockSettled(true);
    });
    return () => {
      release();
      setIsLeader(false);
      setLockSettled(false);
    };
  }, [active, scope, slug]);

  // the clock: every second within the hour before the opening (and until fireAt), else one wake-up at the hour
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    if (!active || fireAt === null || opensAt === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const current = serverNow();
      setNow(current);
      const untilWindow = opensAt - OPENING_WINDOW_MS - current;
      if (current > fireAt + FIRE_GRACE_MS) return;
      // on the whole second, so the digits change together with the clock
      timer = setTimeout(tick, untilWindow > SECOND ? Math.min(untilWindow, 2 ** 31 - 1) : SECOND - (current % SECOND));
    };
    tick();
    // background tabs are throttled: catch up as soon as the tab is seen again
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(timer);
      tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [active, fireAt, opensAt]);

  const msLeft = active && opensAt !== null ? opensAt - now : null;
  const stale = fireAt !== null && now > fireAt + FIRE_GRACE_MS;
  const due = active && fireAt !== null && now >= fireAt && !stale;
  const inWindow = active && msLeft !== null && msLeft <= OPENING_WINDOW_MS && !stale;

  // fire once per opening (a new opensAt is a new opening)
  const firedFor = useRef<number | null>(null);
  const onFireRef = useRef(onFire);
  onFireRef.current = onFire;
  useEffect(() => {
    if (!due || !lockSettled || fireAt === null || firedFor.current === fireAt) return;
    if (isLeader) {
      firedFor.current = fireAt;
      onFireRef.current?.({ isLeader: true });
      return;
    }
    const timer = setTimeout(() => {
      firedFor.current = fireAt;
      onFireRef.current?.({ isLeader: false });
    }, FOLLOWER_REFRESH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [due, lockSettled, isLeader, fireAt]);

  return { opensAt: active ? opensAt : null, isOpen, msLeft, fireAt, isLeader, inWindow, due };
};

export default useBookingOpening;
