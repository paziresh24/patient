jest.mock('@/common/apis/services/search/areaOf', () => ({ areaOf: jest.fn() }));

import { getDoctorAreaLinks, pickAreaTargets, DOCTOR_AREA_TIMEOUT_MS, __clearDoctorAreaCache } from './getDoctorAreaLinks';

const DOCTOR = '978a4d9a-1077-4577-aaa4-2f0c19ecfd99';
const props = {
  information: { id: DOCTOR },
  centers: [
    { id: '5532', city_en_slug: 'ir', location: { lat: 1, lon: 1 } },
    { id: '10', city: 'تهران', city_en_slug: 'tehran', location: { lat: 35.782651582522, lon: 51.377222836018 } },
  ],
  expertises: {
    group_expertises: [
      { en_slug: 'obstetrics-gynecology', name: 'زنان، زایمان و نازایی' },
      { en_slug: 'general-practitioner', name: 'پزشک عمومی' },
    ],
  },
};
const hit = (slug: string, gexp: string, name: string) => ({ area: { slug, name_fa: name, href: `/s/tehran/${gexp}/${slug}/` } });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

beforeEach(() => __clearDoctorAreaCache());

describe('pickAreaTargets', () => {
  it('uses the first physical centre with a pin and at most 3 specialties', () => {
    expect(pickAreaTargets(props)).toEqual({
      doctor: DOCTOR,
      city: 'tehran',
      lat: 35.782651582522,
      lon: 51.377222836018,
      groups: [
        { slug: 'obstetrics-gynecology', name: 'زنان، زایمان و نازایی' },
        { slug: 'general-practitioner', name: 'پزشک عمومی' },
      ],
    });
  });
  it('is null without a pin, a city or a specialty', () => {
    expect(pickAreaTargets({ ...props, centers: [{ id: '10', city_en_slug: 'tehran', location: null }] })).toBeNull();
    expect(pickAreaTargets({ ...props, centers: [{ id: '5532', city_en_slug: 'ir', location: { lat: 1, lon: 1 } }] })).toBeNull();
    expect(pickAreaTargets({ ...props, expertises: {} })).toBeNull();
    // the link must come from the doctor's own listing membership: no doctor id, no link
    expect(pickAreaTargets({ ...props, information: {} })).toBeNull();
    expect(pickAreaTargets({ ...props, information: { id: 'x OR province_id:1' } })).toBeNull();
    expect(pickAreaTargets({ ...props, centers: [{ id: '10', city_en_slug: 'tehran', location: { lat: 'x', lon: 5 } }] })).toBeNull();
  });
});

describe('getDoctorAreaLinks', () => {
  it('returns a plain link per specialty the API names an indexable area for', async () => {
    const fetcher = jest.fn(async ({ gexp }: any) => (gexp === 'obstetrics-gynecology' ? hit('saadat-abad', gexp, 'سعادت‌آباد') : { area: null }));
    const links = await getDoctorAreaLinks(props, { fetcher });
    expect(links).toEqual([{ label: 'پزشکان زنان، زایمان و نازایی سعادت‌آباد', url: '/s/tehran/obstetrics-gynecology/saadat-abad/' }]);
    expect(fetcher).toHaveBeenCalledWith(expect.objectContaining({ city: 'tehran', gexp: 'obstetrics-gynecology', doctor: DOCTOR, lat: 35.782651582522 }));
  });

  it('caps at two links and never repeats a url', async () => {
    const fetcher = jest.fn(async ({ gexp }: any) => hit('saadat-abad', gexp, 'سعادت‌آباد'));
    const three = { ...props, expertises: { group_expertises: [{ en_slug: 'a', name: 'الف' }, { en_slug: 'b', name: 'ب' }, { en_slug: 'c', name: 'ج' }] } };
    expect(await getDoctorAreaLinks(three, { fetcher })).toHaveLength(2);
  });

  it('refuses an answer that is not the page it was asked about (other route, off-site, bad slug)', async () => {
    for (const bad of [
      { area: { slug: 'x', name_fa: 'ایکس', href: 'https://evil.example/s/tehran/obstetrics-gynecology/x/' } },
      { area: { slug: 'x', name_fa: 'ایکس', href: '/s/tehran/dentistry/x/' } },
      { area: { slug: 'X Y', name_fa: 'ایکس', href: '/s/tehran/obstetrics-gynecology/X Y/' } },
      { area: { slug: 'x', name_fa: '', href: '/s/tehran/obstetrics-gynecology/x/' } },
      { area: { slug: 'x', name_fa: 'ایکس', href: '/s/tehran/obstetrics-gynecology/y/' } },
      {},
    ]) {
      __clearDoctorAreaCache();
      expect(await getDoctorAreaLinks({ ...props, expertises: { group_expertises: [{ en_slug: 'obstetrics-gynecology', name: 'زنان' }] } }, { fetcher: async () => bad })).toEqual([]);
    }
  });

  it('is silent on failure and on a slow API (hard wait, default 400 ms)', async () => {
    expect(await getDoctorAreaLinks(props, { fetcher: async () => { throw new Error('boom'); } })).toEqual([]);
    expect(DOCTOR_AREA_TIMEOUT_MS).toBe(400);
    __clearDoctorAreaCache();
    const started = Date.now();
    expect(await getDoctorAreaLinks(props, { fetcher: () => sleep(300).then(() => hit('s', 'obstetrics-gynecology', 'س')), timeoutMs: 20 })).toEqual([]);
    expect(Date.now() - started).toBeLessThan(250);
  });

  it('asks once per place and specialty (per-pod cache)', async () => {
    const fetcher = jest.fn(async ({ gexp }: any) => hit('saadat-abad', gexp, 'سعادت‌آباد'));
    await getDoctorAreaLinks(props, { fetcher });
    const calls = fetcher.mock.calls.length;
    await getDoctorAreaLinks(props, { fetcher });
    expect(fetcher.mock.calls.length).toBe(calls);
  });

  it('two doctors at the same pin are asked about separately (the answer is per doctor)', async () => {
    const fetcher = jest.fn(async ({ gexp, doctor }: any) => (doctor === DOCTOR ? hit('saadat-abad', gexp, 'سعادت‌آباد') : { area: null }));
    const one = { ...props, expertises: { group_expertises: [{ en_slug: 'obstetrics-gynecology', name: 'زنان' }] } };
    expect(await getDoctorAreaLinks(one, { fetcher })).toHaveLength(1);
    expect(await getDoctorAreaLinks({ ...one, information: { id: '11111111-1111-4111-8111-111111111111' } }, { fetcher })).toEqual([]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('no call at all without a target', async () => {
    const fetcher = jest.fn();
    expect(await getDoctorAreaLinks({ centers: [] }, { fetcher })).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  // DR-43 review (2026-10-31): a definite «no page» (AREA_PAGES_ENABLED off, or the area fell under 3 doctors) must drop
  // the link at the next refresh — not keep serving it for the 24 h stale window as if the API had failed.
  describe('a definite «no page» drops the cached link; only a failure keeps it', () => {
    const one = { ...props, expertises: { group_expertises: [{ en_slug: 'obstetrics-gynecology', name: 'زنان' }] } };
    const httpError = (status?: number, data: any = undefined) =>
      Object.assign(new Error(`http ${status}`), { isAxiosError: true, ...(status && { response: { status, data } }) });
    const after = async (answer: () => Promise<any>) => {
      const now = jest.spyOn(Date, 'now');
      now.mockReturnValue(1_000_000);
      expect(await getDoctorAreaLinks(one, { fetcher: async () => hit('saadat-abad', 'obstetrics-gynecology', 'سعادت‌آباد') })).toHaveLength(1);
      now.mockReturnValue(1_000_000 + 11 * 60 * 1000); // past the 10 min ttl, well inside the 24 h stale window
      await getDoctorAreaLinks(one, { fetcher: answer }); // may answer stale and refresh in the background
      await sleep(0);
      now.mockReturnValue(1_000_000 + 11 * 60 * 1000 + 1000);
      const result = await getDoctorAreaLinks(one, { fetcher: answer });
      now.mockRestore();
      return result;
    };

    it('the off switch: 200 {area: null} → no link', async () => {
      expect(await after(async () => ({ area: null }))).toEqual([]);
    });

    it('search-service 404 (area pages off: {"message":"not found"}) → no link', async () => {
      expect(await after(() => Promise.reject(httpError(404, { message: 'not found' })))).toEqual([]);
    });

    it('search-service «unknown, try later» (200 {area: null, retry: true}) → the last good link stays', async () => {
      expect(await after(async () => ({ area: null, retry: true }))).toHaveLength(1);
    });

    it('5xx, timeout or network error → the last good link stays', async () => {
      // (a gateway 404 with another body is a route miss, not search-service's answer)
      for (const err of [httpError(503), httpError(), httpError(404, { error_msg: '404 Route Not Found' })]) {
        __clearDoctorAreaCache();
        expect(await after(() => Promise.reject(err))).toHaveLength(1);
      }
    });
  });
});
