import { areaCanonicalUrl, areaRobots, cleanListingPath, isAreaInfo, listingNames, parentListingPath, usableAreaLinks } from './areaPages';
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
