import { areaSheetLinks, hasActiveFilter, areaEmptyTitle, areaRouteOf, hasUserQuery, parentListingHref, userQueryString, specialtyWithCity, areaItemListName, listingPageJsonLds, areaCanonicalUrl, areaRobots, cleanListingPath, isAreaInfo, listingNames, parentListingPath, usableAreaLinks } from './areaPages';
import { areaPageResponse, parentPageResponse } from '../__fixtures__/areaPages';

describe('areaPages', () => {
  it('only a well-formed area makes an area page', () => {
    expect(isAreaInfo(areaPageResponse.area)).toBe(true);
    expect(isAreaInfo(undefined)).toBe(false);
    expect(isAreaInfo(null)).toBe(false);
    expect(isAreaInfo({ slug: 'a b', name_fa: 'x' })).toBe(false);
    expect(isAreaInfo({ slug: 'vanak', name_fa: '  ' })).toBe(false);
    expect(isAreaInfo({ slug: '../x', name_fa: 'x' })).toBe(false);
  });

  it('thin page is `noindex, follow`; everything else keeps the page default', () => {
    expect(areaRobots({ ...areaPageResponse.area, indexable: false })).toBe('noindex, follow');
    expect(areaRobots(areaPageResponse.area)).toBeUndefined();
    expect(areaRobots({ ...areaPageResponse.area, indexable: undefined })).toBeUndefined();
    expect(areaRobots(undefined)).toBeUndefined();
    // a query-string variant of an area page is never indexed
    expect(areaRobots(areaPageResponse.area, '/s/tehran/dermatology/saadat-abad/?page=2')).toBe('noindex, follow');
    expect(areaRobots(areaPageResponse.area, '/s/tehran/dermatology/saadat-abad/')).toBeUndefined();
    // the API's own directive wins when valid, junk is ignored, a thin page can't be re-indexed by it
    expect(areaRobots({ ...areaPageResponse.area, robots: 'noindex, follow' })).toBe('noindex, follow');
    expect(areaRobots({ ...areaPageResponse.area, robots: 'index, follow' })).toBe('index, follow');
    expect(areaRobots({ ...areaPageResponse.area, robots: '<script>' })).toBeUndefined();
    expect(areaRobots({ ...areaPageResponse.area, indexable: false, robots: 'index, follow' })).toBe('noindex, follow');
  });

  it('canonical is the area page itself, without query or hash', () => {
    expect(areaCanonicalUrl('/s/tehran/dermatology/saadat-abad/?page=2&sortBy=x#a')).toBe(
      'https://www.paziresh24.com/s/tehran/dermatology/saadat-abad/',
    );
    expect(areaCanonicalUrl('/s/tehran/dermatology/saadat-abad')).toBe('https://www.paziresh24.com/s/tehran/dermatology/saadat-abad/');
    expect(cleanListingPath('/s/tehran/?x=1')).toBe('/s/tehran/');
  });

  it('parent path drops exactly the last segment', () => {
    expect(parentListingPath('/s/tehran/dermatology/saadat-abad/?page=2')).toBe('/s/tehran/dermatology/');
    expect(parentListingPath('/s/tehran/dermatology/saadat-abad')).toBe('/s/tehran/dermatology/');
  });

  it('names come from the breadcrumb JSON-LD, by position from the end', () => {
    expect(listingNames(areaPageResponse.seo_info.jsonld, true, 'سعادت‌آباد')).toEqual({ group: 'پوست و مو', city: 'تهران' });
    expect(listingNames(parentPageResponse.seo_info.jsonld, false)).toEqual({ group: 'پوست و مو', city: 'تهران' });
    // area page whose last crumb is not the area: positions can't be trusted
    expect(listingNames(parentPageResponse.seo_info.jsonld, true, 'سعادت‌آباد')).toBeNull();
    expect(listingNames(undefined, false)).toBeNull();
    expect(listingNames([{ name: 'x' }], false)).toBeNull();
  });

  it('links: keeps good ones, rebuilds href from the slug, drops anything unsafe', () => {
    const links = usableAreaLinks(
      [
        ...parentPageResponse.area_links,
        { slug: 'x y', name_fa: 'bad slug', count: 5 },
        { slug: 'zero', name_fa: 'zero', count: 0 },
        { slug: 'noname', name_fa: '', count: 3 },
        { slug: 'evil', name_fa: 'evil', count: 3, href: 'javascript:alert(1)' },
        { slug: 'ext', name_fa: 'ext', count: 3, href: '//evil.com/s/a/b/c/' },
      ],
      '/s/tehran/dermatology/',
    );
    expect(links.map(l => [l.slug, l.href])).toEqual([
      ['vanak', '/s/tehran/dermatology/vanak/'],
      ['saadat-abad', '/s/tehran/dermatology/saadat-abad/'],
      ['evil', '/s/tehran/dermatology/evil/'],
      ['ext', '/s/tehran/dermatology/ext/'],
    ]);
    // an API href for another city/specialty is ignored: the link stays under this listing
    expect(usableAreaLinks([{ slug: 'vanak', name_fa: 'ونک', count: 3, href: '/s/isfahan/dentist/vanak/' }], '/s/tehran/dermatology/')[0].href).toBe(
      '/s/tehran/dermatology/vanak/',
    );
    expect(usableAreaLinks(undefined, '/s/tehran/dermatology/')).toEqual([]);
    expect(usableAreaLinks('x', '/s/tehran/dermatology/')).toEqual([]);
  });
});

describe('area page JSON-LD (DR-43)', () => {
  const card = (o: object = {}) => ({ type: 'doctor', title: 'علی رضا قریب', prefix: 'دکتر', url: '/dr/ali-gharib/', star: 4.75, rates_count: 12, image: 'https://x/y.jpg', ...o });
  const args = (o: object = {}) => ({
    jsonld: areaPageResponse.seo_info.jsonld,
    area: areaPageResponse.area,
    asPath: '/s/tehran/dermatology/saadat-abad/',
    total: 4,
    result: [card(), card({ title: 'بی نظر', url: '/dr/b/', rates_count: 0, star: 0 })],
    ...o,
  });
  const itemList = (l: any[]) => l.find((x: any) => x['@type'] === 'ItemList');

  it('adds a valid ItemList of Physician items after the breadcrumb', () => {
    const out: any[] = listingPageJsonLds(args());
    expect(out[0]['@type']).toBe('BreadcrumbList');
    const list = itemList(out);
    expect(list.name).toBe('بهترین دکتر پوست و مو در سعادت‌آباد تهران');
    expect(list.numberOfItems).toBe(4);
    expect(list.itemListElement.map((i: any) => i.position)).toEqual([1, 2]);
    expect(list.itemListElement[0].item).toMatchObject({ '@type': 'Physician', name: 'دکتر علی رضا قریب', url: 'https://www.paziresh24.com/dr/ali-gharib/' });
    expect(list.itemListElement[0].item.aggregateRating).toMatchObject({ ratingValue: 4.8, ratingCount: 12 });
  });

  it('honest values: an unrated doctor has no aggregateRating', () => {
    expect(itemList(listingPageJsonLds(args())).itemListElement[1].item.aggregateRating).toBeUndefined();
  });

  it('only on a clean area URL with doctors: otherwise the breadcrumb alone, same as before', () => {
    const only = (l: any[]) => l.map(x => x['@type']);
    expect(only(listingPageJsonLds(args({ asPath: '/s/tehran/dermatology/saadat-abad/?page=2' })))).toEqual(['BreadcrumbList']);
    expect(only(listingPageJsonLds(args({ area: undefined })))).toEqual(['BreadcrumbList']);
    expect(only(listingPageJsonLds(args({ result: [] })))).toEqual(['BreadcrumbList']);
    expect(only(listingPageJsonLds(args({ total: 0 })))).toEqual(['BreadcrumbList']);
    expect(only(listingPageJsonLds(args({ result: undefined })))).toEqual(['BreadcrumbList']);
  });

  it('specialtyWithCity says the city once whichever way the CMS wrote it', () => {
    expect(specialtyWithCity('پوست و مو', 'تهران')).toEqual({ bare: 'پوست و مو', withCity: 'پوست و مو تهران' });
    expect(specialtyWithCity('پوست و مو در تهران', 'تهران')).toEqual({ bare: 'پوست و مو', withCity: 'پوست و مو در تهران' });
    expect(specialtyWithCity('پوست و مو تهران', 'تهران')).toEqual({ bare: 'پوست و مو', withCity: 'پوست و مو تهران' });
    expect(specialtyWithCity('تهران', 'تهران').bare).toBe('تهران');
  });

  it('no list for a thin (noindex) page, and a non-array result never throws', () => {
    expect(itemList(listingPageJsonLds(args({ area: { ...areaPageResponse.area, indexable: false } })))).toBeUndefined();
    expect(() => listingPageJsonLds(args({ result: { not: 'an array' } as any }))).not.toThrow();
    expect(itemList(listingPageJsonLds(args({ result: 'x' as any })))).toBeUndefined();
  });

  it('list name does not repeat the city when the CMS crumb already ends with it', () => {
    const crumbs = areaPageResponse.seo_info.jsonld.map((c, i) => (i === 2 ? { ...c, name: 'پوست و مو در تهران' } : c));
    expect(areaItemListName(crumbs, areaPageResponse.area)).toBe('بهترین دکتر پوست و مو در سعادت‌آباد تهران');
    expect(areaItemListName(parentPageResponse.seo_info.jsonld, areaPageResponse.area)).toBeNull();
  });
});

describe('tracking parameters vs real filters (DR-43 e2e)', () => {
  const A = '/s/tehran/dermatology/saadat-abad/';

  it('tracking parameters are not a user query; filters, sort, text and page are', () => {
    for (const q of ['?utm_source=g&utm_medium=cpc', '?version_code=402', '?ref=home', '?fbclid=x', '?gclid=y', '?application=android&download_source=bazaar', '?utm_source=g&version_code=1'])
      expect(hasUserQuery(A + q)).toBe(false);
    for (const q of ['?freeturn=today', '?sortBy=x', '?gender=female', '?text=a', '?page=2', '?utm_source=g&freeturn=today', '?turn_type=consult'])
      expect(hasUserQuery(A + q)).toBe(true);
    expect(hasUserQuery(A)).toBe(false);
  });

  it('robots: noindex only for a real variant, not for utm — the canonical is enough', () => {
    expect(areaRobots(areaPageResponse.area, A + '?utm_source=g&version_code=3')).toBeUndefined();
    expect(areaRobots(areaPageResponse.area, A + '?freeturn=today')).toBe('noindex, follow');
    expect(areaRobots(areaPageResponse.area, A + '?utm_source=g&freeturn=today')).toBe('noindex, follow');
    expect(areaRobots({ ...areaPageResponse.area, indexable: false }, A + '?utm_source=g')).toBe('noindex, follow');
  });

  it('the chip × keeps the visitor\'s filters, drops the area, the page number and tracking', () => {
    expect(parentListingHref(A + '?freeturn=today&sortBy=x&gender=female&utm_source=g&page=2')).toBe('/s/tehran/dermatology/?freeturn=today&sortBy=x&gender=female');
    expect(parentListingHref(A)).toBe('/s/tehran/dermatology/');
    expect(parentListingHref(A + '?utm_source=g&version_code=3')).toBe('/s/tehran/dermatology/');
    expect(userQueryString(A + '?a=%D8%A8&utm_x=1')).toBe('a=%D8%A8');
  });

  it('empty-state title speaks the visitor\'s filter', () => {
    const labels = { all: 'هر زمان', today: 'امروز', tomorrow: 'تا فردا' };
    expect(areaEmptyTitle('سعادت آباد', A + '?freeturn=today', labels)).toBe('امروز در سعادت آباد نوبتی نیست');
    expect(areaEmptyTitle('سعادت آباد', A + '?freeturn=tomorrow', labels)).toBe('برای «تا فردا» در سعادت آباد نوبتی پیدا نشد');
    expect(areaEmptyTitle('سعادت آباد', A + '?gender=female', labels)).toBe('با فیلترهای انتخاب‌شده در سعادت آباد پزشکی پیدا نشد');
    expect(areaEmptyTitle('سعادت آباد', A, labels)).toBe('در سعادت آباد پزشکی پیدا نشد');
  });

  it('a prototype key in the query never prints a function', () => {
    const labels = { all: 'هر زمان', today: 'امروز' };
    for (const k of ['constructor', 'toString', '__proto__', 'hasOwnProperty'])
      expect(areaEmptyTitle('سعادت آباد', A + `?freeturn=${k}`, labels)).toBe('با فیلترهای انتخاب‌شده در سعادت آباد پزشکی پیدا نشد');
  });

  it('page number and freeturn=all are not filters the visitor can remove', () => {
    expect(hasActiveFilter(A + '?page=3')).toBe(false);
    expect(hasActiveFilter(A + '?freeturn=all&utm_source=g')).toBe(false);
    expect(hasActiveFilter(A + '?freeturn=today')).toBe(true);
    expect(hasActiveFilter(A + '?page=3&gender=female')).toBe(true);
    expect(areaEmptyTitle('سعادت آباد', A + '?page=3', { all: 'هر زمان' })).toBe('در سعادت آباد پزشکی پیدا نشد');
  });

  it('only a three-slug route is an area route', () => {
    expect(areaRouteOf(['tehran', 'dermatology', 'evin'])).toEqual({ city: 'tehran', gexp: 'dermatology', area: 'evin' });
    for (const bad of [['tehran', 'dermatology'], ['a', 'b', 'c', 'd'], ['tehran', 'dermatology', 'ا'], ['tehran', 'dermatology', 'x y'], undefined, 'tehran'])
      expect(areaRouteOf(bad)).toBeNull();
  });
});

describe('row chip helpers (DR-43, owner 2026-10-27)', () => {
  it('sheet links carry the visitor\'s filters, never the page number or tracking', () => {
    const l = areaSheetLinks(parentPageResponse.area_links, '/s/tehran/dermatology/?freeturn=today&page=3&utm_source=g');
    expect(l.map(x => x.href)).toEqual(['/s/tehran/dermatology/vanak/?freeturn=today', '/s/tehran/dermatology/saadat-abad/?freeturn=today']);
    expect(areaSheetLinks(parentPageResponse.area_links, '/s/tehran/dermatology/')[0].href).toBe('/s/tehran/dermatology/vanak/');
    expect(areaSheetLinks(undefined, '/s/tehran/dermatology/')).toEqual([]);
  });
});
