/*
 * Android app launch shell — registered with scope /apphome/ by src/common/utils/appLaunchShell.ts.
 *
 * Chrome shows an empty white window between the native TWA splash and the site's first paint
 * (it rejects the splash hand-off). On the app's launch URL this worker answers instantly from
 * the device with a tiny splash page (public/app-launch-shell.html), which immediately
 * location.replace()s to the same URL; that second navigation is NOT intercepted, so the real
 * page always comes fresh from the network. Chrome keeps the shell painted until the real
 * page's first paint, which is the identical SSR splash — so no white gap.
 *
 * Only the splash shell is ever cached, never page HTML or data. It is refreshed in the
 * background on every launch, and this script is re-checked by the browser on navigation.
 */
const CACHE_NAME = 'p24-app-launch-v1';
const SHELL_URL = '/app-launch-shell.html';
const DOCTOR_SHELL_CACHE = 'p24-doctor-shell-v1';
/** The shell's own replace() arrives within milliseconds; this only bounds a stale flag. */
const BYPASS_MS = 10000;
/** Older app builds have a different native splash (APP_SPLASH_MIN_VERSION_CODE in appSplash.ts). */
const MIN_VERSION_CODE = 9100;

let bypassUntil = 0;

const refreshShell = () =>
  fetch(SHELL_URL, { cache: 'no-cache' }).then(response => {
    if (!response.ok) return undefined;
    return caches.open(CACHE_NAME).then(cache => cache.put(SHELL_URL, response));
  });

const isLaunchNavigation = request => {
  if (request.mode !== 'navigate' || request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  return (url.pathname === '/apphome/' || url.pathname === '/apphome') && url.searchParams.get('application') === 'true' &&
    Number(url.searchParams.get('version_code')) >= MIN_VERSION_CODE;
};

self.addEventListener('install', event => {
  event.waitUntil(
    refreshShell()
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(keys.filter(key => key.startsWith('p24-app-launch-') && key !== CACHE_NAME).map(key => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  if (!isLaunchNavigation(event.request)) return;

  // Second leg: the shell's replace() — let the browser load the real page normally.
  if (Date.now() < bypassUntil) {
    bypassUntil = 0;
    return;
  }

  event.respondWith(
    caches
      .has(DOCTOR_SHELL_CACHE)
      .then(async isDoctorDevice => {
        if (isDoctorDevice) {
          // Doctor devices have their own /apphome cache (doctor-shell-sw.js, scope /); step aside.
          void self.registration.unregister();
          return fetch(event.request);
        }
        const shell = await caches.match(SHELL_URL, { cacheName: CACHE_NAME });
        if (!shell) return fetch(event.request);
        bypassUntil = Date.now() + BYPASS_MS;
        return shell;
      })
      .catch(() => fetch(event.request)),
  );
  event.waitUntil(refreshShell().catch(() => undefined));
});
