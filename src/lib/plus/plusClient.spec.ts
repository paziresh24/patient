import { fetchMyPlusSubscription, readCachedPlusSubscription, userIdFromAuthMe, writeCachedPlusSubscription } from './plusClient';

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {} }));

describe('userIdFromAuthMe', () => {
  test('reads the real apigw shape: { users: [{ id }] }', () => {
    expect(userIdFromAuthMe({ users: [{ id: 3313319, name: 'علی' }] })).toBe('3313319');
  });

  test('still reads the flat shapes', () => {
    expect(userIdFromAuthMe({ id: 7 })).toBe('7');
    expect(userIdFromAuthMe({ user_id: '8' })).toBe('8');
    expect(userIdFromAuthMe({ user: { id: 9 } })).toBe('9');
  });

  test('a logged-out or empty answer has no user', () => {
    expect(userIdFromAuthMe({ users: [] })).toBeNull();
    expect(userIdFromAuthMe({})).toBeNull();
    expect(userIdFromAuthMe(null)).toBeNull();
    expect(userIdFromAuthMe({ users: [{ id: '' }] })).toBeNull();
  });
});

describe('fetchMyPlusSubscription', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });
  const answer = (status: number, body: unknown) =>
    ({ status, ok: status >= 200 && status < 300, json: async () => body }) as Response;

  test('asks Plus once, with the session cookie, and takes plans and the free period from that answer', async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      answer(200, { active: true, subscription: null, features: [], user_id: '7', promo_until: 99, plans: [{ months: 1, amount: 5 }] }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    const data = await fetchMyPlusSubscription();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/v1\/me\/plus$/);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: 'include' });
    expect(data).toMatchObject({ active: true, user_id: '7', promo_until: 99, plans: [{ months: 1, amount: 5 }] });
  });

  test('logged out: no answer, and no SDK chain', async () => {
    const fetchMock = jest.fn().mockResolvedValue(answer(401, {}));
    global.fetch = fetchMock as unknown as typeof fetch;
    expect(await fetchMyPlusSubscription()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('saved Plus answer on the device', () => {
  beforeEach(() => window.localStorage.clear());
  const sub = (ends: number) => ({
    active: true,
    features: [],
    subscription: {
      id: 's', state: 'active' as const, free: true, months: null, paid_amount: 0, started: 0, ends,
      remaining_days: 1, auto_renew: false, receipt_id: null,
    },
  });

  test('is kept per account', () => {
    writeCachedPlusSubscription(7, sub(Date.now() / 1000 + 3600));
    expect(readCachedPlusSubscription(7)?.data.active).toBe(true);
    expect(readCachedPlusSubscription(8)).toBeUndefined();
    expect(readCachedPlusSubscription(undefined)).toBeUndefined();
  });

  test('a subscription whose end has passed reads as not active before Plus is asked again', () => {
    writeCachedPlusSubscription(7, sub(Date.now() / 1000 - 10));
    expect(readCachedPlusSubscription(7)?.data.active).toBe(false);
  });

  test('a broken saved value is ignored', () => {
    window.localStorage.setItem('p24-plus:7', '{oops');
    expect(readCachedPlusSubscription(7)).toBeUndefined();
  });
});
