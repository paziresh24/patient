import { __clearCredentialVerificationCache, getCredentialVerificationServer } from './getCredentialVerificationServer';

const verified = { meta: { credential_verification_level: 5 } };
const pending = { meta: { credential_verification_level: 2 } };
const ids = { ownerId: '978a5026-72a3-49fd-9d46-01a70d5a643d', serverId: 1 };
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describe('getCredentialVerificationServer', () => {
  beforeEach(() => __clearCredentialVerificationCache());

  it('verified doctor → verified: true, asked with owner_server', async () => {
    const fetch = jest.fn().mockResolvedValue(verified);
    await expect(getCredentialVerificationServer(ids, { fetch })).resolves.toEqual({ verified: true });
    expect(fetch).toHaveBeenCalledWith('978a5026-72a3-49fd-9d46-01a70d5a643d_1');
  });

  it('pending (level 2) → no badge', async () => {
    const fetch = jest.fn().mockResolvedValue(pending);
    await expect(getCredentialVerificationServer(ids, { fetch })).resolves.toEqual({ verified: false });
  });

  it('Tutu 404 (no record) → no badge, no throw', async () => {
    const fetch = jest.fn().mockResolvedValue(null);
    await expect(getCredentialVerificationServer(ids, { fetch })).resolves.toEqual({ verified: false });
  });

  it('missing owner or server id → no badge and Tutu is not called', async () => {
    const fetch = jest.fn();
    await expect(getCredentialVerificationServer({ ownerId: '', serverId: 1 }, { fetch })).resolves.toEqual({ verified: false });
    await expect(getCredentialVerificationServer({ ownerId: 'x', serverId: null }, { fetch })).resolves.toEqual({ verified: false });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('a verified answer is cached: the second request does not call Tutu', async () => {
    const fetch = jest.fn().mockResolvedValue(verified);
    await getCredentialVerificationServer(ids, { fetch });
    await getCredentialVerificationServer(ids, { fetch });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('a failure (Tutu 5xx / network) → no badge, never throws', async () => {
    const fetch = jest.fn().mockRejectedValue(new Error('boom'));
    await expect(getCredentialVerificationServer(ids, { fetch })).resolves.toEqual({ verified: false });
  });

  it('slow Tutu: the page is not held past the soft timeout, and the late answer fills the cache for the next request', async () => {
    const fetch = jest.fn().mockImplementation(() => sleep(80).then(() => verified));
    const started = Date.now();
    await expect(getCredentialVerificationServer(ids, { fetch, timeoutMs: 10 })).resolves.toEqual({ verified: false });
    expect(Date.now() - started).toBeLessThan(70);
    await sleep(120);
    await expect(getCredentialVerificationServer(ids, { fetch, timeoutMs: 10 })).resolves.toEqual({ verified: true });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
