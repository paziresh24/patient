import type { SamanAvailabilityItem, SamanDoctorAvailabilityStatus } from '@/common/apis/services/booking/samanDoctorAvailabilityStatus';
import { CENTERS } from '@/common/types/centers';
import { digitsEnToFa } from '@persian-tools/persian-tools';

/**
 * «شمارش معکوس باز شدن نوبت‌ها» — at a popular doctor's opening (e.g. 08:00) people reload /booking and every
 * reload's getFreeTurn holds a turn for 5 minutes, so the doctor looks full. With the flag on, the page counts
 * down by the server's clock and sends exactly one request per browser, spread over 0–20 s after the opening.
 */

/** Countdown is shown only this close to the opening. */
export const OPENING_WINDOW_MS = 60 * 60 * 1000;
/** fireAt = opensAt + 0..this (inclusive), so a whole city does not hit getFreeTurn in the same second. */
export const FIRE_JITTER_MS = 20_000;
/** A fireAt this far in the past is stale (tab slept, page left open): nothing fires automatically. */
export const FIRE_GRACE_MS = 10 * 60 * 1000;
/** A tab that does not act refreshes Saman this long after its fireAt (no turn is held by that). */
export const FOLLOWER_REFRESH_DELAY_MS = 5_000;
/** Saman still closed after the fire: look again after 10–20 s, at most this many times, then a button. */
export const MAX_RECHECKS = 3;
export const RECHECK_DELAY_MS: [number, number] = [10_000, 20_000];
/** getFreeTurn answered 429 / no network: one more try after 10–30 s. */
export const NETWORK_RETRY_DELAY_MS: [number, number] = [10_000, 30_000];

/** getFreeTurn statuses the opening flow answers itself. */
export const FREE_TURN_NOT_OPEN_YET = 4600;
export const FREE_TURN_FULL = 5100;

export const OPENING_AUTO_SEND_TEXT = 'درخواست شما خودکار ارسال می‌شود؛ تازه کردن صفحه شما را جلو نمی‌اندازد';

const FIRE_AT_PREFIX = 'p24:open:';

export const fireAtStorageKey = (slug: string, opensAt: number) => `${FIRE_AT_PREFIX}${slug}:${opensAt}`;

/** A uniformly random whole number of ms in [min, max]. */
export const randomBetween = ([min, max]: [number, number], random: () => number = Math.random) =>
  min + Math.floor(random() * (max - min + 1));

const safeStorage = (kind: 'localStorage' | 'sessionStorage'): Storage | null => {
  try {
    return typeof window !== 'undefined' ? window[kind] : null;
  } catch {
    return null;
  }
};

/**
 * The moment this browser sends its request for the opening at `opensAt`: opensAt + random 0–20 s, kept in
 * localStorage under `p24:open:<slug>:<opensAt>` so a reload (or another tab) keeps the same moment instead of
 * drawing a new — possibly earlier — one. Keys of this doctor's past openings are dropped on the way.
 */
export const getOrCreateFireAt = (
  slug: string,
  opensAt: number,
  {
    storage = safeStorage('localStorage'),
    random = Math.random,
    now = Date.now(),
  }: { storage?: Storage | null; random?: () => number; now?: number } = {},
): number => {
  const key = fireAtStorageKey(slug, opensAt);
  try {
    const saved = Number(storage?.getItem(key));
    if (storage?.getItem(key) && Number.isFinite(saved) && saved >= opensAt && saved <= opensAt + FIRE_JITTER_MS) return saved;
  } catch {
    // storage blocked (private mode): a fresh draw every load is still within the window
  }
  const fireAt = opensAt + randomBetween([0, FIRE_JITTER_MS], random);
  try {
    if (storage) {
      const doctorPrefix = `${FIRE_AT_PREFIX}${slug}:`;
      for (let i = storage.length - 1; i >= 0; i--) {
        const other = storage.key(i);
        if (other?.startsWith(doctorPrefix) && Number(other.slice(doctorPrefix.length)) < now - FIRE_GRACE_MS) storage.removeItem(other);
      }
      storage.setItem(key, String(fireAt));
    }
  } catch {
    // ignore: see above
  }
  return fireAt;
};

const parseTime = (value?: string | null): number | null => {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
};

/**
 * The Saman availability the countdown follows: the given center's, or (no center chosen) the in-person center
 * that opens first among the closed ones — any open in-person center means «open».
 */
export const pickOpeningAvailability = (
  samanData: SamanDoctorAvailabilityStatus | undefined | null,
  centerId?: string | null,
): SamanAvailabilityItem | null => {
  if (!samanData?.centers) return null;
  if (centerId) return samanData.centers.find(item => String(item.id) === String(centerId))?.availability_status ?? null;
  const inPerson = samanData.centers.filter(item => String(item.id) !== CENTERS.CONSULT).map(item => item.availability_status);
  const open = inPerson.find(item => item?.booking_available);
  if (open) return open;
  return (
    inPerson
      .filter(item => parseTime(item?.nearest_available_time) !== null)
      .sort((a, b) => parseTime(a.nearest_available_time)! - parseTime(b.nearest_available_time)!)[0] ?? null
  );
};

/** `{opensAt, isOpen}` of one availability item: opensAt only while booking is closed. */
export const readOpening = (availability: SamanAvailabilityItem | null | undefined) => {
  const isOpen = !!availability?.booking_available;
  return { isOpen, opensAt: isOpen ? null : parseTime(availability?.nearest_available_time) };
};

/** «۰۵:۲۳» (or «۱:۰۵:۲۳» past an hour) for the time left; «۰۰:۰۰» once nothing is left. */
export const formatOpeningCountdown = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return digitsEnToFa(hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`);
};

/** What the opening flow does with a getFreeTurn error (status undefined = 429 or no network, see useFirstFreeTime). */
export type FreeTurnOutcome = 'full' | 'not-open' | 'network' | 'other';

export const classifyFreeTurnError = (status?: number): FreeTurnOutcome => {
  if (status === FREE_TURN_FULL) return 'full';
  if (status === FREE_TURN_NOT_OPEN_YET) return 'not-open';
  if (status === undefined) return 'network';
  return 'other';
};

/** The center/service chosen before the opening, kept for this tab so a reload of /booking/<slug>/ keeps it. */
export type OpeningTarget = { centerId: string; serviceId?: string };

const targetKey = (slug: string) => `p24:open-target:${slug}`;

export const readOpeningTarget = (slug: string, storage = safeStorage('sessionStorage')): OpeningTarget | null => {
  try {
    const value = JSON.parse(storage?.getItem(targetKey(slug)) ?? 'null');
    return value && typeof value.centerId === 'string' ? { centerId: value.centerId, serviceId: value.serviceId || undefined } : null;
  } catch {
    return null;
  }
};

export const writeOpeningTarget = (slug: string, target: OpeningTarget | null, storage = safeStorage('sessionStorage')) => {
  try {
    if (target) storage?.setItem(targetKey(slug), JSON.stringify(target));
    else storage?.removeItem(targetKey(slug));
  } catch {
    // ignore: the target then lives only as long as the page
  }
};
