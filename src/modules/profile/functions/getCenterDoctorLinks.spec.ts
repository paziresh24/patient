jest.mock('@/common/apis/services/search/search', () => ({ search: jest.fn() }));

import {
  getCenterDoctorLinks,
  mapCenterDoctorLinks,
  CENTER_DOCTOR_LINKS_TIMEOUT_MS,
  __clearCenterDoctorLinksCache,
} from './getCenterDoctorLinks';

const page = (from: number, n: number, total: number, pageNo = 1) => ({
  search: {
    total,
    pagination: { limit: 50, page: pageNo },
    result: Array.from({ length: n }, (_, i) => ({
      type: 'doctor',
      url: `/dr/d-${from + i}/`,
      title: `پزشک ${from + i}`,
      prefix: 'دکتر',
      display_expertise: 'متخصص پوست, دکترای پزشکی',
    })),
  },
});

beforeEach(() => __clearCenterDoctorLinksCache());

describe('mapCenterDoctorLinks', () => {
  it('keeps only doctors with a /dr/ URL, de-duplicated', () => {
    const links = mapCenterDoctorLinks([
      {
        search: {
          result: [
            { type: 'doctor', url: '/dr/a/', title: 'الف' },
            { type: 'doctor', url: '/dr/a/', title: 'الف' },
            { type: 'doctor', url: null, title: 'بی‌اسلاگ' },
            { type: 'center', url: '/center/x/', title: 'مرکز' },
          ],
        },
      },
    ]);
    expect(links).toEqual([{ name: 'الف', url: '/dr/a/' }]);
  });
});

describe('getCenterDoctorLinks', () => {
  it('uses the same query as the visible doctor list and pages through all doctors', async () => {
    const fetcher = jest.fn(({ query }) =>
      Promise.resolve(query.page === 1 ? page(0, 50, 120, 1) : query.page === 2 ? page(50, 50, 120, 2) : page(100, 20, 120, 3)),
    );
    const links = await getCenterDoctorLinks('544', { fetcher, university: 'uni' });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(fetcher).toHaveBeenCalledWith(
      expect.objectContaining({
        route: '',
        query: expect.objectContaining({ center: '544', result_type: 'پزشکان+بیمارستانی', university: 'uni', page: 1 }),
      }),
    );
    expect(links).toHaveLength(120);
    expect(links[0]).toEqual({ name: 'دکتر پزشک 0', url: '/dr/d-0/', expertise: 'متخصص پوست' });
  });

  it('waits at most 400 ms by default and never throws', async () => {
    expect(CENTER_DOCTOR_LINKS_TIMEOUT_MS).toBe(400);
    const fetcher = jest.fn().mockRejectedValue(new Error('down'));
    await expect(getCenterDoctorLinks('544', { fetcher })).resolves.toEqual([]);
  });

  it('caches failures for a while', async () => {
    const fetcher = jest.fn().mockRejectedValue(new Error('down'));
    await getCenterDoctorLinks('544', { fetcher });
    await getCenterDoctorLinks('544', { fetcher });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('timed-out load fills the cache for the next request', async () => {
    const fetcher = jest.fn(() => new Promise(r => setTimeout(() => r(page(0, 3, 3)), 80)));
    await expect(getCenterDoctorLinks('544', { fetcher, timeoutMs: 20 })).resolves.toEqual([]);
    await new Promise(r => setTimeout(r, 120));
    await expect(getCenterDoctorLinks('544', { fetcher, timeoutMs: 20 })).resolves.toHaveLength(3);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('no centre id: no call', async () => {
    const fetcher = jest.fn();
    await expect(getCenterDoctorLinks(undefined, { fetcher })).resolves.toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
