import type { AddressInfo } from 'net';
import { createServer } from './server';

jest.mock('./identity', () => ({
  ...jest.requireActual('./identity'),
  resolveCaller: jest.fn(async (req: any) => (req.headers.authorization === 'Bearer good' ? { userId: '7', cell: '9120000000' } : null)),
}));
jest.mock('./store', () => ({
  ALL_SCOPES: ['appointments', 'schedule', 'vacation'],
  doctorsFor: jest.fn(async () => [{ doctor_user_id: '42', scopes: ['appointments'] }]),
  grantFor: jest.fn(async (_s: string, doctor: string) => (doctor === '42' ? { scopes: ['appointments'] } : null)),
  audit: jest.fn(),
  listForDoctor: jest.fn(async () => []),
  invite: jest.fn(),
  revoke: jest.fn(),
}));

const start = async () => {
  const server = createServer();
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, close: () => new Promise(resolve => server.close(resolve)) };
};

describe('secretary-gw http', () => {
  it('answers /health without a login', async () => {
    const { base, close } = await start();
    expect((await fetch(`${base}/health`)).status).toBe(200);
    await close();
  });

  it('refuses calls without the caller token', async () => {
    const { base, close } = await start();
    expect((await fetch(`${base}/session`)).status).toBe(401);
    expect((await fetch(`${base}/gw/v1/x`, { headers: { 'x-secretary-doctor-id': '42' } })).status).toBe(401);
    await close();
  });

  it('lists the doctors of a logged-in secretary, never cached', async () => {
    const { base, close } = await start();
    const response = await fetch(`${base}/session`, { headers: { authorization: 'Bearer good' } });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ doctors: [{ id: '42', name: null, scopes: ['appointments'] }] });
    await close();
  });

  it('closes proxied calls: no doctor header, no grant, not on the allow-list', async () => {
    const { base, close } = await start();
    const auth = { authorization: 'Bearer good' };
    expect((await fetch(`${base}/gw/v1/visit-channels`, { headers: auth })).status).toBe(400);
    expect((await fetch(`${base}/gw/v1/visit-channels`, { headers: { ...auth, 'x-secretary-doctor-id': '99' } })).status).toBe(403);
    const refused = await fetch(`${base}/gw/v1/payments`, { headers: { ...auth, 'x-secretary-doctor-id': '42' } });
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ message: 'not_allowed' });
    expect((await fetch(`${base}/gw/%2e%2e/x`, { headers: { ...auth, 'x-secretary-doctor-id': '42' } })).status).toBe(403);
    await close();
  });

  it('only revokes with a proper id', async () => {
    const { base, close } = await start();
    expect((await fetch(`${base}/access/not-a-uuid`, { method: 'DELETE', headers: { authorization: 'Bearer good' } })).status).toBe(400);
    await close();
  });
});
