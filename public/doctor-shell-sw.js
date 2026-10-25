/* Doctor-home shell cache — client-only, registered per device when doctor-home-device is set. */
const CACHE_NAME = 'p24-doctor-shell-v1';

const normalizePath = pathname => {
  const trimmed = pathname.replace(/\/$/, '');
  return trimmed === '' ? '/' : trimmed;
};

const isShellDocument = pathname => {
  const path = normalizePath(pathname);
  return path === '/' || path === '/apphome' || path === '/_';
};

const isShellAsset = url => {
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith('/_next/static/')) return true;
  return isShellDocument(url.pathname);
};

self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(keys.filter(key => key.startsWith('p24-doctor-shell-') && key !== CACHE_NAME).map(key => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (!isShellAsset(url)) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async cache => {
      const cached = await cache.match(event.request);

      const networkFetch = fetch(event.request)
        .then(response => {
          if (response.ok) {
            void cache.put(event.request, response.clone());
          }
          return response;
        })
        .catch(error => {
          if (cached) return cached;
          throw error;
        });

      if (cached) {
        void networkFetch.catch(() => undefined);
        return cached;
      }

      return networkFetch;
    }),
  );
});

/*
 * Hami messenger web push (ported from hami-front public/push-sw.js). The messenger subscribes on this
 * registration (scope /), so its pushes and notification clicks land here. Messenger paths in payloads are
 * its own router paths (/chats/12); on the site the messenger lives under /_ (/_/chats/12).
 */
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
