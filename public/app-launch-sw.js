/*
 * Retired: the app launch shell now lives in the whole-site worker public/app-sw.js (scope "/").
 * This file stays so devices that still have the old /apphome/ worker update to this version,
 * which removes itself. It keeps the shell cache: the new worker uses the same one.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => {
  event.waitUntil(self.registration.unregister().then(() => self.clients.claim()));
});
