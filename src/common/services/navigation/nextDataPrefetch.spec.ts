import { buildNextDataHref } from './nextDataPrefetch';

// Subset of production `__BUILD_MANIFEST.sortedPages` (specificity-sorted, as Next emits it).
const pages = [
  '/',
  '/_app',
  '/_error',
  '/booking/[slug]',
  '/dr/[slug]',
  '/patient/appointments',
  '/s/[[...params]]',
  '/_/[app_key]/[...params]',
];

const BID = 'BID';
const build = (asPath: string) => buildNextDataHref({ asPath, pages, buildId: BID, locale: 'fa' });

const DR = '%D8%AF%DA%A9%D8%AA%D8%B1-%D8%B3%D8%A7%D8%B1%D8%A7-%D8%A7%D9%82%D8%A8%D8%A7%D9%84%DB%8C';

/**
 * Expected values are the literal URLs Next 14.1's router fetched on www.paziresh24.com
 * (captured 2026-09-26). If this fails after a Next upgrade, re-capture — do not "fix" the
 * expectation to match the code.
 */
describe('buildNextDataHref — matches what the Next router fetches', () => {
  it.each([
    ['/', '/_next/data/BID/fa.json', '/'],
    ['/s/', '/_next/data/BID/fa/s.json', '/s/[[...params]]'],
    ['/s/tehran/', '/_next/data/BID/fa/s/tehran.json?params=tehran', '/s/[[...params]]'],
    [
      '/s/tehran/dermatology/?turn_type=consult&text=%D9%BE%D9%88%D8%B3%D8%AA',
      '/_next/data/BID/fa/s/tehran/dermatology.json?turn_type=consult&text=%D9%BE%D9%88%D8%B3%D8%AA&params=tehran&params=dermatology',
      '/s/[[...params]]',
    ],
    [`/dr/${DR}/?a=1`, `/_next/data/BID/fa/dr/${DR}.json?a=1&slug=${DR}`, '/dr/[slug]'],
    ['/patient/appointments/', '/_next/data/BID/fa/patient/appointments.json', '/patient/appointments'],
  ])('%s', (asPath, dataHref, page) => {
    expect(build(asPath)).toEqual({ dataHref, page });
  });

  it('returns null for paths with no matching page (e.g. rewrites, api)', () => {
    expect(build('/home/faq/')).toBeNull();
    expect(build('/api/getbaseinfo')).toBeNull();
  });

  it('returns null on malformed percent-encoding instead of throwing', () => {
    expect(build('/dr/%E0%A4%A/')).toBeNull();
  });
});
