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
 * Messenger (Hami) pushes and notification clicks: at the end of this file (the same handlers as doctor-shell-sw.js,
 * which older app builds keep using — change both together).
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
    const cached = await cache.match(request, { ignoreSearch: true });
    const network = fetch(request).then(response => {
      if (isHtmlOk(response)) {
        event.waitUntil(cache.put(request, response.clone()).catch(() => undefined));
        event.waitUntil(putCopy(PAGES_CACHE, pageKey(request.url), response.clone(), MAX_PAGES));
      }
      return response;
    });
    if (cached) {
      event.waitUntil(network.catch(() => undefined));
      return cached;
    }
    try {
      return await network;
    } catch (error) {
      return (await caches.match(pageKey(request.url), { cacheName: PAGES_CACHE })) || offlineFallback(request);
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

/** Pages: network first, last saved copy when the network is gone or slow. */
const handleNavigation = (event, request) => {
  const url = new URL(request.url);
  const path = url.pathname;
  const key = pageKey(request.url);
  const storable = !matches(NEVER_CACHE, path);

  const network = fetch(request).then(response => {
    if (storable && isHtmlOk(response)) event.waitUntil(putCopy(PAGES_CACHE, key, response.clone(), MAX_PAGES));
    return response;
  });

  return (async () => {
    // Appointments always come from the device copy when offline (their data is client-side, an old HTML would be empty).
    const fallbackFirst = matches(APPOINTMENT_PATHS, path);
    const saved = storable ? await caches.match(key, { cacheName: PAGES_CACHE }) : undefined;
    try {
      if (saved) {
        // a slow network must not hold the user: after SLOW_NETWORK_MS show the saved copy, keep updating behind it
        const slow = new Promise(resolve => setTimeout(() => resolve(null), SLOW_NETWORK_MS));
        const first = await Promise.race([network, slow]);
        if (first) return first;
        event.waitUntil(network.catch(() => undefined));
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
  if (data.type === 'clear-user-data') {
    event.waitUntil(Promise.all([caches.delete(PAGES_CACHE), caches.delete(DATA_CACHE), caches.delete(DOCTOR_SHELL_CACHE)]));
  }
});

/* Messenger (Hami) web push: pushes and notification clicks land on this registration (scope /). */
const HAMI_MOUNT = '/_';
const HAMI_NOTIFICATION_ACTION_OPEN = 'open';
const HAMI_LOGO = '/hami-logo.svg';
const HAMI_SCREEN_PATHS = ['/_/chats', '/_/chat-profile', '/_/chat-health-record', '/_/stories', '/_/calls'];

const hamiStripHtml = value => {
  if (value == null) return '';
  return String(value)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
};

const hamiMergedBody = ({ senderName, preview, ticketTitle, unreadCount }) => {
  const lines = [];
  const count = Number(unreadCount) || 1;
  const name = hamiStripHtml(senderName);
  const previewText = hamiStripHtml(preview);
  if (count > 1) lines.push(`${count} پیام جدید`);
  if (name) lines.push(name);
  if (previewText) lines.push(previewText);
  else if (count === 1) lines.push('پیام جدید');
  const legacySubtitle = hamiStripHtml(ticketTitle);
  if (legacySubtitle && !name && !previewText) lines.push(legacySubtitle);
  return lines.join('\n');
};

/** Messenger router path (or an absolute URL) -> site path under /_ on this origin. */
const toHamiSitePath = rawUrl => {
  let url;
  try {
    url = new URL(rawUrl || '/', self.location.origin);
  } catch {
    url = new URL('/', self.location.origin);
  }
  const path = url.pathname;
  const isMounted = path === HAMI_MOUNT || path.startsWith(`${HAMI_MOUNT}/`);
  const sitePath = isMounted ? path : path === '/' ? `${HAMI_MOUNT}/chats` : `${HAMI_MOUNT}${path}`;
  return `${sitePath}${url.search}${url.hash}`;
};

const isHamiScreenUrl = clientUrl => {
  try {
    const { pathname } = new URL(clientUrl);
    return HAMI_SCREEN_PATHS.some(base => pathname === base || pathname.startsWith(`${base}/`));
  } catch {
    return false;
  }
};

const getSameOriginWindows = async () => {
  const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return windowClients.filter(client => {
    try {
      return new URL(client.url).origin === self.location.origin;
    } catch {
      return false;
    }
  });
};

/** The open messenger shows its own in-app notification; other pages of the site do not. */
const isHamiInForeground = async () => {
  const windows = await getSameOriginWindows();
  return windows.some(client => isHamiScreenUrl(client.url) && (client.visibilityState === 'visible' || client.focused === true));
};

const hamiIconUrl = rawIcon => {
  try {
    return new URL(rawIcon || HAMI_LOGO, self.location.origin).href;
  } catch {
    return HAMI_LOGO;
  }
};

const showHamiVoiceCallNotification = data =>
  self.registration.showNotification(hamiStripHtml(data.title) || 'تماس صوتی', {
    body: hamiStripHtml(data.body) || '',
    icon: hamiIconUrl(data.icon),
    badge: HAMI_LOGO,
    tag: data.tag || `voice-call-${data.callId || ''}`,
    data: {
      url: toHamiSitePath(data.url),
      ticketId: data.ticketId ?? null,
      callId: data.callId ?? null,
      type: data.type,
    },
    dir: 'rtl',
    lang: 'fa',
    renotify: true,
    requireInteraction: true,
    vibrate: [400, 300, 400, 300, 400],
    timestamp: Date.now(),
    actions: [{ action: HAMI_NOTIFICATION_ACTION_OPEN, title: 'باز کردن' }],
  });

const showHamiMergedNotification = async data => {
  const tag = data.tag || 'hami-message';
  const existing = await self.registration.getNotifications({ tag });
  const unreadCount = (existing[0]?.data?.unreadCount ?? 0) + 1;
  await self.registration.showNotification(hamiStripHtml(data.title) || 'پیام جدید', {
    body: hamiMergedBody({
      senderName: data.senderName,
      preview: data.body,
      ticketTitle: data.ticketTitle,
      unreadCount,
    }),
    icon: hamiIconUrl(data.icon),
    badge: HAMI_LOGO,
    tag,
    data: {
      url: toHamiSitePath(data.url),
      ticketId: data.ticketId ?? null,
      unreadCount,
    },
    dir: 'rtl',
    lang: 'fa',
    renotify: false,
    timestamp: Date.now(),
    actions: [{ action: HAMI_NOTIFICATION_ACTION_OPEN, title: 'مشاهده' }],
  });
};

self.addEventListener('push', event => {
  event.waitUntil(
    (async () => {
      if (await isHamiInForeground()) return;

      let data = {};
      try {
        data = event.data ? event.data.json() : {};
      } catch {
        data = {};
      }

      if (data.type === 'voice_call.ringing') {
        await showHamiVoiceCallNotification(data);
        return;
      }
      await showHamiMergedNotification(data);
    })(),
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();

  if (event.action && event.action !== HAMI_NOTIFICATION_ACTION_OPEN) return;

  // in-app notifications (showMergedBrowserNotification) carry the messenger path, pushes the site path
  const targetPath = toHamiSitePath(event.notification?.data?.url);
  const absoluteUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windows = await getSameOriginWindows();

      // An open messenger is brought forward and navigates in place (NotificationNavigation listens for
      // hami:open-url); a reload or a second window would cut a call in progress.
      const hamiWindows = windows.filter(client => isHamiScreenUrl(client.url));
      const hamiWindow =
        hamiWindows.find(client => client.url === absoluteUrl) ||
        hamiWindows.find(client => client.focused) ||
        hamiWindows.find(client => client.visibilityState === 'visible') ||
        hamiWindows[0];
      if (hamiWindow && 'focus' in hamiWindow) {
        try {
          const focused = await hamiWindow.focus();
          (focused || hamiWindow).postMessage({ type: 'hami:open-url', url: targetPath });
          return undefined;
        } catch {
          // the window is gone; fall through
        }
      }

      // Another page of the site is open (no messenger listening there): take that tab to the chat.
      const siteWindow =
        windows.find(client => client.focused) || windows.find(client => client.visibilityState === 'visible') || windows[0];
      if (siteWindow && 'navigate' in siteWindow && 'focus' in siteWindow) {
        try {
          const navigated = await siteWindow.navigate(absoluteUrl);
          if (navigated) {
            await navigated.focus();
            return undefined;
          }
        } catch {
          // not controlled by this worker; open a new window instead
        }
      }

      if (self.clients.openWindow) return self.clients.openWindow(absoluteUrl);
      return undefined;
    })(),
  );
});
