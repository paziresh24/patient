/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/psychiatry/"}
 */
/**
 * The card rollout's rule and the factor-modal list live in the code (owner 2026-11-22: «من فقط میخوام همه چیو بیارم تو
 * کد»): the site does exactly what it did with GrowthBook's `search:doctor-card-rollout` = `global:design2:blue` (phones,
 * patients and doctors: «زیرِ هم» with the blue ring; desktop: today's card; a logged-out page: the two-card copy), and
 * turning the rule off in GrowthBook — or GrowthBook not loading at all — changes nothing.
 */
import { CARD_ROLLOUT_FEATURE, CARD_ROLLOUT_IN_CODE, __resetMeBreaker, cardAnonFor, codeCardGrowthBook, gbAnonGlobal, gbCardArm, type MeUser } from './gbArm';
import { armInBrowser, globalArmInBrowser, ringInBrowser, rolloutLiveInBrowser } from './cardExperimentClient';
import { FACTOR_MODAL_SLUGS, globalCardOfRules } from './experiment';

// the app's own GrowthBook in the browser: rule turned off (no rules) and not even loaded — the card must not care
jest.mock('@/common/growthbook/client', () => ({ growthbook: { ready: false, getFeatures: () => ({}) } }));

const PHONE = 'Mozilla/5.0 (Linux; Android 13; SM-A515F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const patient: MeUser = { id: 123456, provider: { job_title: null, centers: [] } };
const doctor: MeUser = { id: 777, provider: { job_title: 'doctor', centers: [] } };
const base = (over: Record<string, unknown> = {}) =>
  ({
    growthbook: codeCardGrowthBook(),
    host: 'www.paziresh24.com',
    userAgent: PHONE,
    cookies: { token: 'tok-1' },
    query: {},
    me: jest.fn(async () => patient),
    ...over,
  } as Parameters<typeof gbCardArm>[0]);

beforeEach(() => __resetMeBreaker());

describe('the rule in the code is the one GrowthBook served on 2026-11-22', () => {
  it('force global:design2:blue for everyone (first rule, no condition), factor-modal list empty', () => {
    expect(CARD_ROLLOUT_IN_CODE).toEqual({ defaultValue: 'off', rules: [{ force: 'global:design2:blue' }] });
    expect(globalCardOfRules(CARD_ROLLOUT_IN_CODE.rules)).toEqual({ arm: 'design2', ring: 'blue' });
    expect(FACTOR_MODAL_SLUGS).toEqual([]);
  });
});

describe('server: the arm from the code, never from the request\'s GrowthBook', () => {
  it('a logged-in phone (patient or doctor): design2 with the blue ring, whole-platform mode', async () => {
    expect(await gbCardArm(base())).toMatchObject({ arm: 'design2', ring: 'blue', global: true, userId: '123456' });
    expect(await gbCardArm(base({ cookies: { token: 'tok-2' }, me: jest.fn(async () => doctor) }))).toMatchObject({ arm: 'design2', ring: 'blue' });
  });
  it('a desktop or a logged-out request: no logged-in arm (desktop keeps today\'s card; logged out is the two-card copy)', async () => {
    expect(await gbCardArm(base({ userAgent: DESKTOP }))).toBeNull();
    expect(await gbCardArm(base({ cookies: {} }))).toBeNull();
    expect(gbAnonGlobal({ growthbook: codeCardGrowthBook(), host: 'www.paziresh24.com', cookies: {}, query: {} })).toEqual({ arm: 'design2', ring: 'blue' });
    expect(gbAnonGlobal({ growthbook: codeCardGrowthBook(), host: 'www.paziresh24.com', cookies: { token: 'x' }, query: {} })).toBeNull();
  });
  it('previews and other hosts stay out, as before', async () => {
    expect(await gbCardArm(base({ query: { doctor_card_live: 'icon' } }))).toBeNull();
    expect(await gbCardArm(base({ host: 'p24-patient.darkube.app' }))).toBeNull();
    expect(gbAnonGlobal({ growthbook: codeCardGrowthBook(), host: 'www.paziresh24.com', cookies: {}, query: { visit_price_preview: '1' } })).toBeNull();
  });
  it('the code GrowthBook holds only the rollout rule and never touches anything else', () => {
    const g = codeCardGrowthBook();
    expect(g.ready).toBe(true);
    expect(Object.keys(g.getFeatures?.() ?? {})).toEqual([CARD_ROLLOUT_FEATURE]);
    expect(g.getFeatureValue?.('search-online-visit-factor-modal', 'fallback')).toBe('fallback');
  });
});

describe('browser: the same rule, with the app\'s GrowthBook off and not loaded', () => {
  it('whole-platform mode, live, design2 + blue for any user', () => {
    expect(globalArmInBrowser()).toEqual({ arm: 'design2', ring: 'blue' });
    expect(rolloutLiveInBrowser()).toBe(true);
    expect(armInBrowser('123456')).toBe('design2');
    expect(armInBrowser(777)).toBe('design2');
    expect(ringInBrowser('123456')).toBe('blue');
  });
});

describe('the page the server draws is the same as with GrowthBook\'s rule of 2026-11-22', () => {
  // GrowthBook's real payload for the feature, read from the SDK endpoint on 2026-11-22 (abridged after the first rule: the
  // first rule is `{"force": "global:design2:blue"}` exactly — no condition, coverage, filters or prerequisites — so the later
  // rules never apply)
  const LIVE = {
    defaultValue: 'off',
    rules: [
      { force: 'global:design2:blue' },
      { condition: { logged_in: true, device: 'mobile', is_doctor: false, user_id: { $in: [187184, 4650831] } }, force: 'design1' },
      { condition: { logged_in: true, device: 'mobile', is_doctor: false }, force: 'design1', coverage: 0.0099, hashAttribute: 'user_id' },
    ],
  };
  const liveGb = () => {
    const { GrowthBook } = jest.requireActual('@growthbook/growthbook-react');
    const g = new GrowthBook({ features: { [CARD_ROLLOUT_FEATURE]: LIVE, 'search-online-visit-factor-modal': { defaultValue: [] } } });
    return g;
  };
  const { cardSsrFor } = jest.requireActual('./ssr') as typeof import('./ssr');
  const NOW = 1_795_000_000_000;
  const reads = { get: async () => null, channels: async () => [], presence: async () => [], now: NOW };
  const page = async (gbOf: () => unknown, factorModalSlugs: unknown, req: { userAgent: string; cookies: Record<string, string | undefined>; doctor?: boolean }) => {
    __resetMeBreaker();
    const common = { host: 'www.paziresh24.com', cookies: req.cookies, query: {} };
    const gbArm = await gbCardArm({ ...common, growthbook: gbOf(), userAgent: req.userAgent, me: jest.fn(async () => (req.doctor ? doctor : patient)) });
    const anon = gbAnonGlobal({ ...common, growthbook: gbOf() });
    return cardSsrFor({ ...common, searchData: { search: { result: [] } }, factorModalSlugs, gb: gbArm, anon, ...reads });
  };
  const CASES: Array<{ name: string; userAgent: string; cookies: Record<string, string | undefined>; doctor?: boolean }> = [
    { name: 'logged-out phone', userAgent: PHONE, cookies: {} },
    { name: 'logged-out desktop', userAgent: DESKTOP, cookies: {} },
    { name: 'logged-in phone', userAgent: PHONE, cookies: { token: 'tok-9' } },
    { name: 'logged-in doctor phone', userAgent: PHONE, cookies: { token: 'tok-doc' }, doctor: true },
    { name: 'logged-in desktop', userAgent: DESKTOP, cookies: { token: 'tok-9' } },
  ];
  it.each(CASES)('$name: identical page props', async ({ userAgent, cookies, doctor: isDoctor }) => {
    const live = liveGb();
    await live.loadFeatures?.().catch?.(() => undefined);
    const before = await page(() => live, live.getFeatureValue('search-online-visit-factor-modal', []), { userAgent, cookies, doctor: isDoctor });
    const after = await page(() => codeCardGrowthBook(), [...FACTOR_MODAL_SLUGS], { userAgent, cookies, doctor: isDoctor });
    // `meMs` is how long the login lookup took (a measurement, not part of the drawn page)
    const timeless = (p: unknown) => JSON.parse(JSON.stringify(p ?? null).replace(/"meMs":\d+/g, '"meMs":0'));
    expect(timeless(after)).toEqual(timeless(before));
  });
  it('the cases above cover the three pages of today: two-card (logged out), design2 (logged-in phone), today\'s card (logged-in desktop)', async () => {
    const out = await page(() => codeCardGrowthBook(), [], { userAgent: DESKTOP, cookies: {} });
    expect(out).toMatchObject({ arm: 'design2', dual: true, global: true, ring: 'blue' });
    expect(await page(() => codeCardGrowthBook(), [], { userAgent: PHONE, cookies: { token: 't' } })).toMatchObject({ arm: 'design2', gb: true, ring: 'blue' });
    expect(await page(() => codeCardGrowthBook(), [], { userAgent: DESKTOP, cookies: { token: 't' } })).toBeNull();
  });
});

describe('a logged-in phone whose user lookup gives no answer (2026-11-23: a slow lookup drew a logged-in iPhone the old card)', () => {
  const { cardSsrFor } = jest.requireActual('./ssr') as typeof import('./ssr');
  const reads = { get: async () => null, channels: async () => [], presence: async () => [], now: 1_795_000_000_000 };
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const IOS_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
  // the page's own wiring ([[...params]].tsx): the lookup runs alongside the search, the two-card copy is decided up front
  const drawn = async (userAgent: string, me: jest.Mock, cookies: Record<string, string | undefined> = { token: 'tok-slow' }) => {
    __resetMeBreaker();
    const common = { host: 'www.paziresh24.com', cookies, query: {} };
    const gb = await gbCardArm({ ...common, growthbook: codeCardGrowthBook(), userAgent, me, waitMs: 20 });
    const anon = cardAnonFor({ ...common, growthbook: codeCardGrowthBook(), userAgent });
    return cardSsrFor({ ...common, searchData: { search: { result: [] } }, factorModalSlugs: [], gb, anon, ...reads });
  };
  const slow = () => jest.fn(() => new Promise<MeUser>(r => setTimeout(() => r(patient), 200)));
  const failing = () => jest.fn(async () => Promise.reject(new Error('ECONNRESET')));
  it.each([
    ['slower than the deadline', slow],
    ['failed', failing],
    ['not a login (401)', () => jest.fn(async () => null)],
  ])('lookup %s: «زیرِ هم» with the blue ring (the two-card copy; the phone shows the new card), never today\'s card', async (_, me) => {
    for (const ua of [IPHONE, PHONE]) expect(await drawn(ua, me())).toMatchObject({ arm: 'design2', dual: true, ring: 'blue' });
  });
  it('a known user keeps its own arm (one card, not the two-card copy)', async () => {
    expect(await drawn(IPHONE, jest.fn(async () => patient))).toMatchObject({ arm: 'design2', gb: true, ring: 'blue' });
    expect(await drawn(IPHONE, jest.fn(async () => patient))).not.toHaveProperty('dual');
  });
  it('the apps\' old web views stay on today\'s card, also when the lookup fails', async () => {
    expect(await drawn(IOS_APP, failing())).toBeNull();
  });
  it('a logged-in desktop gets the two-card copy (the desktop split, owner 2026-11-23): the browser shows one of the two', async () => {
    expect(await drawn(DESKTOP, failing())).toMatchObject({ arm: 'design2', dual: true, global: true });
  });
  it('previews and other hosts stay out', () => {
    const args = { growthbook: codeCardGrowthBook(), host: 'www.paziresh24.com', userAgent: IPHONE, cookies: { token: 't' }, query: {} };
    expect(cardAnonFor(args)).toEqual({ arm: 'design2', ring: 'blue' });
    expect(cardAnonFor({ ...args, query: { doctor_card_live: 'stack' } })).toBeNull();
    expect(cardAnonFor({ ...args, cookies: { token: 't', visit_price_preview: 'on' } })).toBeNull();
    expect(cardAnonFor({ ...args, host: 'p24-patient.darkube.app' })).toBeNull();
  });
});
