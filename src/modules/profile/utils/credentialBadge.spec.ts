import { isCredentialBadgeEnabled, isCredentialVerified } from './credentialBadge';

const meta = (level: number | null, v: Partial<Record<string, unknown>> = {}) => ({
  meta: { credential_verification_level: level, credential_verification: v },
});

describe('isCredentialVerified (Tutu answer → badge yes/no)', () => {
  it('level 5 → verified', () => {
    expect(isCredentialVerified(meta(5, { verified_claimed_count: 1, pending_claimed_count: 0 }))).toBe(true);
  });

  it('level 5 even when the counters are missing', () => {
    expect(isCredentialVerified(meta(5))).toBe(true);
  });

  it('level 2 (all claims pending) → no badge', () => {
    expect(isCredentialVerified(meta(2, { claimed_count: 1, verified_claimed_count: 0, pending_claimed_count: 1 }))).toBe(false);
  });

  it('level 4 with a pending claim → no badge', () => {
    expect(
      isCredentialVerified(meta(4, { claimed_count: 3, verified_claimed_count: 2, pending_claimed_count: 1, has_pending_claims: true })),
    ).toBe(false);
  });

  it('a verified claim and nothing pending → verified even if the level is not 5', () => {
    expect(isCredentialVerified(meta(4, { verified_claimed_count: 2, pending_claimed_count: 0, has_pending_claims: false }))).toBe(true);
  });

  it('level 1/3, null, empty or garbage → no badge', () => {
    expect(isCredentialVerified(meta(1))).toBe(false);
    expect(isCredentialVerified(meta(3))).toBe(false);
    expect(isCredentialVerified(meta(null))).toBe(false);
    expect(isCredentialVerified({})).toBe(false);
    expect(isCredentialVerified(null)).toBe(false);
    expect(isCredentialVerified(undefined)).toBe(false);
  });
});

describe('isCredentialBadgeEnabled (env flag, off by default)', () => {
  it('off when unset or anything else', () => {
    expect(isCredentialBadgeEnabled({})).toBe(false);
    expect(isCredentialBadgeEnabled({ PROFILE_CREDENTIAL_BADGE: '0' })).toBe(false);
    expect(isCredentialBadgeEnabled({ PROFILE_CREDENTIAL_BADGE: 'yes' })).toBe(false);
  });
  it('on for 1 / true / on', () => {
    expect(isCredentialBadgeEnabled({ PROFILE_CREDENTIAL_BADGE: '1' })).toBe(true);
    expect(isCredentialBadgeEnabled({ PROFILE_CREDENTIAL_BADGE: 'true' })).toBe(true);
    expect(isCredentialBadgeEnabled({ PROFILE_CREDENTIAL_BADGE: 'on' })).toBe(true);
  });
});
