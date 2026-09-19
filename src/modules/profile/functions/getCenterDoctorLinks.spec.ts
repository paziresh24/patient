jest.mock('@/common/apis/services/search/search', () => ({ search: jest.fn() }));

import {
  getCenterDoctorLinks,
  mapCenterDoctorLinks,
  isServiceListing,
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
    expect(links[0]).toEqual({ name: 'پزشک 0', url: '/dr/d-0/', expertise: 'متخصص پوست' });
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

describe('isServiceListing (services/clinics booked as "doctor" records)', () => {
  it.each([
    'لیزر موهای زائد صورت یا قسمتی از بدن(فقط مختص خانم ها)',
    'درمانگاه پوست، مو هیئت علمی عصر',
    'نوبت دهی اتاق عمل پوست صبح(1)',
    'نوبت دهی دکتر یاوری',
    'اتاق عمل پوست',
    'واحد کرایو',
    'کلینیک زیبائی ژل وبوتاکس',
    'تزریق چربی',
    'ویزیت درمانگاه  پیگیری',
    'پزشک اتاق عمل پوست عصر',
    'نوبت های حضوری و تلفنی (موهای زائد کل بدن)',
    'موهای زائد صورت قسمتی از بدن (کنسلی)',
  ])('service: %s', title => expect(isServiceListing(title)).toBe(true));

  it.each(['فاطمه نصیری(اتاق عمل)', 'دکتر راضیه واحدی(اتاق عمل)', 'علی نوبتی', 'پری رحیمی(لیزر)', 'ایفا اعتصامی(لیزر پوست)', 'دکتر خراسانی زاده', 'سمانه مغانلو'])(
    'doctor: %s',
    title => expect(isServiceListing(title)).toBe(false),
  );

  it('mapCenterDoctorLinks drops service rows', () => {
    const links = mapCenterDoctorLinks([
      {
        search: {
          result: [
            { type: 'doctor', url: '/dr/a/', title: 'سمانه مغانلو', prefix: 'دکتر' },
            { type: 'doctor', url: '/dr/b/', title: 'درمانگاه پوست اطفال' },
            { type: 'doctor', url: '/dr/c/', title: 'لیزر عروقی (واریس پا)' },
          ],
        },
      },
    ]);
    expect(links.map(l => l.url)).toEqual(['/dr/a/']);
  });
});

describe('mapCenterDoctorLinks display cleanup', () => {
  it('drops the service suffix from the shown name and lists each person once', () => {
    const links = mapCenterDoctorLinks([
      {
        search: {
          result: [
            { type: 'doctor', url: '/dr/saberi-1/', title: 'فاطمه صابری(اتاق عمل)', prefix: 'دکتر' },
            { type: 'doctor', url: '/dr/saberi-2/', title: 'فاطمه صابری (لیزر پوست)', prefix: 'دکتر' },
            { type: 'doctor', url: '/dr/nasiri/', title: 'فاطمه نصیری(اتاق عمل)' },
          ],
        },
      },
    ]);
    expect(links.map(l => l.name)).toEqual(['فاطمه صابری', 'فاطمه نصیری']);
    expect(links[0].url).toBe('/dr/saberi-1/');
  });
});

describe('mapCenterDoctorLinks: no «دکتر», one entry per normalised name', () => {
  it('drops the prefix and a leading «دکتر» in the title', () => {
    const links = mapCenterDoctorLinks([
      {
        search: {
          result: [
            { type: 'doctor', url: '/dr/a/', title: 'سمانه مغانلو', prefix: 'دکتر' },
            { type: 'doctor', url: '/dr/b/', title: 'دکتر خراسانی زاده' },
          ],
        },
      },
    ]);
    expect(links.map(l => l.name)).toEqual(['سمانه مغانلو', 'خراسانی زاده']);
  });

  it('dedupes آ/ا, ي/ی, ك/ک, ZWNJ and space runs; keeps the first URL', () => {
    const links = mapCenterDoctorLinks([
      {
        search: {
          result: [
            { type: 'doctor', url: '/dr/z1/', title: 'زینب اریانیان', prefix: '' },
            { type: 'doctor', url: '/dr/z2/', title: 'زینب آریانیان', prefix: 'دکتر' },
            { type: 'doctor', url: '/dr/n1/', title: 'نسیم مظلومی توتونچی' },
            { type: 'doctor', url: '/dr/n2/', title: 'نسيم  مظلومي‌توتونچی (لیزر پوست)' },
            { type: 'doctor', url: '/dr/r1/', title: 'رضا آزادی(اتاق عمل)' },
            { type: 'doctor', url: '/dr/r2/', title: 'رضا آزادی' },
            { type: 'doctor', url: '/dr/k1/', title: 'كامران بليغي' },
            { type: 'doctor', url: '/dr/k2/', title: 'کامران بلیغی' },
          ],
        },
      },
    ]);
    expect(links.map(l => l.url)).toEqual(['/dr/z1/', '/dr/n1/', '/dr/r1/', '/dr/k1/']);
  });
});

describe('getCenterDoctorLinks: stale results while refreshing', () => {
  afterEach(() => jest.useRealTimers());
  it('after the fresh window, serves the old list at once and refreshes in the background', async () => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick'] });
    jest.setSystemTime(new Date('2026-09-19T10:00:00Z'));
    const fetcher = jest.fn().mockResolvedValueOnce(page(0, 3, 3)).mockImplementation(() => new Promise(() => {}));
    expect(await getCenterDoctorLinks('544', { fetcher })).toHaveLength(3);
    jest.setSystemTime(new Date('2026-09-19T20:00:00Z')); // 10 h later: expired, still within 24 h
    const started = Date.now();
    expect(await getCenterDoctorLinks('544', { fetcher, timeoutMs: 50 })).toHaveLength(3);
    expect(Date.now() - started).toBeLessThan(40);
    expect(fetcher).toHaveBeenCalledTimes(2); // background refresh started
  });
});
