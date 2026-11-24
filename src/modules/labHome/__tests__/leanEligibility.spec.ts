import { isLeanHomeRequest, isLeanTheme } from '../leanEligibility';

// theme-config:www.paziresh24.com as served by GrowthBook (2026-11-19)
const MAIN_HOST = {
  oauth: false,
  homePageShortcuts: false,
  shortcuts: [{ title: 'پشتیبانی', link: 'https://support.paziresh24.com', icon: 'x.png', badge_text: 'ارتباط سریع' }],
};
// theme-config:hums.paziresh24.com (a partner)
const PARTNER = {
  partnerKey: 'hums',
  showSideBar: false,
  partnerTitle: 'نوبت دهی متمرکز',
  footerType: 'compact',
  showConsultServices: false,
};

describe('lean home eligibility', () => {
  it('serves the main host (only client-read keys differ from the defaults)', () => {
    expect(isLeanTheme(MAIN_HOST)).toBe(true);
    expect(isLeanTheme({ ...MAIN_HOST, oauth: true })).toBe(true);
    expect(isLeanTheme({})).toBe(true);
    expect(isLeanTheme(undefined)).toBe(true);
  });
  it('falls back to the full home for partner hosts and any drawn key that differs', () => {
    expect(isLeanTheme(PARTNER)).toBe(false);
    expect(isLeanTheme({ showConsultServices: false })).toBe(false);
    expect(isLeanTheme({ showSideBar: false })).toBe(false);
    expect(isLeanTheme({ menuNavigation: [{ label: 'x', type: 'main_menu', link: '/' }] })).toBe(false);
    expect(isLeanTheme({ homePageShortcuts: true })).toBe(false);
    expect(isLeanTheme({ backgroundImage: 'bg.jpg' })).toBe(false);
    // a key equal to its default is fine
    expect(isLeanTheme({ showSideBar: true, menuNavigation: [] })).toBe(true);
  });
  it('only Persian, never with ?partner:title', () => {
    expect(isLeanHomeRequest({ locale: 'fa', themeConfig: MAIN_HOST, query: {} })).toBe(true);
    expect(isLeanHomeRequest({ defaultLocale: 'fa', themeConfig: MAIN_HOST })).toBe(true);
    expect(isLeanHomeRequest({ locale: 'en', themeConfig: MAIN_HOST, query: {} })).toBe(false);
    expect(isLeanHomeRequest({ locale: 'fa', themeConfig: MAIN_HOST, query: { 'partner:title': 'x' } })).toBe(false);
    // the home-screen search widget: the full box opens the suggestions ready to type
    expect(isLeanHomeRequest({ locale: 'fa', themeConfig: MAIN_HOST, query: { suggest: '1' } })).toBe(false);
    expect(isLeanHomeRequest({ locale: 'fa', themeConfig: PARTNER, query: {} })).toBe(false);
  });
});
