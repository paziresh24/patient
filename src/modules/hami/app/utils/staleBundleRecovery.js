import { ENV } from "../env";
/**
 * Recover when a deploy left the browser on a stale HTML/SW that points at
 * deleted hashed chunks (MIME "text/html" module errors).
 */

import { applyPwaUpdate, canApplyPwaUpdate } from "../pwa/pwaUpdate";
import { isChunkLoadError } from "./chunkLoadError";

const RELOAD_GUARD_KEY = "hami_stale_bundle_reload";

async function clearServiceWorkerAndCaches() {
  if (!("serviceWorker" in navigator)) return;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
  } catch {
    // ignore
  }
  try {
    if (typeof caches !== "undefined") {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // ignore
  }
}

async function tryActivateWaitingWorker() {
  if (!("serviceWorker" in navigator) || !canApplyPwaUpdate()) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.waiting) return false;
    return applyPwaUpdate();
  } catch {
    return false;
  }
}

export function clearStaleBundleReloadGuard() {
  try {
    sessionStorage.removeItem(RELOAD_GUARD_KEY);
  } catch {
    // ignore
  }
}

export function hasStaleBundleReloadGuard() {
  try {
    return Boolean(sessionStorage.getItem(RELOAD_GUARD_KEY));
  } catch {
    return false;
  }
}

export async function recoverFromStaleBundle(reason = "unknown") {
  try {
    if (sessionStorage.getItem(RELOAD_GUARD_KEY)) return false;
    sessionStorage.setItem(RELOAD_GUARD_KEY, reason);
  } catch {
    // sessionStorage may be unavailable; still attempt one recovery path
  }

  console.warn("[bundle] Stale frontend assets detected; recovering…", reason);

  // Prefer activating a waiting SW (prompt path) — it should reload the page.
  if (await tryActivateWaitingWorker()) {
    window.setTimeout(() => {
      // Fallback if SKIP_WAITING did not reload for some reason.
      clearServiceWorkerAndCaches().finally(() => {
        window.location.reload();
      });
    }, 3000);
    return true;
  }

  await clearServiceWorkerAndCaches();
  window.location.reload();
  return true;
}

function reasonFromRejection(reason) {
  if (!reason) return "";
  if (typeof reason === "string") return reason;
  return String(reason.message || reason);
}

export function initStaleBundleRecovery() {
  if (!ENV.PROD) return;

  window.addEventListener("vite:preloadError", (event) => {
    try {
      event.preventDefault();
    } catch {
      // ignore
    }
    recoverFromStaleBundle("vite:preloadError");
  });

  window.addEventListener(
    "error",
    (event) => {
      const target = event?.target;
      if (!target || target.tagName !== "SCRIPT") return;
      const src = String(target.src || "");
      if (!src.includes("/assets/")) return;
      recoverFromStaleBundle("script-error");
    },
    true
  );

  window.addEventListener("unhandledrejection", (event) => {
    const msg = reasonFromRejection(event?.reason);
    if (!isChunkLoadError(msg) && !isChunkLoadError(event?.reason)) return;
    try {
      event.preventDefault();
    } catch {
      // ignore
    }
    recoverFromStaleBundle("unhandledrejection");
  });
}
