import { areaSitemapUrls, buildAreasSitemap, rowsOf } from './areasSitemap';

const row = (o: object = {}) => ({ city: 'tehran', gexp: 'dermatology', area: 'vanak', count: 5, indexable: true, ...o });

describe('areas sitemap (DR-43)', () => {
  it('lists indexable rows with ≥3 doctors, no lastmod', () => {
    const xml = buildAreasSitemap([row(), row({ area: 'saadat-abad', count: 3 })]);
    expect(xml).toContain('<loc>https://www.paziresh24.com/s/tehran/dermatology/vanak/</loc>');
    expect(xml).toContain('<loc>https://www.paziresh24.com/s/tehran/dermatology/saadat-abad/</loc>');
    expect(xml).not.toContain('lastmod');
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });

  it('the real API shape: {min_indexable, items} with no indexable flag', () => {
    const real = { min_indexable: 3, items: [{ city: 'tehran', gexp: 'orthopedics', area: 'vanak', count: 28, href: '/s/tehran/orthopedics/vanak/' }] };
    expect(areaSitemapUrls(real)).toEqual(['https://www.paziresh24.com/s/tehran/orthopedics/vanak/']);
  });

  it('leaves out thin, non-indexable and malformed rows', () => {
    const urls = areaSitemapUrls([
      row({ count: 2 }),
      row({ area: 'a', indexable: false }),
      row({ area: 'c d' }),
      row({ gexp: '../x' }),
      row({ count: '9' }),
      null,
      'x',
      row({ area: 'ok' }),
    ]);
    expect(urls).toEqual(['https://www.paziresh24.com/s/tehran/dermatology/ok/']);
  });

  it('follows the API threshold when it sends one', () => {
    expect(areaSitemapUrls({ min_indexable: 5, items: [row({ count: 4 }), row({ area: 'big', count: 5 })] })).toEqual([
      'https://www.paziresh24.com/s/tehran/dermatology/big/',
    ]);
    expect(areaSitemapUrls({ min_indexable: 'x', items: [row({ count: 2 })] })).toEqual([]);
  });

  it('de-duplicates and sorts', () => {
    expect(areaSitemapUrls([row({ area: 'b' }), row({ area: 'a' }), row({ area: 'b' })])).toEqual([
      'https://www.paziresh24.com/s/tehran/dermatology/a/',
      'https://www.paziresh24.com/s/tehran/dermatology/b/',
    ]);
  });

  it('accepts wrapped payloads; garbage or an error body is a valid empty urlset', () => {
    expect(rowsOf({ items: [row()] })).toHaveLength(1);
    for (const bad of [null, undefined, 'x', 5, {}, { rows: 'x' }]) {
      expect(buildAreasSitemap(bad)).toBe('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>\n');
    }
  });
});
