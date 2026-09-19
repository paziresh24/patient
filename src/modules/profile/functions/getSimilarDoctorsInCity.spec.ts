jest.mock('@/common/apis/services/search/search', () => ({ search: jest.fn() }));

import {
  getSimilarDoctorsInCity,
  mapSimilarDoctors,
  pickSimilarDoctorsTarget,
  canRecommendOtherDoctors,
  SIMILAR_DOCTORS_TIMEOUT_MS,
  __clearSimilarDoctorsCache,
} from './getSimilarDoctorsInCity';

const props = {
  information: { slug: 'دکتر-خود', should_recommend_other_doctors: true },
  centers: [
    { id: '10', city: 'تهران', city_en_slug: 'tehran' },
    { id: '5532', city: 'ویزیت آنلاین', city_en_slug: 'ir' },
  ],
  expertises: {
    expertises: [{ alias_title: 'متخصص مغز و اعصاب' }],
    group_expertises: [{ en_slug: 'neurology', name: 'مغز و اعصاب' }],
  },
  similarLinks: [],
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

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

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

  it('prefers the slugs of the profile similarLinks (the URLs search already serves)', () => {
    const target = pickSimilarDoctorsTarget({
      ...props,
      centers: [{ id: '1', city: 'شیراز', city_en_slug: 'shiraz' }],
      expertises: { ...props.expertises, group_expertises: [{ en_slug: 'cardiology', name: 'قلب' }] },
      similarLinks: [
        { caption: 'متخصص قلب و عروق', link: '/s/ir/cardiovascular/' },
        { caption: 'پزشکان شیراز', link: '/s/shiraz/doctor/' },
        { caption: 'بیمارستان های شیراز', link: '/s/shiraz/center/' },
      ],
    });
    expect(target).toMatchObject({ citySlug: 'shiraz', cityName: 'شیراز', groupSlug: 'cardiovascular' });
  });

  it('returns null without city or group', () => {
    expect(pickSimilarDoctorsTarget({ ...props, centers: [{ id: '5532', city_en_slug: 'ir' }] })).toBeNull();
    expect(pickSimilarDoctorsTarget({ ...props, expertises: {} })).toBeNull();
  });
});

describe('canRecommendOtherDoctors (same gate as the Recommend widget)', () => {
  it('needs the flag, a centre and an expertise', () => {
    expect(canRecommendOtherDoctors(props)).toBe(true);
    expect(canRecommendOtherDoctors({ ...props, information: { should_recommend_other_doctors: null } })).toBe(false);
    expect(canRecommendOtherDoctors({ ...props, expertises: { group_expertises: [] } })).toBe(false);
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
    const data = await getSimilarDoctorsInCity(props, { fetcher });
    expect(fetcher).toHaveBeenCalledWith(expect.objectContaining({ route: 'tehran/neurology' }));
    expect(data?.listUrl).toBe('/s/tehran/neurology/');
    expect(data?.doctors).toHaveLength(3);
  });

  it('respects should_recommend_other_doctors: no search call, listing link only', async () => {
    const fetcher = jest.fn().mockResolvedValue(result(3));
    const data = await getSimilarDoctorsInCity(
      { ...props, information: { slug: 'x', should_recommend_other_doctors: false } },
      { fetcher },
    );
    expect(fetcher).not.toHaveBeenCalled();
    expect(data).toEqual({ cityName: 'تهران', groupName: 'مغز و اعصاب', listUrl: '/s/tehran/neurology/', doctors: [] });
  });

  it('waits at most 400 ms by default', () => {
    expect(SIMILAR_DOCTORS_TIMEOUT_MS).toBe(400);
  });

  it('on timeout returns no doctors, and the late answer fills the cache for the next request', async () => {
    const fetcher = jest.fn(() => sleep(80).then(() => result(3)));
    const started = Date.now();
    const first = await getSimilarDoctorsInCity(props, { fetcher, timeoutMs: 20 });
    expect(Date.now() - started).toBeLessThan(70);
    expect(first?.doctors).toEqual([]);
    await sleep(120);
    const second = await getSimilarDoctorsInCity(props, { fetcher, timeoutMs: 20 });
    expect(second?.doctors).toHaveLength(3);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('caches failures, so a down route is not retried (and waited on) by every request', async () => {
    const fetcher = jest.fn().mockRejectedValue(new Error('404'));
    await expect(getSimilarDoctorsInCity(props, { fetcher })).resolves.toMatchObject({ doctors: [] });
    await getSimilarDoctorsInCity(props, { fetcher });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('caches empty results too', async () => {
    const fetcher = jest.fn().mockResolvedValue(result(0));
    await getSimilarDoctorsInCity(props, { fetcher });
    await getSimilarDoctorsInCity(props, { fetcher });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('caches per city+specialty so the second doctor costs no call', async () => {
    const fetcher = jest.fn().mockResolvedValue(result(3));
    await getSimilarDoctorsInCity(props, { fetcher });
    const second = await getSimilarDoctorsInCity(
      { ...props, information: { ...props.information, slug: 'd-0' } },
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
