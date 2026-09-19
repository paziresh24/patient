jest.mock('@/common/apis/services/search/search', () => ({ search: jest.fn() }));

import {
  getSimilarDoctorsInCity,
  mapSimilarDoctors,
  pickSimilarDoctorsTarget,
  __clearSimilarDoctorsCache,
} from './getSimilarDoctorsInCity';

const props = {
  information: { slug: 'دکتر-خود' },
  centers: [
    { id: '5532', city: 'ویزیت آنلاین', city_en_slug: 'ir' },
    { id: '10', city: 'تهران', city_en_slug: 'tehran' },
  ],
  expertises: { group_expertises: [{ en_slug: 'neurology', name: 'مغز و اعصاب' }] },
};

const result = (n: number) => ({
  search: {
    result: [
      { type: 'doctor', url: '/dr/دکتر-خود/', display_name: 'خود', prefix: 'دکتر' },
      { type: 'center', url: '/center/x/', display_name: 'مرکز' },
      ...Array.from({ length: n }, (_, i) => ({
        type: 'doctor',
        url: `/dr/d-${i}/`,
        display_name: `پزشک ${i}`,
        prefix: 'دکتر',
        display_expertise: 'متخصص مغز و اعصاب, دکترای پزشکی',
      })),
    ],
  },
});

beforeEach(() => __clearSimilarDoctorsCache());

describe('pickSimilarDoctorsTarget', () => {
  it('uses the first physical-centre city and the first specialty group', () => {
    expect(pickSimilarDoctorsTarget(props)).toEqual({
      citySlug: 'tehran',
      cityName: 'تهران',
      groupSlug: 'neurology',
      groupName: 'مغز و اعصاب',
      selfSlug: 'دکتر-خود',
    });
  });
  it('returns null without city or group', () => {
    expect(pickSimilarDoctorsTarget({ ...props, centers: [{ id: '5532', city_en_slug: 'ir' }] })).toBeNull();
    expect(pickSimilarDoctorsTarget({ ...props, expertises: {} })).toBeNull();
  });
});

describe('mapSimilarDoctors', () => {
  it('excludes the doctor himself and non-doctors, caps at 8', () => {
    const list = mapSimilarDoctors(result(20), 'دکتر-خود');
    expect(list).toHaveLength(8);
    expect(list.every(d => d.url.startsWith('/dr/d-'))).toBe(true);
    expect(list[0]).toEqual({ name: 'دکتر پزشک 0', url: '/dr/d-0/', expertise: 'متخصص مغز و اعصاب' });
  });
});

describe('getSimilarDoctorsInCity', () => {
  it('fetches /tehran/neurology and returns links', async () => {
    const fetcher = jest.fn().mockResolvedValue(result(3));
    const data = await getSimilarDoctorsInCity(props, { fetcher, timeoutMs: 800 });
    expect(fetcher).toHaveBeenCalledWith(expect.objectContaining({ route: 'tehran/neurology' }));
    expect(data?.listUrl).toBe('/s/tehran/neurology/');
    expect(data?.doctors).toHaveLength(3);
  });

  it('returns null (never throws) on error', async () => {
    const fetcher = jest.fn().mockRejectedValue(new Error('boom'));
    await expect(getSimilarDoctorsInCity(props, { fetcher })).resolves.toBeNull();
  });

  it('returns null when the search is slower than the timeout', async () => {
    const fetcher = jest.fn(() => new Promise(resolve => setTimeout(() => resolve(result(3)), 200)));
    const started = Date.now();
    await expect(getSimilarDoctorsInCity(props, { fetcher, timeoutMs: 30 })).resolves.toBeNull();
    expect(Date.now() - started).toBeLessThan(150);
  });

  it('caches per city+specialty so the second doctor costs no call', async () => {
    const fetcher = jest.fn().mockResolvedValue(result(3));
    await getSimilarDoctorsInCity(props, { fetcher });
    const second = await getSimilarDoctorsInCity(
      { ...props, information: { slug: 'd-0' } },
      { fetcher },
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(second?.doctors.map(d => d.url)).not.toContain('/dr/d-0/');
  });

  it('skips the call when there is no target', async () => {
    const fetcher = jest.fn();
    await expect(getSimilarDoctorsInCity({ ...props, expertises: {} }, { fetcher })).resolves.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
