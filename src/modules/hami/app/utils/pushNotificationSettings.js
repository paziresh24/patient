import { ENV } from "../env";

async function getWebPushSubscription() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.pushManager) return null;
    return registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/**
 * @returns {Promise<{
 *   supported: boolean,
 *   permission: 'granted'|'denied'|'default'|'unsupported',
 *   enabled: boolean,
 *   platform: 'native'|'web'
 * }>}
 */
export async function getPushNotificationStatus() {
  const { isPushSupported } = await import("../push/webPush");
  if (!isPushSupported()) {
    return {
      supported: false,
      permission: "unsupported",
      enabled: false,
      platform: "web",
    };
  }

  const permission = Notification.permission;
  if (permission !== "granted") {
    return {
      supported: true,
      permission,
      enabled: false,
      platform: "web",
    };
  }

  if (!ENV.PROD) {
    return {
      supported: true,
      permission,
      enabled: true,
      platform: "web",
    };
  }

  const subscription = await getWebPushSubscription();
  return {
    supported: true,
    permission,
    enabled: !!subscription,
    platform: "web",
  };
}

export async function enablePushNotificationsFull() {
  const { enableWebPushNotifications } = await import("../push/webPush");
  return enableWebPushNotifications();
}

export async function disablePushNotificationsFull() {
  const { unsubscribeFromWebPush } = await import("../push/webPush");
  return unsubscribeFromWebPush();
}

export function isPushNotificationsSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}
