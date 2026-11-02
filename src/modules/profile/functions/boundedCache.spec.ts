import { createBoundedCache } from './boundedCache';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

describe('createBoundedCache', () => {
  afterEach(() => jest.useRealTimers());

  it('serves a stale value immediately (within staleMs) and refreshes it in the background', async () => {
    const cache = createBoundedCache<string[]>({ ttlMs: 1000, failTtlMs: 100, staleMs: 24 * 3600 * 1000 });
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(0);
    expect(await cache.get('k', async () => ['old'], 50)).toEqual(['old']);
    now.mockReturnValue(5000); // expired
    let resolveRefresh: (v: string[]) => void = () => {};
    const loader = jest.fn(() => new Promise<string[]>(r => (resolveRefresh = r)));
    expect(await cache.get('k', loader, 50)).toEqual(['old']);
    expect(loader).toHaveBeenCalledTimes(1);
    resolveRefresh(['new']);
    await sleep(0);
    expect(await cache.get('k', loader, 50)).toEqual(['new']);
    now.mockRestore();
  });

  it('a failed refresh keeps the good stale value', async () => {
    const cache = createBoundedCache<string[]>({ ttlMs: 1000, failTtlMs: 100, staleMs: 24 * 3600 * 1000 });
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(0);
    await cache.get('k', async () => ['good'], 50);
    now.mockReturnValue(5000);
    await cache.get('k', () => Promise.reject(new Error('down')), 50);
    await sleep(0);
    now.mockReturnValue(5010);
    expect(await cache.get('k', async () => null, 50)).toEqual(['good']);
    now.mockRestore();
  });

  it('beyond staleMs the value is dropped (waits for a fresh load)', async () => {
    const cache = createBoundedCache<string[]>({ ttlMs: 1000, failTtlMs: 100, staleMs: 2000 });
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(0);
    await cache.get('k', async () => ['old'], 50);
    now.mockReturnValue(10_000);
    expect(await cache.get('k', () => new Promise(() => {}), 20)).toBeNull();
    now.mockRestore();
  });

  it('emptyIsAnswer: an empty refresh REPLACES the stale value; a rejected refresh keeps it', async () => {
    const cache = createBoundedCache<string[]>({ ttlMs: 1000, failTtlMs: 100, staleMs: 24 * 3600 * 1000, emptyIsAnswer: true });
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(0);
    await cache.get('k', async () => ['good'], 50);
    now.mockReturnValue(5000);
    await cache.get('k', () => Promise.reject(new Error('down')), 50);
    await sleep(0);
    now.mockReturnValue(5200);
    expect(await cache.get('k', () => Promise.reject(new Error('down')), 20)).toEqual(['good']);
    await sleep(0);
    now.mockReturnValue(9000);
    await cache.get('k', async () => null, 50);
    await sleep(0);
    now.mockReturnValue(9010);
    expect(await cache.get('k', async () => ['other'], 50)).toBeNull();
    now.mockRestore();
  });
});
