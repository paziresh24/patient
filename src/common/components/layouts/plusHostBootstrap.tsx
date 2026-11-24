import { ensurePlusHostReady } from '../../../lib/plus/plusClient';
import { useEffect } from "react";

/**
 * Boots Plus on every Patient page as early as possible so Nelson iframes
 * get plus:host-ready before the first upgrade click (avoids child+parent double sheets).
 *
 * "As early as possible" = the first idle moment after hydration, or the user's first touch/key,
 * whichever comes first — never inside hydration itself. Started from a plain mount effect, the SDK
 * download, its init and its three catalog requests competed with the page's own first render on
 * every page (mid-range phone: during the ~10s the home page was busy). The first pointerdown starts
 * it at once, so it is still ready before any upgrade click lands. docs/performance.md §۳.۲۳
 */
const PlusHostBootstrap = () => {
  useEffect(() => {
    let started = false;
    let idleId: number | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const events = ["pointerdown", "keydown", "touchstart"] as const;
    const cleanup = () => {
      if (idleId !== undefined && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
      if (timeoutId) clearTimeout(timeoutId);
      events.forEach(type => window.removeEventListener(type, start, true));
    };
    function start() {
      if (started) return;
      started = true;
      cleanup();
      void ensurePlusHostReady().catch(() => {
        /* non-fatal: iframe falls back to local sheet */
      });
    }
    events.forEach(type => window.addEventListener(type, start, { capture: true, passive: true }));
    if (typeof window.requestIdleCallback === "function") idleId = window.requestIdleCallback(start, { timeout: 3000 });
    else timeoutId = setTimeout(start, 1500);
    return cleanup;
  }, []);

  return null;
};

export default PlusHostBootstrap;
