import { getHomeSearchQuery, getHomeSearchUrl } from './homeSearchRoute';

describe('embedded home search routing', () => {
  it('uses the selected city and keeps UI shell flags out of API filters', () => {
    expect(getHomeSearchQuery({ application: 'true', download_source: 'twa', city: 'shiraz', gender: 'male', page: '2' }, 'tehran')).toEqual({ params: ['shiraz'], gender: 'male', page: '2' });
  });
  it('uses the current city when the home URL has no city', () => {
    expect(getHomeSearchQuery({ application: 'true' }, 'tehran')).toEqual({ params: ['tehran'] });
    expect(getHomeSearchQuery({}, 'ir')).toEqual({ params: [] });
  });
  it('maps category filters into the same route params as /s', () => {
    expect(getHomeSearchQuery({ category: 'doctor', text: 'قلب' }, 'ir')).toEqual({ params: ['ir', 'doctor'], text: 'قلب' });
  });
  it('loads more results without leaving home', () => {
    expect(getHomeSearchUrl({ pathname: '/s/tehran', query: { page: 2 } }, { application: 'true' }, { application: 'true', city: 'tehran' })).toEqual({ pathname: '/apphome', query: { application: 'true', city: 'tehran', page: 2 } });
  });
  it('keeps pagination on home even when the destination path differs', () => {
    expect(getHomeSearchUrl({ pathname: '/s/', query: { page: 3 } }, { application: 'true' }, { application: 'true', city: 'tehran', page: '2' })).toEqual({ pathname: '/apphome', query: { application: 'true', city: 'tehran', page: 3 } });
  });
  it('opens the search page when a filter or sort changes, keeping the installed-app flag', () => {
    expect(getHomeSearchUrl({ pathname: '/s/tehran', query: { gender: 'male', city: 'tehran' } }, { application: 'true' }, { application: 'true', city: 'tehran' })).toEqual({ pathname: '/s/tehran', query: { gender: 'male', application: 'true' } });
  });
  it('stays on home when only the city changes', () => {
    expect(getHomeSearchUrl({ pathname: '/s/shiraz', query: {} }, { application: 'true' }, { application: 'true', city: 'tehran' })).toEqual({ pathname: '/apphome', query: { application: 'true', city: 'shiraz' } });
  });
  it('keeps profile navigation intact', () => {
    expect(getHomeSearchUrl('/dr/a-doctor', {})).toBe('/dr/a-doctor');
  });
});
