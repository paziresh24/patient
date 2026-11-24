import { searchForPersonId } from './visitPricePreview';

// the family member chosen in the new filters' «نوبت برای چه کسی؟» reaches the booking step only in the owner's personal
// preview (?filter_sheet_navid=1) — never for anyone else, rollout visitors included
describe('searchForPersonId', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.cookie = 'filter_sheet_navid=; path=/; max-age=0';
    window.history.replaceState({}, '', '/');
  });

  it('is undefined without the personal preview, even with a person kept', () => {
    window.localStorage.setItem('search_for_person', JSON.stringify({ key: '42', name: 'سارا' }));
    expect(searchForPersonId()).toBeUndefined();
  });

  it('returns the kept person in the personal preview', () => {
    window.localStorage.setItem('search_for_person', JSON.stringify({ key: '42', name: 'سارا' }));
    window.localStorage.setItem('filter_sheet_navid', 'on');
    expect(searchForPersonId()).toBe('42');
  });

  it('is undefined for the account holder', () => {
    window.localStorage.setItem('filter_sheet_navid', 'on');
    expect(searchForPersonId()).toBeUndefined();
  });
});
