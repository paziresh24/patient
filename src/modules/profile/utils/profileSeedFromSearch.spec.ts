import { QueryClient } from '@tanstack/react-query';
import { getProfileSeedFromSearch } from './profileSeedFromSearch';

const card = { slug: 'دکتر-الف-0', url: '/dr/دکتر-الف-0/', display_name: 'الف ب', image: 'https://pic.paziresh24.com/api/image/1', display_expertise: 'متخصص داخلی', view: '15K', type: 'doctor' };

describe('getProfileSeedFromSearch', () => {
  it('finds a doctor card by slug in any search query', () => {
    const qc = new QueryClient();
    qc.setQueryData(['search', { route: 'tehran/internal' }], { search: { result: [{ slug: 'x' }, card] } });
    expect(getProfileSeedFromSearch(qc, 'دکتر-الف-0')).toEqual({ display_name: 'الف ب', image: card.image, expertiseText: 'متخصص داخلی', pageView: '15K' });
  });
  it('matches a URL-encoded slug', () => {
    const qc = new QueryClient();
    qc.setQueryData(['search', {}], { search: { result: [card] } });
    expect(getProfileSeedFromSearch(qc, encodeURIComponent('دکتر-الف-0'))?.display_name).toBe('الف ب');
  });
  it('no seed when the slug is not cached (direct entry)', () => {
    expect(getProfileSeedFromSearch(new QueryClient(), 'دکتر-الف-0')).toBeNull();
  });
  it('ignores non-doctor records and malformed cache data', () => {
    const qc = new QueryClient();
    qc.setQueryData(['search', 1], { search: { result: [{ ...card, type: 'center' }] } });
    qc.setQueryData(['search', 2], 'garbage');
    expect(getProfileSeedFromSearch(qc, 'دکتر-الف-0')).toBeNull();
  });
});
