import { useEffect, useRef } from 'react';
import { useKeepAliveActive } from '@/common/hooks/useKeepAliveShown';

export const SEARCH_AUTO_RETRY_DELAY_MS = 3000;

/**
 * One automatic retry of a failed search page, a few seconds after it showed the error state.
 * - A full reload (not router.replace): a client navigation gets no SSR, so it would skip the
 *   server's degraded/503 check and could show the empty list again.
 * - Only while the page is active: a kept-alive search page stays mounted when the user leaves it,
 *   so the timer is cleared on hide (and starts again on Back, as a remount would).
 * - Once only (ref), so a persistent outage never loops; the Retry button stays for the rest.
 */
export const useSearchAutoRetry = (enabled: boolean, reload: () => void = () => window.location.reload()) => {
  const active = useKeepAliveActive();
  const done = useRef(false);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    if (!enabled || !active || done.current) return;
    const timer = setTimeout(() => {
      done.current = true;
      reloadRef.current();
    }, SEARCH_AUTO_RETRY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [enabled, active]);
};
