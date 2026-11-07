import { useEffect, useState } from 'react';

const PROBE_URL = '/favicon.ico';
const PROBE_INTERVAL_MS = 30 * 1000;
const PROBE_TIMEOUT_MS = 5 * 1000;

/**
 * True when a tiny same-origin request really reaches the server. navigator.onLine is only a hint:
 * it lies both ways (captive Wi-Fi says online; Chrome on Android can stay stuck on offline after a VPN
 * is toggled while the network works — the reason the old useNetworkStatus toast probed too).
 */
export const probeConnection = async (): Promise<boolean> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    await fetch(`${PROBE_URL}?_=${Date.now()}`, { method: 'HEAD', cache: 'no-store', signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Whether the device can reach the site. Starts as online (so SSR and the first paint never flash the banner)
 * and follows a real probe, re-run on the browser's online/offline events, on focus and every 30 s.
 */
export const useOnlineStatus = () => {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      const reachable = await probeConnection();
      if (!cancelled) setOnline(reachable);
    };

    void check();
    const interval = window.setInterval(check, PROBE_INTERVAL_MS);
    window.addEventListener('offline', check);
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('offline', check);
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  return online;
};
