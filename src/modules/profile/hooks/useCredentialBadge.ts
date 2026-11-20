import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

/** Same-origin public path (next.config rewrites it to /api/credential-badge; www's /api/* goes to the old backend). */
export const CREDENTIAL_BADGE_URL = '/credential-badge/';
const IDLE_FALLBACK_MS = 1500;

/**
 * «Is this provider's credential fully verified?» — asked from the browser AFTER hydrate, when the browser is idle,
 * so nothing about it is in (or slows) the CDN-cached HTML. Any doubt, error or timeout → false → the page shows only
 * the council number, exactly as before. `skip` (registry nurse: her source is Mohr, not Tutu) → no request at all.
 */
export const useCredentialBadge = (params: {
  ownerId?: string | number | null;
  serverId?: string | number | null;
  skip?: boolean;
}): boolean => {
  const ownerId = String(params.ownerId ?? '').trim();
  const serverId = String(params.serverId ?? '').trim();
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const w = window as any;
    if (typeof w.requestIdleCallback === 'function') {
      const handle = w.requestIdleCallback(() => setIdle(true), { timeout: IDLE_FALLBACK_MS });
      return () => w.cancelIdleCallback?.(handle);
    }
    const timer = setTimeout(() => setIdle(true), IDLE_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, []);
  const enabled = idle && !params.skip && !!ownerId && !!serverId;
  const { data } = useQuery(
    ['credential-badge', ownerId, serverId],
    () =>
      axios
        .get<{ verified?: boolean }>(CREDENTIAL_BADGE_URL, { params: { owner_id: ownerId, server_id: serverId }, timeout: 4000 })
        .then(r => r.data?.verified === true),
    { enabled, staleTime: 10 * 60 * 1000, retry: 0, refetchOnWindowFocus: false },
  );
  return enabled && data === true;
};
