import { useEffect, useRef } from "react";

/**
 * Support has no live connection, so the screens ask again every few seconds — only while the page is
 * on screen, and at once when it comes back from the background. Hami pages never poll (enabled=false).
 */
export function useSupportPolling(callback, intervalMs, enabled) {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    if (!enabled || typeof document === "undefined") return undefined;
    let timer = null;
    const tick = () => {
      if (document.visibilityState === "visible") callbackRef.current?.();
    };
    const start = () => {
      if (timer == null) timer = window.setInterval(tick, intervalMs);
    };
    const stop = () => {
      if (timer != null) {
        window.clearInterval(timer);
        timer = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        tick();
        start();
      } else {
        stop();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    if (document.visibilityState === "visible") start();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [enabled, intervalMs]);
}
