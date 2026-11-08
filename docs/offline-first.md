# Offline-first site (app mode)

Goal: the whole site opens with no internet, shows the latest data and lets the user browse; anything that
needs the network (send message, cancel/move a turn, pay, book) is blocked with a clear message.

## Layers
1. **Offline banner** (`src/modules/offline`) — done. One red, sticky notice on every page. Truth comes from a real
   probe (`/favicon.ico`), never from `navigator.onLine` alone (it lies on captive Wi-Fi and sticks on "offline"
   after a VPN toggle). Replaced the old `useNetworkStatus` toast.
2. **Service worker for the whole site** — next. One worker, scope `/`, replacing `app-launch-sw.js` and
   `doctor-shell-sw.js` (one scope = one worker). `/_next/static`, fonts, icons: cache-first (hashed, immutable).
   Page navigations: network-first with a short timeout, fall back to the last HTML of that URL, then to the app
   shell, then `app-offline.html`. Never cached: auth, payment/bank return, booking checkout, POST.
   Needs a kill-switch (worker that unregisters itself) and versioned caches so a deploy never leaves HTML that
   points at deleted chunks.
3. **Persisted data** — `react-query` GET cache dehydrated per user (IndexedDB), restored at boot, `networkMode:
   'offlineFirst'`. Replaces the one-off `src/modules/offlineAppointments` copy once it covers appointments.
4. **Boot without network** — `auth/me` failing offline must keep the cached user, never log out. Doctor home
   already does this (`doctorHomeShell`); patients need the same.
5. **Chats** — last N conversations and last M messages per conversation on the device, read-only offline; send
   disabled with a notice. Sensitive: encrypted at rest is not possible in a browser, so size-capped, cleared on
   logout / user switch, never synced to another account.
6. **Mutations offline** — a single guard on non-GET requests: toast "اینترنت قطع است" and no request.

## Done / next
- [x] Offline appointments page (`public/app-offline.html`, mirrors the live `<Turn>` card)
- [x] Site-wide offline banner
- [x] Whole-site service worker: verified offline in Chromium (docs/offline-sw-test) — precache of the main tabs + their files, no-slash URLs, never-visited page state, saved appointments; NOT yet on a real phone with a patient account
- [ ] Unified service worker + app shell
- [ ] Persisted react-query cache + patient boot without network
- [ ] Chats offline (read-only)
- [ ] Mutation guard
- Every step is tested in airplane mode on a phone with a patient account.
