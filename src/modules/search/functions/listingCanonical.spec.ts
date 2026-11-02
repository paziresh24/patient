import { listingCanonicalUrl } from './listingCanonical';
import { areaPageResponse } from '../__fixtures__/areaPages';

const ORIGIN = 'https://www.paziresh24.com';
// What the search API sends today for a hand-written group consult landing (Strapi search_landings_customize row).
const GROUP_CONSULT_CANONICAL = `${ORIGIN}/s/ir/obstetrics-gynecology/?turn_type=consult`;

describe('listingCanonicalUrl', () => {
  it('the all-Iran online-visit specialty page is its own canonical, and a city one points to it', () => {
    expect(listingCanonicalUrl({ asPath: '/s/ir/exp-obstetrics-gynecology/?turn_type=consult' })).toBe(
      `${ORIGIN}/s/ir/exp-obstetrics-gynecology/?turn_type=consult`,
    );
    // a city's online list is the nationwide one: the all-Iran page is the canonical
    expect(listingCanonicalUrl({ asPath: '/s/tehran/exp-obstetrics-gynecology/?turn_type=consult', apiCanonical: null })).toBe(
      `${ORIGIN}/s/ir/exp-obstetrics-gynecology/?turn_type=consult`,
    );
    // no trailing slash in the request: the canonical still has one, like the group pages
    expect(listingCanonicalUrl({ asPath: '/s/mashhad/exp-cardiology?turn_type=consult' })).toBe(
      `${ORIGIN}/s/ir/exp-cardiology/?turn_type=consult`,
    );
    // a non-ASCII city slug arrives percent-encoded
    expect(listingCanonicalUrl({ asPath: '/s/esfar%C4%81yen/exp-pediatrics/?turn_type=consult' })).toBe(
      `${ORIGIN}/s/ir/exp-pediatrics/?turn_type=consult`,
    );
  });

  it('every other parameter is dropped from that canonical', () => {
    expect(
      listingCanonicalUrl({
        asPath: '/s/tehran/exp-dermatology/?ref=search_suggestion_box&lb=1&lp=2&turn_type=consult&page=3&sortBy=rate&utm_source=x#top',
      }),
    ).toBe(`${ORIGIN}/s/ir/exp-dermatology/?turn_type=consult`);
    expect(listingCanonicalUrl({ asPath: '/s/ir/exp-dermatology/?page=2&turn_type=consult&freeturn=today' })).toBe(
      `${ORIGIN}/s/ir/exp-dermatology/?turn_type=consult`,
    );
  });

  it('an in-person specialty page is unchanged (falls back to the clean path, as today)', () => {
    expect(listingCanonicalUrl({ asPath: '/s/ir/exp-obstetrics-gynecology/' })).toBeUndefined();
    expect(listingCanonicalUrl({ asPath: '/s/tehran/exp-obstetrics-gynecology/?page=2&sortBy=rate' })).toBeUndefined();
    expect(listingCanonicalUrl({ asPath: '/s/tehran/exp-obstetrics-gynecology/?turn_type=non_consult' })).toBeUndefined();
  });

  it('group pages are unchanged: the API canonical when it sends one, otherwise the old fallback', () => {
    expect(
      listingCanonicalUrl({ asPath: '/s/ir/obstetrics-gynecology/?turn_type=consult&ref=x', apiCanonical: GROUP_CONSULT_CANONICAL }),
    ).toBe(GROUP_CONSULT_CANONICAL);
    expect(listingCanonicalUrl({ asPath: '/s/tehran/dermatology/?turn_type=consult', apiCanonical: null })).toBeUndefined();
    expect(listingCanonicalUrl({ asPath: '/s/ir/obstetrics-gynecology/' })).toBeUndefined();
  });

  it('text search and city roots are unchanged', () => {
    expect(listingCanonicalUrl({ asPath: '/s/ir/?text=قلب&turn_type=consult' })).toBeUndefined();
    expect(listingCanonicalUrl({ asPath: '/s/tehran/?text=زنان' })).toBeUndefined();
    expect(listingCanonicalUrl({ asPath: '/s/ir/?turn_type=consult' })).toBeUndefined();
  });

  it('an API canonical still wins over the consult rule, and an area page keeps its own canonical', () => {
    expect(listingCanonicalUrl({ asPath: '/s/ir/exp-cardiology/?turn_type=consult', apiCanonical: `${ORIGIN}/s/ir/cardiovascular/` })).toBe(
      `${ORIGIN}/s/ir/cardiovascular/`,
    );
    expect(
      listingCanonicalUrl({
        asPath: '/s/tehran/dermatology/saadat-abad/?page=2',
        area: areaPageResponse.area,
        apiCanonical: `${ORIGIN}/x/`,
      }),
    ).toBe(`${ORIGIN}/s/tehran/dermatology/saadat-abad/`);
  });

  it('only an exact /s/<city>/exp-<slug>/ path qualifies', () => {
    expect(listingCanonicalUrl({ asPath: '/s/tehran/exp-dermatology/saadat-abad/?turn_type=consult' })).toBeUndefined();
    expect(listingCanonicalUrl({ asPath: '/s/tehran/dermatology-exp-x/?turn_type=consult' })).toBeUndefined();
    expect(listingCanonicalUrl({ asPath: '/dr/exp-x/?turn_type=consult' })).toBeUndefined();
  });
});
