/*
 * Whole-site service worker for the Paziresh24 app (Android TWA / PWA). Registered when a signed-in
 * patient enters the app (src/modules/offline/appServiceWorker.ts), scope "/".
 *
 * What it does
 *  - Launch splash: on the app's launch URL it answers instantly with a tiny splash page (the old
 *    app-launch-sw behaviour, see public/app-launch-shell.html), then lets the real page load.
 *  - Pages: every page the user opens is kept (network-first; when the network is slow or gone the last copy
 *    is shown). A list of main pages is also fetched ahead of time (message "precache").
 *  - Assets: /_next/static, fonts, images are cached (cache-first; network-first on the local dev host).
 *  - Offline with nothing saved for a page: a clear "this page is not available offline" state, and the
 *    saved appointments page for /patient/appointments (its data lives on the device, see
 *    src/modules/offlineAppointments).
 *
 * What it never touches: API calls (other origins), non-GET requests, login, payment/bank return, booking
 * checkout, invoices.
 *
 * Doctor devices (new app): the same worker, plus the old doctor-shell-sw.js behaviour — '/', '/apphome' and '/_'
 * open instantly from the device copy and refresh behind it. The page marks the device with the "doctor-device"
 * message (cache p24-doctor-shell-v1 is the mark). Older app builds keep doctor-shell-sw.js unchanged.
 * No web push here: the new app has native notifications (the messenger does not subscribe to web push in it).
 *
 * Safety: KILL_SWITCH turns it into a worker that deletes its caches and unregisters itself; ship that
 * if it ever misbehaves. Caches are versioned and size-capped. On logout the page asks it to forget
 * personal pages and data ("clear-user-data").
 */
const KILL_SWITCH = false;
const VERSION = 'v1'; // cache layout version (page freshness does not depend on it)
const SHELL_CACHE = 'p24-app-launch-v1'; // splash + offline pages (name kept: already used by app-launch-sw)
const STATIC_CACHE = `p24-static-${VERSION}`;
const PAGES_CACHE = `p24-pages-${VERSION}`;
const DATA_CACHE = `p24-data-${VERSION}`;
const DOCTOR_SHELL_CACHE = 'p24-doctor-shell-v1';

const SHELL_URL = '/app-launch-shell.html';
const OFFLINE_APPOINTMENTS_URL = '/app-offline.html';
const OFFLINE_UNAVAILABLE_URL = '/app-offline-unavailable.html';
const SHELL_ASSETS = [
  SHELL_URL,
  OFFLINE_APPOINTMENTS_URL,
  OFFLINE_UNAVAILABLE_URL,
  '/fonts/IRANSansXV.woff2',
  '/fonts/IRANSansXFaNum-Regular.woff2',
  '/fonts/IRANSansXFaNum-Bold.woff2',
];

const MAX_PAGES = 80;
const MAX_DATA = 150;
const MAX_STATIC = 600;
const SLOW_NETWORK_MS = 4000;
const BYPASS_MS = 10000;
const MIN_VERSION_CODE = 9100;
const IS_LOCAL_DEV = ['localhost', '127.0.0.1', 'local.paziresh24.com'].includes(self.location.hostname);

/** Paths whose pages are never stored: money, auth and live booking state. */
const NEVER_CACHE = [/^\/api\//, /^\/login/, /^\/factor/, /^\/invoice/, /^\/payment/, /^\/booking\//, /^\/ravi\//, /^\/app-offline/];
/** Paths served from the saved appointments page when there is no network. */
const APPOINTMENT_PATHS = [/^\/patient\/appointments\/?$/, /^\/dashboard\/appointments\/?$/];
/** Query params that change per launch/click but not the page. */
const VOLATILE_PARAMS = ['push', 'stop', 'version_code', 'version_name', 'download_source', 'platform', 'application', 'cb', '_', 'probe'];
const STATIC_PREFIXES = ['/_next/static/', '/fonts/', '/images/', '/img/', '/logos/', '/specialties/'];

let bypassUntil = 0;

const isDoctorDevice = () => caches.has(DOCTOR_SHELL_CACHE);
const isDoctorShellDocument = pathname => {
  const path = pathname.replace(/\/$/, '') || '/';
  return path === '/' || path === '/apphome' || path === '/_';
};

/** Doctor home: the device copy at once (as doctor-shell-sw.js did), refreshed behind it; offline states when there is none. */
const handleDoctorShell = (event, request) =>
  caches.open(DOCTOR_SHELL_CACHE).then(async cache => {
    // the exact address, as doctor-shell-sw.js did: /apphome with the launch query and without it are different pages
    // (only the launch one has the splash that takes the doctor home); matching without the query served a page
    // without a splash and the launch stayed on an empty /apphome
    const startedAt = Date.now();
    const cached = await cache.match(request);
    let saving = Promise.resolve();
    const network = fetch(request).then(response => {
      if (isHtmlOk(response)) {
        saving = Promise.all([
          cache.put(request, response.clone()).catch(() => undefined),
          putCopy(PAGES_CACHE, pageKey(request.url), response.clone(), MAX_PAGES),
        ]).catch(() => undefined);
        event.waitUntil(saving);
      }
      return response;
    });
    if (cached && (await assetsSavedFor(cached))) {
      event.waitUntil(network.then(fresh => announceNewBuild(event, cached, fresh, () => saving, startedAt, true)).catch(() => undefined));
      return cached;
    }
    try {
      return await network;
    } catch (error) {
      // offline launch never saved under this exact address: the launch page only forwards a doctor home, so go there
      const path = new URL(request.url).pathname.replace(/\/$/, '') || '/';
      const home = new URL('/_/', request.url).href;
      const homeCopy = (await cache.match(home)) || (await caches.match(pageKey(home), { cacheName: PAGES_CACHE }));
      if (path !== '/_' && homeCopy && (await assetsSavedFor(homeCopy))) {
        return Response.redirect(home, 302);
      }
      const page = await caches.match(pageKey(request.url), { cacheName: PAGES_CACHE });
      return page && (await assetsSavedFor(page)) ? page : offlineFallback(request);
    }
  });

const pageKey = rawUrl => {
  const url = new URL(rawUrl);
  VOLATILE_PARAMS.forEach(p => url.searchParams.delete(p));
  url.searchParams.sort();
  // the site uses trailing slashes (/a/b -> /a/b/): one key for both spellings
  const path = url.pathname.endsWith('/') || /\.[^/]*$/.test(url.pathname) ? url.pathname : url.pathname + '/';
  return url.origin + path + (url.search || '');
};

// a redirected response cannot be served for a navigation, so it is never stored
const isHtmlOk = response => response && response.ok && !response.redirected && (response.headers.get('content-type') || '').includes('text/html');
const matches = (list, path) => list.some(re => re.test(path));

const buildIdOf = async response => {
  try {
    const found = (await response.clone().text()).match(/"buildId":"([^"]+)"/);
    return found ? found[1] : null;
  } catch {
    return null;
  }
};

/**
 * A saved copy was shown (instant launch, offline-first) and the network has just brought a newer build. The page on
 * screen keeps running the old one — a doctor whose app opened from the copy kept the previous release until a second
 * launch, and on a weak network for days (2026-11-19: a fix deployed, the doctor still on the old list). Tell the open
 * pages once the new copy is saved; they switch at a moment that does not interrupt (stalePageGuard's listener).
 */
const LAUNCH_SWITCH_MS = 8000;
const announceNewBuild = async (event, served, fresh, saving, startedAt, atLaunch) => {
  if (!fresh || !isHtmlOk(fresh)) return;
  const [was, now] = await Promise.all([buildIdOf(served), buildIdOf(fresh)]);
  if (!was || !now || was === now) return;
  await saving();
  // still the launch (the page has only just appeared): open the new build in its place right away — this also
  // reaches pages of older builds that do not listen for the message below
  if (atLaunch && Date.now() - startedAt < LAUNCH_SWITCH_MS && event.resultingClientId) {
    const client = await self.clients.get(event.resultingClientId);
    if (client && typeof client.navigate === 'function') {
      await client.navigate(client.url).catch(() => undefined);
      return;
    }
  }
  // later: the page switches itself the next time it comes back to the screen (stalePageGuard)
  const windows = await self.clients.matchAll({ type: 'window' });
  windows.forEach(client => client.postMessage({ type: 'new-build', buildId: now }));
};

const trim = async (cacheName, max) => {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map(k => cache.delete(k)));
};

const putCopy = async (cacheName, key, response, max) => {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(key, response);
    await trim(cacheName, max);
  } catch (e) {
    // quota — keep working without storing
  }
};

const refreshShellAssets = () =>
  caches.open(SHELL_CACHE).then(cache =>
    Promise.all(SHELL_ASSETS.map(url => fetch(url, { cache: 'no-cache' }).then(r => (r.ok ? cache.put(url, r) : undefined)))),
  );

const isLaunchNavigation = request => {
  if (request.mode !== 'navigate' || request.method !== 'GET') return false;
  const url = new URL(request.url);
  return (
    url.origin === self.location.origin &&
    (url.pathname === '/apphome/' || url.pathname === '/apphome') &&
    url.searchParams.get('application') === 'true' &&
    Number(url.searchParams.get('version_code')) >= MIN_VERSION_CODE
  );
};

/** One Next page serves every path under these prefixes; its saved copy renders any of them (e.g. one chat) from its own data. */
const SHARED_PAGE_PREFIXES = ['/_/chats/', '/_/chat-profile/', '/_/stories/'];

const offlineFallback = async request => {
  const url = new URL(request.url);
  const path = url.pathname;
  const family = SHARED_PAGE_PREFIXES.find(prefix => path.startsWith(prefix) && path !== prefix);
  if (family) {
    const page = await caches.match(url.origin + family, { cacheName: PAGES_CACHE });
    if (page) return page;
  }
  const shell = await caches.open(SHELL_CACHE);
  const wanted = path.startsWith('/apphome') || matches(APPOINTMENT_PATHS, path) ? OFFLINE_APPOINTMENTS_URL : OFFLINE_UNAVAILABLE_URL;
  return (await shell.match(wanted)) || (await shell.match(OFFLINE_UNAVAILABLE_URL)) || Response.error();
};

/**
 * A saved page is only shown when every script and style it names is on the device too. After a deploy an old copy
 * points at files the server no longer has, and showing it opens a blank page (2026-11-18: a doctor's app and even the
 * site in Chrome stayed blank after installing the new app).
 */
const assetsSavedFor = async response => {
  try {
    const urls = assetUrlsOf(await response.clone().text());
    const cache = await caches.open(STATIC_CACHE);
    for (const u of urls) if (!(await cache.match(u))) return false;
    return true;
  } catch (e) {
    return false;
  }
};

/** Pages: network first, last saved copy when the network is gone or slow. */
const handleNavigation = (event, request) => {
  const url = new URL(request.url);
  const path = url.pathname;
  const key = pageKey(request.url);
  const storable = !matches(NEVER_CACHE, path);

  const startedAt = Date.now();
  let saving = Promise.resolve();
  const network = fetch(request).then(response => {
    if (storable && isHtmlOk(response)) {
      saving = putCopy(PAGES_CACHE, key, response.clone(), MAX_PAGES).catch(() => undefined);
      event.waitUntil(saving);
    }
    return response;
  });

  return (async () => {
    // Appointments always come from the device copy when offline (their data is client-side, an old HTML would be empty).
    const fallbackFirst = matches(APPOINTMENT_PATHS, path);
    const stored = storable ? await caches.match(key, { cacheName: PAGES_CACHE }) : undefined;
    // an old copy whose files are gone is never shown: it would open blank (wait for the network instead)
    const saved = stored && (await assetsSavedFor(stored)) ? stored : undefined;
    try {
      if (saved) {
        // a slow network must not hold the user: after SLOW_NETWORK_MS show the saved copy, keep updating behind it
        const slow = new Promise(resolve => setTimeout(() => resolve(null), SLOW_NETWORK_MS));
        const first = await Promise.race([network, slow]);
        if (first) return first;
        event.waitUntil(network.then(fresh => announceNewBuild(event, saved, fresh, () => saving, startedAt, false)).catch(() => undefined));
        return saved;
      }
      return await network;
    } catch (error) {
      if (fallbackFirst) return offlineFallback(request);
      return saved || offlineFallback(request);
    }
  })();
};

const isStaticRequest = url => url.origin === self.location.origin && !url.pathname.startsWith('/_next/static/webpack/') && (STATIC_PREFIXES.some(p => url.pathname.startsWith(p)) || url.pathname === '/_next/image');

const handleStatic = (event, request) =>
  caches.open(STATIC_CACHE).then(async cache => {
    const cached = (await cache.match(request)) || (await caches.match(request));
    if (cached && !IS_LOCAL_DEV) return cached; // hashed files never change
    try {
      const response = await fetch(request);
      if (response.ok) event.waitUntil(putCopy(STATIC_CACHE, request, response.clone(), MAX_STATIC));
      return response;
    } catch (error) {
      if (cached) return cached;
      throw error;
    }
  });

const handleData = (event, request) =>
  fetch(request)
    .then(response => {
      if (response.ok) event.waitUntil(putCopy(DATA_CACHE, request, response.clone(), MAX_DATA));
      return response;
    })
    .catch(async error => {
      const cached = await caches.match(request, { cacheName: DATA_CACHE });
      if (cached) return cached;
      throw error;
    });

self.addEventListener('install', event => {
  event.waitUntil(refreshShellAssets().catch(() => undefined).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      if (KILL_SWITCH) {
        await Promise.all((await caches.keys()).filter(k => k.startsWith('p24-')).map(k => caches.delete(k)));
        await self.registration.unregister();
        return;
      }
      const keep = new Set([SHELL_CACHE, STATIC_CACHE, PAGES_CACHE, DATA_CACHE, DOCTOR_SHELL_CACHE]);
      const keys = await caches.keys();
      await Promise.all(keys.filter(k => (k.startsWith('p24-static-') || k.startsWith('p24-pages-') || k.startsWith('p24-data-')) && !keep.has(k)).map(k => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (KILL_SWITCH || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        if (await isDoctorDevice()) {
          // doctors get no launch splash from here (apphome renders its own); their home opens from the device copy
          if (isDoctorShellDocument(url.pathname)) return handleDoctorShell(event, request);
          return handleNavigation(event, request);
        }
        if (isLaunchNavigation(request)) {
          if (Date.now() < bypassUntil) {
            bypassUntil = 0; // second leg: the splash's replace() — the real page
          } else {
            const shell = await caches.match(SHELL_URL, { cacheName: SHELL_CACHE });
            if (shell) {
              bypassUntil = Date.now() + BYPASS_MS;
              return shell;
            }
          }
        }
        return handleNavigation(event, request);
      })(),
    );
    return;
  }

  if (url.pathname.startsWith('/_next/data/')) {
    event.respondWith(handleData(event, request));
    return;
  }
  if (isStaticRequest(url)) event.respondWith(handleStatic(event, request));
});

/** Files a page needs: the hashed scripts/styles named in its HTML. Dynamic chunks are picked up when the page runs. */
const assetUrlsOf = html => {
  const urls = new Set();
  const re = /(?:src|href)="(\/_next\/static\/[^"]+)"/g;
  let m;
  while ((m = re.exec(html))) urls.add(m[1]);
  return Array.from(urls);
};

const precacheAsset = async url => {
  const cache = await caches.open(STATIC_CACHE);
  if (await cache.match(url)) return;
  try {
    const response = await fetch(url);
    if (response.ok) await putCopy(STATIC_CACHE, url, response, MAX_STATIC);
  } catch (e) {
    // skipped: it will be cached when the page really loads it
  }
};

/** Fetch a page (with the user's cookies), keep its HTML and every script/style it names. */
const precachePage = async rawUrl => {
  const target = new URL(rawUrl, self.location.origin);
  if (matches(NEVER_CACHE, target.pathname)) return;
  try {
    const response = await fetch(target.href, { credentials: 'same-origin', cache: 'no-cache', headers: { Accept: 'text/html' } });
    if (!isHtmlOk(response)) return; // redirect (e.g. to login) or error: nothing to keep
    const html = await response.clone().text();
    await putCopy(PAGES_CACHE, pageKey(target.href), response, MAX_PAGES);
    await Promise.all(assetUrlsOf(html).map(precacheAsset));
  } catch (e) {
    // offline or failing page: skip
  }
};

self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type === 'precache' && Array.isArray(data.urls)) {
    event.waitUntil(
      (async () => {
        await Promise.all(SHELL_ASSETS.filter(u => u.startsWith('/fonts/')).map(precacheAsset));
        for (const u of data.urls) if (typeof u === 'string' && u.startsWith('/')) await precachePage(u); // one by one: never compete with the page the user is on
      })(),
    );
  }
  if (data.type === 'doctor-device') {
    event.waitUntil(data.on ? caches.open(DOCTOR_SHELL_CACHE) : caches.delete(DOCTOR_SHELL_CACHE));
  }
  if (data.type === 'stale-pages') {
    // a page found its files gone (see _document's stale-page guard): forget every saved page, keep the doctor mark
    event.waitUntil(
      (async () => {
        await caches.delete(PAGES_CACHE);
        const shell = await caches.open(DOCTOR_SHELL_CACHE);
        await Promise.all((await shell.keys()).map(k => shell.delete(k)));
      })(),
    );
  }
  if (data.type === 'clear-user-data') {
    event.waitUntil(Promise.all([caches.delete(PAGES_CACHE), caches.delete(DATA_CACHE), caches.delete(DOCTOR_SHELL_CACHE)]));
  }
});
