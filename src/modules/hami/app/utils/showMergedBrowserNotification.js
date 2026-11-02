import {
  buildTicketPushTag,
  formatMergedNotificationBody,
} from "./pushNotificationContent";

const NOTIFICATION_ACTION_OPEN = "open";

export function clearTicketPushNotifications(ticketId) {
  const tag = buildTicketPushTag(ticketId);
  if (typeof navigator === "undefined" || !navigator.serviceWorker) {
    return Promise.resolve();
  }

  return navigator.serviceWorker.ready
    .then((registration) => registration.getNotifications({ tag }))
    .then((notifications) => {
      notifications.forEach((notification) => notification.close());
    })
    .catch(() => {});
}

async function getMergedUnreadCount(registration, tag) {
  const existing = await registration.getNotifications({ tag });
  const prev = existing[0];
  return (prev?.data?.unreadCount ?? 0) + 1;
}

async function showViaServiceWorker(registration, payload) {
  const unreadCount = await getMergedUnreadCount(registration, payload.tag);
  const body = formatMergedNotificationBody({
    senderName: payload.senderName,
    preview: payload.body,
    ticketTitle: payload.ticketTitle,
    unreadCount,
  });

  await registration.showNotification(payload.title, {
    body,
    icon: payload.icon,
    badge: "/hami-logo.svg",
    tag: payload.tag,
    data: {
      url: payload.url,
      ticketId: payload.ticketId,
      unreadCount,
    },
    dir: "rtl",
    lang: "fa",
    renotify: false,
    timestamp: Date.now(),
    actions: [{ action: NOTIFICATION_ACTION_OPEN, title: "مشاهده" }],
  });
}

function showViaNotificationApi(payload, onClick) {
  const body = formatMergedNotificationBody({
    senderName: payload.senderName,
    preview: payload.body,
    ticketTitle: payload.ticketTitle,
    unreadCount: 1,
  });

  const notification = new Notification(payload.title, {
    body,
    icon: payload.icon,
    tag: payload.tag,
    dir: "rtl",
    lang: "fa",
    renotify: false,
  });

  notification.onclick = (event) => {
    if (event && typeof event.preventDefault === "function") {
      event.preventDefault();
    }
    try {
      if (typeof window !== "undefined" && typeof window.focus === "function") {
        window.focus();
      }
    } catch {
      // ignore
    }
    if (typeof onClick === "function") {
      onClick();
    }
    try {
      notification.close();
    } catch {
      // ignore
    }
  };
}

/**
 * Show a browser notification with per-conversation merge when SW is available.
 */
export async function showMergedBrowserNotification(payload, { onClick } = {}) {
  if (!payload?.tag) return;

  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    try {
      const registration = await navigator.serviceWorker.ready;
      if (registration?.showNotification && typeof registration.getNotifications === "function") {
        await showViaServiceWorker(registration, payload);
        return;
      }
    } catch {
      // fall through to Notification API
    }
  }

  if (typeof Notification === "undefined" || Notification.permission !== "granted") {
    return;
  }

  try {
    showViaNotificationApi(payload, onClick);
  } catch {
    // ignore
  }
}
