import { doctorBearer, forgetDoctorToken } from './doctorToken';
const doctorToken = (id: string, kind: 'hs' | 'rs' = 'hs') => doctorBearer(id, kind);

const ENV_KEYS = ['SECRETARY_EXCHANGE_URL', 'SECRETARY_EXCHANGE_CLIENT_ID', 'SECRETARY_EXCHANGE_CLIENT_SECRET', 'SECRETARY_IMPERSONATE_API_KEY', 'SECRETARY_IMPERSONATE_CLIENT_ID', 'SECRETARY_IMPERSONATE_CLIENT_SECRET'];
const fetchMock = jest.fn();

beforeEach(() => {
  ENV_KEYS.forEach(key => delete process.env[key]);
  fetchMock.mockReset();
  (global as any).fetch = fetchMock;
  forgetDoctorToken('42');
});

const reply = (body: unknown, status = 200, cookies: string[] = []) => ({ ok: status < 300, status, json: async () => body, headers: { getSetCookie: () => cookies } });

describe('doctor token', () => {
  it('refuses to work with no exchange configured (the route turns this into 503)', async () => {
    await expect(doctorToken('42')).rejects.toThrow('no token exchange is configured');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the hamdast-style exchange when configured, sends the doctor id, and caches the token', async () => {
    process.env.SECRETARY_EXCHANGE_URL = 'https://exchange.test/token';
    process.env.SECRETARY_EXCHANGE_CLIENT_ID = 'client';
    process.env.SECRETARY_EXCHANGE_CLIENT_SECRET = 'secret';
    fetchMock.mockResolvedValue(reply({ data: { access_token: 'doctor-token' } }));

    expect(await doctorToken('42')).toBe('doctor-token');
    expect(await doctorToken('42')).toBe('doctor-token');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ user_id: '42', client_id: 'client', client_secret: 'secret' });
  });

  it('does not reuse a token past the lifetime the issuer states (hamdast gives 120 s)', async () => {
    process.env.SECRETARY_EXCHANGE_URL = 'https://exchange.test/token';
    process.env.SECRETARY_EXCHANGE_CLIENT_ID = 'client';
    process.env.SECRETARY_EXCHANGE_CLIENT_SECRET = 'secret';
    fetchMock.mockResolvedValue(reply({ success: true, data: { access_token: 'short', token_type: 'Bearer', expires_in: 120 } }));
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(1_000_000);
    expect(await doctorToken('42')).toBe('short');
    now.mockReturnValue(1_000_000 + 95_000); // inside the 100 s reuse window
    await doctorToken('42');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    now.mockReturnValue(1_000_000 + 105_000); // past 120 s minus the margin
    await doctorToken('42');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });

  it('does not cache a token that is already too short to reuse', async () => {
    process.env.SECRETARY_EXCHANGE_URL = 'https://exchange.test/token';
    process.env.SECRETARY_EXCHANGE_CLIENT_ID = 'client';
    process.env.SECRETARY_EXCHANGE_CLIENT_SECRET = 'secret';
    fetchMock.mockResolvedValue(reply({ token: 'tiny', expires_in: 15 }));
    await doctorToken('42');
    await doctorToken('42');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives the routes that want RS256 the upgraded token (the exchange token carries aud: hamdast) and everything else the plain one', async () => {
    process.env.SECRETARY_EXCHANGE_URL = 'https://exchange.test/token';
    process.env.SECRETARY_EXCHANGE_CLIENT_ID = 'client';
    process.env.SECRETARY_EXCHANGE_CLIENT_SECRET = 'secret';
    fetchMock
      .mockResolvedValueOnce(reply({ data: { access_token: 'hs-token', expires_in: 120 } }))
      .mockResolvedValueOnce(reply({ upgraded: true }, 200, ['gozargah_token=rs-token; Path=/; HttpOnly']));

    expect(await doctorToken('42', 'hs')).toBe('hs-token');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await doctorToken('42', 'rs')).toBe('rs-token');
    expect(fetchMock.mock.calls[1][0]).toContain('/gozargah/v1/token/upgrade');
    expect(fetchMock.mock.calls[1][1].headers.cookie).toBe('token=hs-token');
    expect(await doctorToken('42', 'rs')).toBe('rs-token'); // upgraded once, then reused
    expect(await doctorToken('42', 'hs')).toBe('hs-token');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('fails (never falls back to the wrong token) when the upgrade gives no gozargah cookie', async () => {
    process.env.SECRETARY_EXCHANGE_URL = 'https://exchange.test/token';
    process.env.SECRETARY_EXCHANGE_CLIENT_ID = 'client';
    process.env.SECRETARY_EXCHANGE_CLIENT_SECRET = 'secret';
    fetchMock.mockResolvedValueOnce(reply({ token: 'hs' })).mockResolvedValueOnce(reply({}, 401));
    await expect(doctorToken('42', 'rs')).rejects.toThrow('token upgrade failed (401)');
  });

  it('forgets the cached token when a secretary is revoked', async () => {
    process.env.SECRETARY_EXCHANGE_URL = 'https://exchange.test/token';
    process.env.SECRETARY_EXCHANGE_CLIENT_ID = 'client';
    process.env.SECRETARY_EXCHANGE_CLIENT_SECRET = 'secret';
    fetchMock.mockResolvedValueOnce(reply({ token: 'first' })).mockResolvedValueOnce(reply({ token: 'second' }));
    expect(await doctorToken('42')).toBe('first');
    forgetDoctorToken('42');
    expect(await doctorToken('42')).toBe('second');
  });

  it('falls back to impersonate-v2 and fails on an error answer', async () => {
    process.env.SECRETARY_IMPERSONATE_API_KEY = 'key';
    process.env.SECRETARY_IMPERSONATE_CLIENT_ID = 'client';
    process.env.SECRETARY_IMPERSONATE_CLIENT_SECRET = 'secret';
    fetchMock.mockResolvedValueOnce(reply({ message: 'nope' }, 403));
    await expect(doctorToken('42')).rejects.toThrow('impersonate failed (403)');
    expect(fetchMock.mock.calls[0][1].headers['api-key']).toBe('key');
  });
});
