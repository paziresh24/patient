import { isLocalDevHost } from '@/common/utils/isLocalDevHost';
import { isNewApp } from '@/common/utils/newAppShell';
import { APP_SW_URL } from '@/common/utils/appSwUrl';

const SW_PATH = APP_SW_URL;
const SW_SCOPE = '/';
const OLD_LAUNCH_SW_SCOPE = '/apphome/';
const PRECACHE_KEY = 'p24-precache-at';
// Pages are re-fetched on every app entry, every return from background and every reconnect; this only stops a burst
// (e.g. flapping network) from re-fetching more than once a minute.
const PRECACHE_EVERY_MS = 60 * 1000;

/**
 * Main pages fetched the moment the user is in the app, so they open offline even if never visited: the bottom-bar tabs
 * (home, search, chats, my appointments, profile) and the profile settings. Trailing slashes on purpose: the site redirects
 * /a to /a/ and a redirected response cannot be kept.
 */
export const PRECACHE_URLS = ['/apphome/', '/s/', '/_/chats/', '/patient/appointments/', '/_/profile/', '/patient/profile/', '/patient/', '/patient/bookmarks/'];

/** Doctor devices: their bottom-bar tabs (home, my patients, search, chats, profile) and their own appointments. */
export const DOCTOR_PRECACHE_URLS = ['/_/', '/apphome/', '/dashboard/apps/drapp/appointments/', '/s/', '/_/chats/', '/_/profile/', '/dashboard/appointments/', '/patient/appointments/'];

let listening = false;

const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator;

/** The previous worker lived on /apphome/ only; the whole-site one replaces it. */
const retireOldLaunchWorker = async () => {
  const old = await navigator.serviceWorker.getRegistration(OLD_LAUNCH_SW_SCOPE);
  if (old?.active?.scriptURL.includes('/app-launch-sw.js')) await old.unregister();
};

const precacheMainPages = (worker: ServiceWorker | null | undefined, urls: string[]) => {
  if (!worker || !navigator.onLine) return;
  try {
    const last = Number(localStorage.getItem(PRECACHE_KEY) ?? 0);
    if (Date.now() - last < PRECACHE_EVERY_MS) return;
    localStorage.setItem(PRECACHE_KEY, String(Date.now()));
  } catch {
    // storage blocked: precache anyway
  }
  worker.postMessage({ type: 'precache', urls });
};

/**
 * Installs the whole-site worker (pages, assets, offline states). Call once the new app is open and a user is signed in —
 * patients and doctors alike (doctors: it also does what doctor-shell-sw.js did, see public/app-sw.js). Older app
 * builds are untouched. Never on the local dev host unless forced.
 */
export const ensureAppServiceWorker = async ({ isDoctorDevice }: { isDoctorDevice: boolean }) => {
  if (!supported() || !isNewApp()) return; // new Android app only (version_code ≥ 9100)
  if (isLocalDevHost() && !new URLSearchParams(window.location.search).has('sw')) return;
  try {
    await retireOldLaunchWorker();
    const registration = await navigator.serviceWorker.register(SW_PATH, { scope: SW_SCOPE });
    const ready = await navigator.serviceWorker.ready;
    const worker = ready.active ?? registration.active;
    worker?.postMessage({ type: 'doctor-device', on: isDoctorDevice });
    const refresh = () => {
      void registration.update().catch(() => undefined); // a new worker version is picked up now, not on the browser's schedule
      precacheMainPages(ready.active ?? registration.active, isDoctorDevice ? DOCTOR_PRECACHE_URLS : PRECACHE_URLS);
      // chats: the messenger's code, the list and recent chats, so /_/chats opens without internet
      void import('@/modules/hami/offlineWarm').then(m => m.warmMessengerOffline()).catch(() => undefined);
    };
    refresh();
    if (!listening) {
      listening = true;
      window.addEventListener('online', refresh);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh());
    }
  } catch {
    // unsupported or blocked: the site simply works online-only
  }
};

/** Logout / account switch: forget every saved personal page and data copy. */
export const clearAppServiceWorkerData = async () => {
  if (!supported()) return;
  try {
    localStorage.removeItem(PRECACHE_KEY);
    const registration = await navigator.serviceWorker.getRegistration(SW_SCOPE);
    registration?.active?.postMessage({ type: 'clear-user-data' });
    if ('caches' in window) await Promise.all(['p24-pages-v1', 'p24-data-v1'].map(name => caches.delete(name)));
  } catch {
    // ignore
  }
};
