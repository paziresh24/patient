import buildListingSeoExperiment, { earliestSlot, listingPath } from './buildListingSeoExperiment';

const crumbs = [
  { href: 'https://www.paziresh24.com/', name: 'پذیرش۲۴' },
  { href: 'https://www.paziresh24.com/s/isfahan/', name: 'اصفهان' },
  { href: 'https://www.paziresh24.com/s/isfahan/dermatology/', name: 'پوست و مو' },
];
const result = [
  {
    type: 'doctor',
    title: 'مارال یزدان پناه',
    prefix: 'دکتر',
    url: '/dr/دکتر-مارال-یزدان-پناه-0/',
    rates_count: 1037,
    star: 4.75,
    display_expertise: 'متخصص پوست و مو',
    image: 'https://pic.paziresh24.com/api/image/1',
    actions: [{ title: 'نوبت‌دهی', top_title: '<span>اولین نوبت: <b>29 شهریور 8 صبح</b></span>' }],
  },
  {
    type: 'doctor',
    title: 'مینو جلوان',
    prefix: 'دکتر',
    url: '/dr/دکتر-مینو-جلوان/',
    rates_count: 99,
    star: 4.6,
    display_expertise: 'متخصص پوست و مو',
    actions: [{ title: 'نوبت‌دهی', top_title: '<span>اولین نوبت: <b>فردا 4 عصر</b></span>' }],
  },
  {
    type: 'doctor',
    title: 'یاسر عسکری',
    prefix: 'دکتر',
    url: '/dr/x/',
    rates_count: 2064,
    star: 4.9,
    display_expertise: 'متخصص پوست و مو',
    actions: [{ title: 'ویزیت آنلاین', top_title: '<span>پاسخ: <b>آنلاین و آماده مشاوره</b></span>' }],
  },
];
const routes = ['/s/isfahan/dermatology/'];

describe('buildListingSeoExperiment', () => {
  it('does nothing for routes outside the experiment list', () => {
    expect(buildListingSeoExperiment({ asPath: '/s/tabriz/dermatology/', routes, crumbs, total: 167, result })).toBeNull();
  });

  it('keeps the CMS template on filtered, paginated or text views of a treated route', () => {
    expect(buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/?page=2', routes, crumbs, total: 167, result })).toBeNull();
  });

  it('builds a title and description from the live result', () => {
    const seo = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology', routes, crumbs, total: 167, result })!;
    expect(seo.title).toBe('بهترین دکتر پوست و مو اصفهان، نوبت اینترنتی از فردا');
    expect(seo.description).toContain('۱۶۷ پزشک پوست و مو در اصفهان');
    expect(seo.description).toContain('اولین نوبت خالی: فردا 4 عصر');
    expect(seo.description).toContain('نظر بیماران');
  });

  it('does not promise today/tomorrow when the earliest slot is later', () => {
    const later = [result[0]];
    const seo = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs, total: 167, result: later })!;
    expect(seo.title).toBe('بهترین دکتر پوست و مو اصفهان، نوبت اینترنتی');
  });

  it('emits a valid BreadcrumbList and an ItemList of doctors', () => {
    const [breadcrumb, list] = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs, total: 167, result })!
      .jsonlds as any[];
    expect(breadcrumb['@type']).toBe('BreadcrumbList');
    expect(breadcrumb.itemListElement).toHaveLength(3);
    expect(list['@type']).toBe('ItemList');
    expect(list.itemListElement[0]).toMatchObject({ position: 1, name: 'دکتر مارال یزدان پناه' });
    expect(list.itemListElement[0].url.startsWith('https://www.paziresh24.com/dr/')).toBe(true);
  });

  it('carries each doctor as a Physician with the rating the card already shows', () => {
    const [, list] = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs, total: 167, result })!.jsonlds as any[];
    const first = list.itemListElement[0];
    expect(first.item).toMatchObject({
      '@type': 'Physician',
      'name': 'دکتر مارال یزدان پناه',
      'medicalSpecialty': { '@type': 'MedicalSpecialty', 'name': 'متخصص پوست و مو' },
      'image': 'https://pic.paziresh24.com/api/image/1',
      'aggregateRating': { '@type': 'AggregateRating', 'ratingValue': 4.8, 'reviewCount': 1037, 'bestRating': 5, 'worstRating': 0 },
    });
    expect(first.item.url).toBe(first.url);
  });

  it('omits aggregateRating for a doctor with no reviews rather than inventing one', () => {
    const unrated = [{ ...result[0], rates_count: 0, star: 0 }];
    const [, list] = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs, total: 167, result: unrated })!
      .jsonlds as any[];
    expect(list.itemListElement[0].item.aggregateRating).toBeUndefined();
    expect(list.itemListElement[0].item['@type']).toBe('Physician');
  });

  it('leaves out fields the card did not send', () => {
    const [, list] = buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs, total: 167, result })!.jsonlds as any[];
    expect('image' in list.itemListElement[1].item).toBe(false);
  });

  it('gives up rather than guess when the city or specialty is unknown', () => {
    expect(
      buildListingSeoExperiment({ asPath: '/s/isfahan/dermatology/', routes, crumbs: crumbs.slice(0, 1), total: 167, result }),
    ).toBeNull();
  });
});

describe('earliestSlot', () => {
  it('prefers today, then tomorrow, then the first date', () => {
    expect(earliestSlot(result)).toBe('فردا 4 عصر');
    expect(earliestSlot([result[0]])).toBe('29 شهریور 8 صبح');
    expect(earliestSlot([])).toBeNull();
  });
});

describe('listingPath', () => {
  it('drops the query and normalises the trailing slash', () => {
    expect(listingPath('/s/isfahan/dermatology?x=1')).toBe('/s/isfahan/dermatology/');
  });
});
