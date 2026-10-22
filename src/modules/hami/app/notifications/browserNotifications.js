import { stripHtml } from "../utils/stripHtml";
import { buildInAppNotificationPayload } from "../utils/pushNotificationContent";
import { showMergedBrowserNotification } from "../utils/showMergedBrowserNotification";

let userEnabled = true;

export function setUserNotificationsEnabled(enabled) {
  userEnabled = !!enabled;
}

export function isNotificationSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

export async function ensureNotificationPermission() {
  if (!isNotificationSupported()) return "unsupported";

  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";

  const result = await Notification.requestPermission();
  return result;
}

/**
 * فعال‌سازی Push (native یا Web Push) — در native از Capacitor، در web از service worker.
 * @returns {Promise<"granted"|"denied"|"unsupported"|"unavailable"|"failed"|string>}
 */
export async function enablePushNotifications() {
  const { isNativeNotificationSupported, requestNativeNotificationPermission } = await import("./nativeNotifications");
  if (isNativeNotificationSupported()) {
    return requestNativeNotificationPermission();
  }
  const { enableWebPushNotifications } = await import("../push/webPush");
  return enableWebPushNotifications();
}

export async function showBrowserNotification({
  title,
  body,
  senderName = null,
  ticketTitle = null,
  icon,
  tag,
  url,
  ticketId,
  onClick,
}) {
  const { isNativeNotificationSupported, showNativeNotification } = await import("./nativeNotifications");
  const plainTitle = stripHtml(title || ticketTitle) || "پیام جدید";
  const plainBody = stripHtml(body);
  const plainSenderName = senderName ? stripHtml(senderName) : null;

  if (isNativeNotificationSupported()) {
    const { formatMergedNotificationBody } = await import("../utils/pushNotificationContent");
    const nativeBody = formatMergedNotificationBody({
      senderName: plainSenderName,
      preview: plainBody,
      unreadCount: 1,
    });
    await showNativeNotification({ title: plainTitle, body: nativeBody });
    return;
  }

  if (!isNotificationSupported()) return;
  if (!userEnabled) return;
  if (Notification.permission !== "granted") return;

  let iconUrl = icon;
  if (iconUrl) {
    try {
      const { composeNotificationIcon } = await import("./composeNotificationIcon");
      iconUrl = await composeNotificationIcon(iconUrl);
    } catch {
      // keep original icon
    }
  }

  const payload = buildInAppNotificationPayload({
    ticketId: ticketId ?? (tag ? tag.replace(/^hami-ticket-/, "") : null),
    title: plainTitle,
    body: plainBody || "پیام جدید",
    senderName: plainSenderName,
    ticketTitle,
    icon: iconUrl,
    url,
  });

  await showMergedBrowserNotification(payload, { onClick });
}
