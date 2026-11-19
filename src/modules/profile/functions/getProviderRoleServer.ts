import axios from 'axios';
import { createBoundedCache } from './boundedCache';
import {
  isPlainCouncilNumber,
  toVerifiedRole,
  type ProfileRoleResponse,
  type VerifiedProviderRole,
} from '@/modules/profile/utils/providerRolePreview';

/**
 * «Is this profile a registry-verified nurse?», asked by the SERVER once per profile (owner 2026-11-19: «یک بار باشه»),
 * so the badge is in the page HTML instead of popping in 2–3 s later from every visitor's browser.
 *
 * Same rule as before (Mohr decides): plain council number + exact name in Mohr's Nursing Council copy.
 * - Per-pod cache 24 h for every definite answer (nurse AND not-a-nurse); 2 min for failures (5xx, 429, timeout),
 *   so a down or rate-limited Mohr is not waited on by every request.
 * - Hard wait PROVIDER_ROLE_TIMEOUT_MS; a timed-out call still fills the cache in the background.
 * - `resolved: false` = «unknown» (timeout/failure): the page then asks from the browser exactly as before, so the
 *   worst case is today's behaviour, never a wrong badge.
 */
export const PROVIDER_ROLE_URL = 'https://mohr.paziresh24.com/api/v1/nurses/profile-role';
export const PROVIDER_ROLE_TIMEOUT_MS = 400;

export type ProviderRoleSsr = { resolved: boolean; role: VerifiedProviderRole | null };

// Value wrapper: `{ role: null }` is a definite «not a nurse» (cached 24 h); a bare null is a failure (2 min).
type Cached = { role: VerifiedProviderRole | null };
const cache = createBoundedCache<Cached>({
  ttlMs: 24 * 60 * 60 * 1000,
  failTtlMs: 2 * 60 * 1000,
  staleMs: 24 * 60 * 60 * 1000,
  maxEntries: 50000,
  emptyIsAnswer: true,
});
export const __clearProviderRoleCache = () => cache.clear();

type Fetch = (code: string, firstName: string, lastName: string) => Promise<ProfileRoleResponse>;
const defaultFetch: Fetch = async (code, firstName, lastName) => {
  const { data } = await axios.get<ProfileRoleResponse>(PROVIDER_ROLE_URL, {
    params: { membership_code: code, first_name: firstName, last_name: lastName },
    timeout: 3000,
    headers: { Origin: 'https://www.paziresh24.com' },
  });
  return data;
};

export const getProviderRoleServer = async (
  params: { code?: string | null; firstName?: string | null; lastName?: string | null },
  deps: { fetch?: Fetch; timeoutMs?: number } = {},
): Promise<ProviderRoleSsr> => {
  const code = String(params.code ?? '').trim();
  const firstName = String(params.firstName ?? '').trim();
  const lastName = String(params.lastName ?? '').trim();
  // No plain number or no name → never a nurse badge, and nothing to ask.
  if (!isPlainCouncilNumber(code) || !firstName || !lastName) return { resolved: true, role: null };
  const fetch = deps.fetch ?? defaultFetch;
  const value = await cache.get(
    `${code}|${firstName}|${lastName}`,
    async () => ({ role: toVerifiedRole(await fetch(code, firstName, lastName)) }),
    deps.timeoutMs ?? PROVIDER_ROLE_TIMEOUT_MS,
  );
  return value ? { resolved: true, role: value.role } : { resolved: false, role: null };
};
