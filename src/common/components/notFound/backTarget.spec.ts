import { backTarget, isOwnSite } from './backTarget';

const host = 'www.paziresh24.com';

describe('404 «بازگشت به صفحه قبل»', () => {
  it('goes back after a navigation inside the site', () => {
    expect(backTarget({ navType: 'client', prevPath: '/dr/x/', referrer: 'https://www.google.com/', host, historyLength: 3 })).toBe(
      'history',
    );
  });
  it('goes back when the page was opened from our own site', () => {
    expect(backTarget({ navType: 'hard', prevPath: '', referrer: 'https://www.paziresh24.com/s/tehran/', host, historyLength: 2 })).toBe(
      'history',
    );
    expect(backTarget({ navType: 'hard', referrer: 'https://paziresh24.com/', host, historyLength: 2 })).toBe('history');
  });
  it('sends a visitor from Google or another site to the search page', () => {
    expect(backTarget({ navType: 'hard', referrer: 'https://www.google.com/', host, historyLength: 2 })).toBe('search');
    expect(backTarget({ navType: 'hard', referrer: 'https://evilpaziresh24.com/', host, historyLength: 2 })).toBe('search');
  });
  it('sends a typed address or a fresh tab to the search page', () => {
    expect(backTarget({ navType: 'hard', referrer: '', host, historyLength: 5 })).toBe('search');
    expect(backTarget({ navType: 'hard', referrer: 'https://www.paziresh24.com/', host, historyLength: 1 })).toBe('search');
    expect(backTarget({ navType: 'client', prevPath: '/s/', host, historyLength: 1 })).toBe('search');
  });
  it('isOwnSite ignores garbage', () => {
    expect(isOwnSite('not a url', host)).toBe(false);
    expect(isOwnSite(undefined, host)).toBe(false);
  });
});
