/**
 * Schedules work after the browser is idle (or next tick) so critical requests (e.g. tickets) run first.
 */
export function deferNonCriticalWork(callback) {
  if (typeof window === "undefined") {
    callback();
    return;
  }
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => callback(), { timeout: 2000 });
  } else {
    window.setTimeout(callback, 0);
  }
}
