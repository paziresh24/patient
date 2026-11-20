/**
 * «تأییدشده» mark next to the council number (doctors and psychologists), fed by Tutu.
 *
 * Tutu answers `GET /v1/subjects/p24-owner-server/<owner_id>_<server_id>/credentials` with
 * `meta.credential_verification_level` (1–5) and `meta.credential_verification` counters.
 * The mark exists ONLY for a fully verified provider: level 5, or at least one verified claim and nothing pending.
 * Level 2 (all pending), 4 (some pending), 404 (no record) and every failure show NOTHING — never a «تأییدنشده» text.
 *
 * Off by default: the server flag PROFILE_CREDENTIAL_BADGE=1 turns it on (one env change, no deploy of code).
 */
export type TutuCredentialsResponse = {
  meta?: {
    credential_verification_level?: number | null;
    credential_verification?: {
      verified_claimed_count?: number | null;
      pending_claimed_count?: number | null;
      has_pending_claims?: boolean | null;
    } | null;
  } | null;
};

export const VERIFIED_LEVEL = 5;

export const isCredentialVerified = (body: TutuCredentialsResponse | null | undefined): boolean => {
  const meta = body?.meta;
  if (!meta) return false;
  if (meta.credential_verification_level === VERIFIED_LEVEL) return true;
  const cv = meta.credential_verification;
  if (!cv) return false;
  const verified = Number(cv.verified_claimed_count ?? 0);
  const pending = Number(cv.pending_claimed_count ?? 0);
  return verified >= 1 && pending === 0 && cv.has_pending_claims !== true;
};

export const isCredentialBadgeEnabled = (env: Record<string, string | undefined> = process.env): boolean => {
  const value = String(env.PROFILE_CREDENTIAL_BADGE ?? '')
    .trim()
    .toLowerCase();
  return value === '1' || value === 'true' || value === 'on';
};
