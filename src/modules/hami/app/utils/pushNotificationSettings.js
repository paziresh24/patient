import { ENV } from "../env";
import { apiFetch } from "../api/client";

const NATIVE_PUSH_OPT_OUT_KEY = "hami_native_push_opt_out";

function isCapacitorNative() {
  return !!(typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.());
}

function isNativePushOptedOut() {
  try {
    return localStorage.getItem(NATIVE_PUSH_OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

function setNativePushOptedOut(optedOut) {
  try {
    if (optedOut) {
      localStorage.setItem(NATIVE_PUSH_OPT_OUT_KEY, "1");
    } else {
      localStorage.removeItem(NATIVE_PUSH_OPT_OUT_KEY);
    }
  } catch {
    // ignore
  }
}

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
  if (isCapacitorNative()) {
    const { checkNativeNotificationPermission } = await import("../notifications/nativeNotifications");
    const permission = await checkNativeNotificationPermission();
    const supported = permission !== "unsupported";
    const optedOut = isNativePushOptedOut();
    return {
      supported,
      permission: supported ? permission : "unsupported",
      enabled: permission === "granted" && !optedOut,
      platform: "native",
    };
  }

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
  if (isCapacitorNative()) {
    setNativePushOptedOut(false);
    const { canUseNativeFcmPush, enableNativeFcmPush } = await import("../push/nativePush");
    if (canUseNativeFcmPush()) {
      return enableNativeFcmPush();
    }
    const { requestNativeNotificationPermission } = await import("../notifications/nativeNotifications");
    const granted = await requestNativeNotificationPermission();
    return granted ? "granted" : "denied";
  }

  const { enableWebPushNotifications } = await import("../push/webPush");
  return enableWebPushNotifications();
}

export async function disablePushNotificationsFull() {
  if (isCapacitorNative()) {
    setNativePushOptedOut(true);
    const { canUseNativeFcmPush } = await import("../push/nativePush");
    if (canUseNativeFcmPush()) {
      await apiFetch("/push/native/token", {
        method: "DELETE",
        body: JSON.stringify({}),
      }).catch(() => {});
    }
    return { status: "unsubscribed" };
  }

  const { unsubscribeFromWebPush } = await import("../push/webPush");
  return unsubscribeFromWebPush();
}

export function isPushNotificationsSupported() {
  if (isCapacitorNative()) return true;
  return typeof window !== "undefined" && "Notification" in window;
}
