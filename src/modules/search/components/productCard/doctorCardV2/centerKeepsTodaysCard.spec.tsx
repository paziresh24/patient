/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/center/%D8%A8%DB%8C%D9%85%D8%A7%D8%B1%D8%B3%D8%AA%D8%A7%D9%86/"}
 */
/**
 * A clinic page on www (`/center/<slug>`) keeps today's card for everyone (Mohammad 2026-11-23: «سایت مراکز و صفحشون که
 * همون قبلی باشه»): opened directly or reached from a search in «زیرِ هم» by an in-app click, phone or desktop, logged in or
 * not. The rule in the code (`global:design2:blue`) does not reach it.
 */
import { __resetDoctorPresenceCache } from '@/modules/search/hooks/useDoctorPresence';
import { __resetDoctorCardLiveFlag, __resetDoctorCardV2Flag } from './config';
import { CARD_ARM_ATTR, CENTER_CARD_ROLLOUT_ON, __resetCardArm, centerCardChoice, idPrint } from './experiment';
import { globalArmInBrowser } from './cardExperimentClient';
import { codeCardGrowthBook, gbCardArm, __resetMeBreaker } from './gbArm';
import { DESKTOP, PHONE, clearHtml, drawList, leftBySearch, runPrePaint, setPhoneLayout } from './centerAndHostsKeepTodaysCard.shared';

jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, pathname: '/center/[slug]', asPath: '/center/x/' }) }));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureValue: (_id: string, fallback: unknown) => fallback,
}));
jest.mock('next/dynamic', () => (loader: () => unknown, opts?: { ssr?: boolean; loading?: () => unknown }) => {
  if (opts?.ssr !== false && String(loader).includes('doctorCardV2/doctorCardV2')) return require('./doctorCardV2').DoctorCardV2;
  return () => (opts?.loading ? (opts.loading as () => JSX.Element)() : null);
});

beforeEach(() => {
  __resetDoctorCardV2Flag();
  __resetDoctorCardLiveFlag();
  __resetDoctorPresenceCache();
  __resetCardArm();
  __resetMeBreaker();
  clearHtml();
  window.localStorage.clear();
  (global as unknown as { fetch: unknown }).fetch = jest.fn(() => Promise.resolve({ ok: true, json: async () => [] }));
});

const choice = (over: Partial<Parameters<typeof centerCardChoice>[0]> = {}) =>
  centerCardChoice({ pathname: window.location.pathname, search: '', doctorDevice: false, preview: false, phone: true, phoneUa: true, gbLive: true, globalArm: globalArmInBrowser(), ...over });

describe('www clinic page: today\'s card, whatever the rule in the code says', () => {
  it('the clinic page\'s own switch is off, and the rule in the code (design2, blue) does not turn it on', () => {
    expect(CENTER_CARD_ROLLOUT_ON).toBe(false);
    expect(globalArmInBrowser()).toEqual({ arm: 'design2', ring: 'blue' }); // the rule is there…
    // …and every visitor of the clinic page still gets today's card: logged out, a patient, a doctor, desktop, a user kept from search
    expect(choice()).toBeNull();
    expect(choice({ userId: 5, userDoctor: false })).toBeNull();
    expect(choice({ userId: 5, userDoctor: true })).toBeNull();
    expect(choice({ phone: false, phoneUa: false })).toBeNull();
    expect(choice({ userId: 5, userDoctor: false, gbCookie: `design2.${idPrint(5)}`, gbArm: () => 'design2', gbRing: () => 'blue' })).toBeNull();
  });

  it('the clinic page draws no server card: a desktop login gets no arm either', async () => {
    expect(await gbCardArm({ growthbook: codeCardGrowthBook(), host: 'www.paziresh24.com', userAgent: DESKTOP, cookies: { token: 't' }, query: {} })).toBeNull();
  });

  it('pre-paint script on a clinic page load (no marker): no arm, nothing hidden, no cookie — phone and desktop', () => {
    for (const ua of [PHONE, DESKTOP]) {
      const { attrs, cookie } = runPrePaint({ hostname: 'www.paziresh24.com', ua });
      expect(attrs[CARD_ARM_ATTR] ?? '').toBe('');
      expect('data-dcard-ready' in attrs).toBe(true);
      expect(cookie).toBe('');
    }
  });

  it.each([
    ['opened directly, a phone', false, true],
    ['opened directly, a desktop', false, false],
    ['reached from a search in «زیرِ هم» by an in-app click, a phone', true, true],
    ['reached from a search in «زیرِ هم» by an in-app click, a desktop', true, false],
  ])('%s: the doctors list draws today\'s card', (_, fromSearch, phone) => {
    setPhoneLayout(phone);
    if (fromSearch) leftBySearch();
    const { container } = drawList(choice({ phone, phoneUa: phone }) as never);
    expect(container.querySelector('[data-doctor-card-v2]')).toBeNull();
    expect(container.textContent).toContain('دکتر الف');
  });
});
