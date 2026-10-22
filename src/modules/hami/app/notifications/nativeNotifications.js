import { LocalNotifications } from "@capacitor/local-notifications";
import { stripHtml } from "../utils/stripHtml";

let notifIdCounter = 1;

function isCapacitorNative() {
  return !!(window.Capacitor?.isNativePlatform());
}

export function isNativeNotificationSupported() {
  return isCapacitorNative();
}

export async function requestNativeNotificationPermission() {
  if (!isCapacitorNative()) return "unsupported";
  try {
    const perm = await LocalNotifications.requestPermissions();
    return perm.display === "granted" ? "granted" : "denied";
  } catch {
    return "unsupported";
  }
}

export async function checkNativeNotificationPermission() {
  if (!isCapacitorNative()) return "unsupported";
  try {
    const perm = await LocalNotifications.checkPermissions();
    return perm.display === "granted" ? "granted" : perm.display;
  } catch {
    return "unsupported";
  }
}

export async function showNativeNotification({ title, body, id, onClick }) {
  if (!isCapacitorNative()) return;

  const plainTitle = stripHtml(title);
  const plainBody = stripHtml(body);
  if (!plainTitle && !plainBody) return;

  const notificationId = id || (notifIdCounter++);

  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          title: plainTitle,
          body: plainBody,
          id: notificationId,
          schedule: { at: new Date() },
          iconColor: "#3861fb",
        },
      ],
    });
  } catch {
    // fallback silently
  }
}
