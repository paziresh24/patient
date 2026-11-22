import { isNewAppShell } from '@/common/utils/newAppShell';
import { create } from 'zustand';

/**
 * The doctor a visitor asked to hear about on the website, kept on this phone until the app opens.
 * The Android app is a Trusted Web Activity: it runs in the same Chrome and shares this localStorage,
 * so the app's first page can read what the website left here without any login on the website.
 */
const PENDING_KEY = 'p24-doctor-wait-pending';
/** A stale ask (installed weeks later, or never) is not brought up again. */
const PENDING_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Profiles that show the button while it is tried out (owner 2026-11-22: his own profile first).
 * Empty = every member doctor without in-person booking.
 */
export const DOCTOR_WAIT_PILOT_SLUGS: string[] = ['دکتر-امیرحسین-بیگی'];

export const doctorWaitOpenFor = (slug: string) => DOCTOR_WAIT_PILOT_SLUGS.length === 0 || DOCTOR_WAIT_PILOT_SLUGS.includes(slug);

export type WaitSearch = { route: string; query: Record<string, string> };

export type WaitDoctor = {
  slug: string;
  name: string;
  image?: string;
  expertise?: string;
  /** The city the doctor works in (Persian), for the «same city» heading. */
  city?: string;
  /** Doctors like this one who have in-person turns now: [0] same city + same specialty (in-person only). */
  similar: WaitSearch[];
};

type Pending = WaitDoctor & { at: number };

export const savePendingWait = (doctor: WaitDoctor, now = Date.now()) => {
  try {
    window.localStorage.setItem(PENDING_KEY, JSON.stringify({ ...doctor, at: now }));
  } catch {
    // storage blocked (private tab): the app simply opens normally
  }
};

export const peekPendingWait = (now = Date.now()): WaitDoctor | null => {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Pending;
    if (!value?.slug || typeof value.at !== 'number' || now - value.at > PENDING_TTL_MS) {
      window.localStorage.removeItem(PENDING_KEY);
      return null;
    }
    const { at: _at, ...doctor } = value;
    return { ...doctor, similar: Array.isArray(doctor.similar) ? doctor.similar : [] };
  } catch {
    return null;
  }
};

export const clearPendingWait = () => {
  try {
    window.localStorage.removeItem(PENDING_KEY);
  } catch {
    // nothing to clear
  }
};

export type WaitPlatform = 'app' | 'old-app' | 'android' | 'ios' | 'desktop';

/**
 * Where the visitor is: inside our Android app, inside an older app build (no native push, so it can never
 * tell them), Android browser, iPhone/iPad (no app), or a computer.
 */
export const waitPlatform = (ua = typeof navigator === 'undefined' ? '' : navigator.userAgent): WaitPlatform => {
  if (isNewAppShell()) return 'app';
  if (inOurOlderApp()) return 'old-app';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document)) {
    return 'ios';
  }
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
};

/**
 * Our app but an older build: running standalone, or opened by our own package. Any other app that hands a
 * link to Chrome (Google app, Gmail…) also sets an android-app:// referrer, so the referrer must be ours.
 */
const inOurOlderApp = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || document.referrer.startsWith('android-app://com.paziresh24.paziresh24'));

/**
 * Open while one of the wait sheets (or the sign-in they opened) is on screen, so the substitute doctor's
 * auto-popup does not cover it. Counted: the app sheet and its sign-in can be up at once.
 */
export const useDoctorWaitSheet = create<{ open: boolean; count: number; setOpen: (open: boolean) => void }>(set => ({
  open: false,
  count: 0,
  setOpen: open =>
    set(state => {
      const count = Math.max(0, state.count + (open ? 1 : -1));
      return { count, open: count > 0 };
    }),
}));
