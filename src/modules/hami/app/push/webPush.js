import { ENV } from "../env";
import { apiFetch } from "../api/client";
import { isNewApp } from "@/common/utils/newAppShell";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported() {
  return (
    typeof window !== "undefined" &&
    // the new Android app has native notifications: no web push there
    !isNewApp() &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

async function fetchVapidPublicKey() {
  const res = await apiFetch("/push/vapid-public-key");
  if (res.status === 503) return null;
  if (!res.ok) return null;

  const json = await res.json().catch(() => null);
  return json?.data?.publicKey || null;
}

async function getReadyRegistration() {
  if (!ENV.PROD) return null;
  if (!("serviceWorker" in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

export async function subscribeToWebPush() {
  if (!isPushSupported()) return { status: "unsupported" };
  if (Notification.permission !== "granted") return { status: "permission_denied" };

  const registration = await getReadyRegistration();
  if (!registration?.pushManager) return { status: "no_service_worker" };

  const publicKey = await fetchVapidPublicKey();
  if (!publicKey) return { status: "unavailable" };

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const res = await apiFetch("/push/subscribe", {
    method: "POST",
    body: JSON.stringify({ subscription: subscription.toJSON() }),
  });

  if (!res.ok) {
    return { status: "register_failed" };
  }

  return { status: "subscribed", subscription };
}

/**
 * New app only: a web push subscription left from before (the old doctor worker) would show a second, browser-made
 * notification next to the native one. Drop it here and on the server, once per page load.
 */
export async function dropWebPushInNewApp() {
  if (typeof window === "undefined" || !isNewApp() || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
  const registration = await navigator.serviceWorker.getRegistration().catch(() => null);
  const subscription = await registration?.pushManager?.getSubscription().catch(() => null);
  if (!subscription) return;
  await apiFetch("/push/subscribe", { method: "DELETE", body: JSON.stringify({ endpoint: subscription.endpoint }) }).catch(() => {});
  await subscription.unsubscribe().catch(() => {});
}

export async function unsubscribeFromWebPush() {
  if (!isPushSupported()) return { status: "unsupported" };

  const registration = await getReadyRegistration();
  if (!registration?.pushManager) return { status: "no_service_worker" };

  const subscription = await registration.pushManager.getSubscription();
  if (subscription) {
    const endpoint = subscription.endpoint;
    await apiFetch("/push/subscribe", {
      method: "DELETE",
      body: JSON.stringify({ endpoint }),
    }).catch(() => {});
    await subscription.unsubscribe().catch(() => {});
  } else {
    await apiFetch("/push/subscribe", {
      method: "DELETE",
      body: JSON.stringify({}),
    }).catch(() => {});
  }

  return { status: "unsubscribed" };
}

/**
 * Request notification permission and register Web Push subscription.
 * Must be called from a user gesture when permission is still "default".
 */
export async function enableWebPushNotifications() {
  if (!isPushSupported()) return "unsupported";

  if (Notification.permission === "denied") return "denied";
  if (Notification.permission === "default") {
    const result = await Notification.requestPermission();
    if (result !== "granted") return result;
  }

  if (!ENV.PROD) {
    return "granted";
  }

  const subscribeResult = await subscribeToWebPush();
  if (subscribeResult.status === "subscribed") return "granted";
  if (subscribeResult.status === "unavailable") return "unavailable";
  return "failed";
}
