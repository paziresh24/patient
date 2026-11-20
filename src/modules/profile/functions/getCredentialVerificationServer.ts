import axios from 'axios';
import { createBoundedCache } from './boundedCache';
import { isCredentialVerified, type TutuCredentialsResponse } from '@/modules/profile/utils/credentialBadge';

/**
 * «Is this provider's credential fully verified?», asked by OUR API route /api/credential-badge (Tutu has no CORS,
 * ~0.4–0.5 s cold). Never called from SSR: the profile HTML is CDN-cached and must not wait on it.
 *
 * Same shape as getProviderRoleServer:
 * - Per-pod cache: a verified answer 6 h (and served stale up to 24 h while one background call refreshes it);
 *   «not verified» / 404 / failure 5 min, so a pending claim that turns verified shows up soon and a down Tutu
 *   is not waited on by every request. A REJECTED call (5xx, network) keeps serving an older verified answer.
 * - Hard wait CREDENTIAL_TIMEOUT_MS (the browser is already past first paint); a timed-out call still fills the cache in
 *   the background, so the NEXT request gets the badge. Unknown → no badge (never a wrong badge).
 */
export const TUTU_CREDENTIALS_BASE = 'https://tutu.paziresh24.com/v1/subjects/p24-owner-server';
export const CREDENTIAL_TIMEOUT_MS = 1500;

export type CredentialBadgeSsr = { verified: boolean };

// Only the positive answer is stored as a value; null (not verified / 404) uses the short failure TTL.
type Cached = { verified: true };
const cache = createBoundedCache<Cached>({
  ttlMs: 6 * 60 * 60 * 1000,
  failTtlMs: 5 * 60 * 1000,
  staleMs: 24 * 60 * 60 * 1000,
  maxEntries: 50000,
  emptyIsAnswer: true,
});
export const __clearCredentialVerificationCache = () => cache.clear();

/** Resolves the body, or null for a definite «no record» (404). Anything else (5xx, timeout) rejects. */
type Fetch = (subjectId: string) => Promise<TutuCredentialsResponse | null>;
const defaultFetch: Fetch = async subjectId => {
  const response = await axios.get<TutuCredentialsResponse>(`${TUTU_CREDENTIALS_BASE}/${encodeURIComponent(subjectId)}/credentials`, {
    timeout: 3000,
    headers: { Accept: 'application/json' },
    validateStatus: status => status === 200 || status === 404,
  });
  return response.status === 404 ? null : response.data;
};

export const getCredentialVerificationServer = async (
  params: { ownerId?: string | number | null; serverId?: string | number | null },
  deps: { fetch?: Fetch; timeoutMs?: number } = {},
): Promise<CredentialBadgeSsr> => {
  const ownerId = String(params.ownerId ?? '').trim();
  const serverId = String(params.serverId ?? '').trim();
  if (!ownerId || !serverId) return { verified: false };
  const subjectId = `${ownerId}_${serverId}`;
  const fetch = deps.fetch ?? defaultFetch;
  try {
    const value = await cache.get(
      subjectId,
      async () => (isCredentialVerified(await fetch(subjectId)) ? { verified: true as const } : null),
      deps.timeoutMs ?? CREDENTIAL_TIMEOUT_MS,
    );
    return { verified: value?.verified === true };
  } catch {
    return { verified: false };
  }
};
