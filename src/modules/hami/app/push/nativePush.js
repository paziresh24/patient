import { ENV } from "../env";
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { LocalNotifications } from '@capacitor/local-notifications';
import { App } from '@capacitor/app';
import { apiFetch, isApiSuccessResponse } from "../api/client";

let listenersReady = false;
let removeRegListener = null;
let removeErrListener = null;
let registerInFlight = null;
let tokenWaiters = [];
const PREFIX = "[HAMI_PUSH]";

function pushLog(message, meta) {
  if (meta !== undefined) {
    console.log(`${PREFIX} ${message}`, meta);
    return;
  }
  console.log(`${PREFIX} ${message}`);
}

function pushWarn(message, meta) {
  if (meta !== undefined) {
    console.warn(`${PREFIX} ${message}`, meta);
    return;
  }
  console.warn(`${PREFIX} ${message}`);
}

export function isCapacitorNative() {
  return Capacitor.isNativePlatform();
}

export function isNativeFcmConfigured() {
  return ENV.VITE_NATIVE_FCM_CONFIGURED === "true";
}

export function canUseNativeFcmPush() {
  return isCapacitorNative() && isNativeFcmConfigured();
}

function getNativePlatform() {
  if (!isCapacitorNative()) return "web";
  return Capacitor.getPlatform() === "ios" ? "ios" : "android";
}

async function checkLocalDisplayPermission() {
  try {
    return await LocalNotifications.checkPermissions();
  } catch (error) {
    pushWarn("checkLocalDisplayPermission failed", error?.message || error);
    return null;
  }
}

function extractToken(event) {
  if (!event) return "";
  if (typeof event === "string") return event.trim();
  return String(event.value || "").trim();
}

function rejectTokenWaiters(error) {
  pushWarn("Reject token waiters", error?.message || error);
  const waiters = tokenWaiters.splice(0);
  waiters.forEach((w) => {
    clearTimeout(w.timeoutId);
    w.reject(error);
  });
}

function resolveTokenWaiters(token) {
  pushLog("Registration token received");
  const waiters = tokenWaiters.splice(0);
  waiters.forEach((w) => {
    clearTimeout(w.timeoutId);
    w.resolve(token);
  });
}

function waitForRegistrationToken(timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      tokenWaiters = tokenWaiters.filter((w) => w.timeoutId !== timeoutId);
      reject(new Error("fcm_token_timeout"));
    }, timeoutMs);
    tokenWaiters.push({ resolve, reject, timeoutId });
  });
}

async function registerTokenOnBackend(token) {
  if (!token) return false;
  let appVersion = null;
  
  try {
    const info = await App.getInfo();
    appVersion = info?.version || null;
  } catch {
    // non-fatal
  }

  const res = await apiFetch("/push/native/token", {
    method: "POST",
    body: JSON.stringify({ token, platform: getNativePlatform(), appVersion, deviceId: null }),
  });
  
  const data = await res.json().catch(() => null);
  const ok = isApiSuccessResponse(res, data);
  
  if (!ok) {
    pushWarn("Token backend registration failed", { status: res.status });
  }
  return ok;
}

async function ensurePushListeners() {
  if (listenersReady) return;
  pushLog("Attaching push listeners");

  removeRegListener = await PushNotifications.addListener("registration", (event) => {
    const token = extractToken(event);
    if (!token) return;
    pushLog("Registration event received");
    resolveTokenWaiters(token);
  });

  removeErrListener = await PushNotifications.addListener("registrationError", (error) => {
    pushWarn("Registration error", error);
    rejectTokenWaiters(new Error(error?.error || "registration_error"));
  });

  listenersReady = true;
}

async function isDisplayNotificationGranted() {
  const platform = getNativePlatform();
  const local = await checkLocalDisplayPermission();
  
  if (local?.display === "granted") return true;
  if (local?.display === "denied") return false;

  if (platform === "android") return false;

  if (platform === "ios") {
    try {
      const push = await PushNotifications.checkPermissions();
      return push.receive === "granted";
    } catch {
      return false;
    }
  }

  return false;
}

export async function requestNativeNotificationPermission() {
  const platform = getNativePlatform();

  if (platform === "ios") {
    try {
      const push = await PushNotifications.requestPermissions();
      if (push.receive === "granted") return true;
    } catch {
      // ignore
    }
  }

  try {
    const local = await LocalNotifications.requestPermissions();
    return local.display === "granted";
  } catch {
    return false;
  }
}

async function isDisplayNotificationDenied() {
  const local = await checkLocalDisplayPermission();
  if (local?.display === "denied") return true;

  if (getNativePlatform() === "ios") {
    try {
      const push = await PushNotifications.checkPermissions();
      return push.receive === "denied";
    } catch {
      // ignore
    }
  }

  return false;
}

async function registerFcmWithBackend() {
  if (registerInFlight) return registerInFlight;

  registerInFlight = (async () => {
    pushLog("FCM register flow started");
    await ensurePushListeners();
    const tokenPromise = waitForRegistrationToken();

    pushLog("Calling PushNotifications.register()");
    await PushNotifications.register();

    let token;
    try {
      token = await tokenPromise;
    } catch {
      pushWarn("Token wait failed (timeout or registrationError)");
      return false;
    }

    const saved = await registerTokenOnBackend(token);
    pushLog("FCM register flow finished", { saved });
    return saved;
  })().finally(() => {
    registerInFlight = null;
  });

  return registerInFlight;
}

export async function syncNativeFcmIfPermitted() {
  if (!canUseNativeFcmPush()) {
    console.warn(`${PREFIX} syncNativeFcmIfPermitted skipped: canUseNativeFcmPush=false`);
    return false;
  }
  if (!(await isDisplayNotificationGranted())) {
    console.warn(`${PREFIX} syncNativeFcmIfPermitted skipped: permission not granted`);
    return false;
  }
  try {
    return await registerFcmWithBackend();
  } catch {
    return false;
  }
}

export async function promptNativePushAfterLogin() {
  if (!isCapacitorNative()) {
    console.warn(`${PREFIX} promptNativePushAfterLogin: not native, skipped`);
    return "unsupported";
  }

  if (await isDisplayNotificationGranted()) {
    if (canUseNativeFcmPush()) {
      try {
        await registerFcmWithBackend();
      } catch {
        pushWarn("registerFcmWithBackend() failed during granted branch");
      }
    } else {
      console.warn(`${PREFIX} promptNativePushAfterLogin: permission granted but FCM not configured`);
    }
    return "granted";
  }

  const wasDenied = await isDisplayNotificationDenied();
  const granted = await requestNativeNotificationPermission();
  
  if (!granted) {
    console.warn(`${PREFIX} promptNativePushAfterLogin: permission denied`);
    return wasDenied ? "denied" : "failed";
  }

  if (canUseNativeFcmPush()) {
    try {
      const saved = await registerFcmWithBackend();
      return saved ? "granted" : "failed";
    } catch {
      return "failed";
    }
  } else {
    console.warn(`${PREFIX} promptNativePushAfterLogin: permission granted but FCM not configured`);
  }

  return "granted";
}

export async function enableNativeFcmPush() {
  if (!canUseNativeFcmPush()) {
    console.warn(`${PREFIX} enableNativeFcmPush: FCM not configured`);
    return "unavailable";
  }

  const granted = await requestNativeNotificationPermission();
  if (!granted) return "denied";

  try {
    const saved = await registerFcmWithBackend();
    return saved ? "granted" : "failed";
  } catch {
    return "failed";
  }
}

export function teardownNativeFcmListeners() {
  if (removeRegListener?.remove) removeRegListener.remove();
  if (removeErrListener?.remove) removeErrListener.remove();
  removeRegListener = null;
  removeErrListener = null;
  listenersReady = false;
  rejectTokenWaiters(new Error("teardown"));
}