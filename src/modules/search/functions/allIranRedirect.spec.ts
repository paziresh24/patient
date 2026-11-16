import { allIranRedirect, allIranRedirectDestination, emptyTextSegmentRedirect } from './allIranRedirect';

describe('/s/ir/ redirect keeps the search', () => {
  it('keeps the text and the online-visit filter (owner case: «روماتولوژی» online)', () => {
    const dest = allIranRedirectDestination({ params: ['ir'], text: 'روماتولوژی', turn_type: 'consult' });
    const url = new URL(dest, 'https://www.paziresh24.com');
    expect(url.pathname).toBe('/s/');
    expect(url.searchParams.get('text')).toBe('روماتولوژی');
    expect(url.searchParams.get('turn_type')).toBe('consult');
    expect(url.searchParams.has('params')).toBe(false);
  });

  it('keeps repeated params and the origin ref', () => {
    const url = new URL(allIranRedirectDestination({ params: ['ir'], ref: 'search_suggestion_box', a: ['1', '2'] }), 'https://x');
    expect(url.searchParams.getAll('a')).toEqual(['1', '2']);
    expect(url.searchParams.get('ref')).toBe('search_suggestion_box');
  });

  it('stays the bare /s for the bare /s/ir/ (today’s redirect, unchanged)', () => {
    expect(allIranRedirectDestination({ params: ['ir'] })).toBe('/s');
  });
  it('is temporary, so no browser keeps it (a cached permanent redirect cannot be fixed from the server)', () => {
    expect(allIranRedirect({ params: ['ir'], text: 'روماتولوژی' }).permanent).toBe(false);
    expect(allIranRedirect({ params: ['ir'] }).permanent).toBe(false);
  });
});

describe('empty free-text segment (/s/<city>/q-/) is dropped, not sent to search-service (400 -> 503 page)', () => {
  it('/s/ir/q-/ goes to /s (through the all-Iran redirect), keeping the query', () => {
    expect(emptyTextSegmentRedirect({ params: ['ir', 'q-'] })).toEqual({ destination: '/s', permanent: false });
    const r = emptyTextSegmentRedirect({ params: ['ir', 'q-'], turn_type: 'consult' });
    expect(new URL(r!.destination, 'https://x').searchParams.get('turn_type')).toBe('consult');
    expect(r!.permanent).toBe(false);
  });
  it('a city keeps its page; whitespace-only text counts as empty', () => {
    expect(emptyTextSegmentRedirect({ params: ['tehran', 'q- '] })).toEqual({ destination: '/s/tehran/', permanent: false });
    expect(emptyTextSegmentRedirect({ params: ['tehran', 'q-', 'dentist'], a: '1' })).toEqual({ destination: '/s/tehran/dentist/?a=1', permanent: false });
  });
  it('leaves real searches and other routes alone', () => {
    expect(emptyTextSegmentRedirect({ params: ['ir', 'q-دندانپزشک'] })).toBeNull();
    expect(emptyTextSegmentRedirect({ params: ['tehran', 'dentist'] })).toBeNull();
    expect(emptyTextSegmentRedirect({})).toBeNull();
  });
});
