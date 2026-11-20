import type { NextApiRequest, NextApiResponse } from 'next';
import { getCredentialVerificationServer } from '@/modules/profile/functions/getCredentialVerificationServer';
import { isCredentialBadgeEnabled } from '@/modules/profile/utils/credentialBadge';

/**
 * «تأییدشده» next to the council number — asked by the BROWSER after the page is up (never in SSR: the profile HTML is
 * CDN-cached and must not wait on, or contain, anything about this).
 *
 * `GET /credential-badge/?owner_id=<uuid>&server_id=<n>` → `{ verified: boolean }`. Reads Tutu server-side (no CORS there)
 * through the per-pod cache of getCredentialVerificationServer. Level 5 → true; level 2/4, 404, bad ids, timeout, error,
 * flag off → false. Always HTTP 200: a failure just means «no badge».
 * Flag: env PROFILE_CREDENTIAL_BADGE (off by default). The ids are validated so this route is not a way to reach other Tutu paths.
 */
const OWNER_RE = /^[0-9a-zA-Z-]{1,64}$/;
const SERVER_RE = /^[0-9]{1,4}$/;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ verified: false });
  }
  const one = (v: unknown) => String(Array.isArray(v) ? v[0] : v ?? '').trim();
  const ownerId = one(req.query.owner_id);
  const serverId = one(req.query.server_id);
  if (!isCredentialBadgeEnabled() || !OWNER_RE.test(ownerId) || !SERVER_RE.test(serverId)) {
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60');
    return res.status(200).json({ verified: false });
  }
  try {
    const { verified } = await getCredentialVerificationServer({ ownerId, serverId });
    // Short shared cache (CDN + browser): a verified answer a few minutes, anything else one minute.
    res.setHeader('Cache-Control', verified ? 'public, max-age=300, s-maxage=600' : 'public, max-age=60, s-maxage=60');
    return res.status(200).json({ verified });
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ verified: false });
  }
}
