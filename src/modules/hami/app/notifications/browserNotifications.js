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
 * فعال‌سازی Web Push (service worker).
 * @returns {Promise<"granted"|"denied"|"unsupported"|"unavailable"|"failed"|string>}
 */
export async function enablePushNotifications() {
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
  const plainTitle = stripHtml(title || ticketTitle) || "پیام جدید";
  const plainBody = stripHtml(body);
  const plainSenderName = senderName ? stripHtml(senderName) : null;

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
