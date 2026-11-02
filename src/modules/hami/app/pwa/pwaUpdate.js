// The messenger no longer ships its own service worker: it runs inside the site, which has its own.
// The update API stays so the callers (stale-bundle recovery, update banner) keep working untouched.
export function isPwaUpdateAvailable() {
  return false;
}

export function subscribePwaUpdate() {
  return () => {};
}

export function applyPwaUpdate() {}

export function canApplyPwaUpdate() {
  return false;
}

export function initPwaServiceWorker() {}
