import { drProfileClient } from '@/common/apis/client';
import { CENTERS_USER_NOT_FOUND, getCentersByUserId, isCentersUserNotFound } from './centersByUserId';

jest.mock('@/common/apis/client', () => ({
  drProfileClient: { get: jest.fn() },
}));

const mockedGet = drProfileClient.get as jest.Mock;

describe('getCentersByUserId', () => {
  afterEach(() => mockedGet.mockReset());

  it('returns parsed array on success', async () => {
    mockedGet.mockResolvedValue({ data: { data: [{ id: 'c1' }] } });
    await expect(getCentersByUserId('8293605')).resolves.toEqual([{ id: 'c1' }]);
  });

  it('returns the definitive not-found sentinel on 400/404 (user has no doctor record)', async () => {
    mockedGet.mockRejectedValue({ response: { status: 400 } });
    const badRequest = await getCentersByUserId('8293605');
    expect(isCentersUserNotFound(badRequest)).toBe(true);
    expect(Array.isArray(badRequest)).toBe(false);

    mockedGet.mockRejectedValue({ response: { status: 404 } });
    expect(isCentersUserNotFound(await getCentersByUserId('8293605'))).toBe(true);
  });

  it('still returns null for unknown failures (network/5xx) — no identity decision on unknown', async () => {
    mockedGet.mockRejectedValue(new Error('network down'));
    expect(await getCentersByUserId('8293605')).toBeNull();

    mockedGet.mockRejectedValue({ response: { status: 500 } });
    expect(await getCentersByUserId('8293605')).toBeNull();
    expect(isCentersUserNotFound(null)).toBe(false);
  });
});
