jest.mock('@/modules/profile/functions/getCredentialVerificationServer', () => ({ getCredentialVerificationServer: jest.fn() }));
import handler from './credential-badge';
import { getCredentialVerificationServer } from '@/modules/profile/functions/getCredentialVerificationServer';

const OWNER = '978a5026-72a3-49fd-9d46-01a70d5a643d';

const run = async (query: any, method = 'GET') => {
  const headers: Record<string, string> = {};
  let status = 0;
  let body: any;
  const res: any = {
    setHeader: (k: string, v: string) => (headers[k] = v),
    status: (s: number) => ((status = s), res),
    json: (b: any) => ((body = b), res),
  };
  await handler({ method, query } as any, res);
  return { status, body, headers };
};

describe('/api/credential-badge', () => {
  const OLD = process.env.PROFILE_CREDENTIAL_BADGE;
  beforeEach(() => {
    jest.resetAllMocks();
    process.env.PROFILE_CREDENTIAL_BADGE = '1';
  });
  afterAll(() => {
    if (OLD === undefined) delete process.env.PROFILE_CREDENTIAL_BADGE;
    else process.env.PROFILE_CREDENTIAL_BADGE = OLD;
  });

  it('level 5 (verified) → {verified:true}, short shared cache', async () => {
    (getCredentialVerificationServer as jest.Mock).mockResolvedValue({ verified: true });
    const r = await run({ owner_id: OWNER, server_id: '1' });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ verified: true });
    expect(getCredentialVerificationServer).toHaveBeenCalledWith({ ownerId: OWNER, serverId: '1' });
    expect(r.headers['Cache-Control']).toMatch(/public, max-age=\d+, s-maxage=\d+/);
  });

  it('level 2 / 4 / 404 (the lookup says not verified) → {verified:false}', async () => {
    (getCredentialVerificationServer as jest.Mock).mockResolvedValue({ verified: false });
    const r = await run({ owner_id: OWNER, server_id: '1' });
    expect(r.body).toEqual({ verified: false });
    expect(r.status).toBe(200);
  });

  it('any error → {verified:false}, never a 5xx, never kept long', async () => {
    (getCredentialVerificationServer as jest.Mock).mockRejectedValue(new Error('down'));
    const r = await run({ owner_id: OWNER, server_id: '1' });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ verified: false });
    expect(r.headers['Cache-Control']).toBe('no-store');
  });

  it('flag off → {verified:false} and Tutu is never asked', async () => {
    delete process.env.PROFILE_CREDENTIAL_BADGE;
    const r = await run({ owner_id: OWNER, server_id: '1' });
    expect(r.body).toEqual({ verified: false });
    expect(getCredentialVerificationServer).not.toHaveBeenCalled();
  });

  it('bad or missing ids → {verified:false}, Tutu is never asked (no arbitrary path to Tutu)', async () => {
    for (const q of [
      {},
      { owner_id: OWNER },
      { owner_id: '../x', server_id: '1' },
      { owner_id: OWNER, server_id: 'a/b' },
      { owner_id: 'a'.repeat(80), server_id: '1' },
    ]) {
      expect((await run(q)).body).toEqual({ verified: false });
    }
    expect(getCredentialVerificationServer).not.toHaveBeenCalled();
  });

  it('POST refused', async () => {
    expect((await run({}, 'POST')).status).toBe(405);
  });
});
