/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/"}
 */
/**
 * A first GrowthBook arm given in the browser (owner 2026-11-16: «اگر کار درسته برو بالا دیگه … مواظب باش کار اشتباه و
 * بدی نباشه»). Measured 2026-11-16 (13:47–16:00 Tehran): of ~8,400 logged-in non-doctor visitors who searched, ~4,200 never
 * got an arm — almost all of them opened another page first (home ~600, a profile ~300, the app's home ~2,600) and searched
 * inside the app. The server decides only on a search page it draws; the browser only kept an arm it had been given.
 *
 * Now the very visitor the server would put in an arm (logged in, phone user agent, known not to be a doctor, no preview,
 * rollout live) takes, on that first search inside the app, the arm the browser's own copy of the live rules gives that
 * user — the same rules, seed and attributes as the server (`armInBrowser`, parity-tested in gbLive.spec.ts), so it is
 * the arm the server gives them on their next search page load too. The arm is decided once per page load and never
 * switches on screen.
 */
import {
  CARD_ARM_ATTR,
  CARD_ENTRY_ATTR,
  CARD_GB_COOKIE,
  CARD_GB_STICKY_ATTR,
  CARD_LEAK_ATTR,
  CARD_QA_ATTR,
  CARD_RING_ATTR,
  CARD_READY_ATTR,
  CARD_SSR_ATTR,
  CARD_SSR_GB_ATTR,
  CARD_TIMEOUT_ATTR,
  __resetCardArm,
  __setCardExpStart,
  cardUserId,
  cardUserIsDoctor,
  idPrint,
  noteCardUser,
  readCardView,
} from './experiment';
import { armInBrowser, conditionOnShared, ruleOnShared } from './cardExperimentClient';
import { CARD_FIXED_DEFAULT, __setCardFixed } from './experiment';

// the measured rollout's own path (before the fixed card, experiment.ts `cardFixed()`); the fixed card: fixedCard.spec.ts
beforeAll(() => __setCardFixed(null));
afterAll(() => __setCardFixed(CARD_FIXED_DEFAULT));

const USER = '123456';
const OTHER = '999999';

describe('a first search inside the app, no dcard_gb yet: the browser gives the arm GrowthBook gives this user', () => {
  const root = document.documentElement;
  const go = (path: string) => window.history.replaceState({}, '', path);
  type Arm = 'control' | 'design1' | 'design2' | 'out' | null;
  type Over = Partial<{
    userId: string | null;
    userDoctor: boolean | undefined;
    gbCookie: string | null;
    armCookie: string | null;
    doctorDevice: boolean;
    preview: boolean;
    phoneUa: boolean;
    gbLive: boolean | undefined;
  }>;
  const env = (over: Over = {}, gbArm: (id: string | number) => Arm = () => 'design1') => () => ({
    terminalId: 'clinic-1',
    isApp: false,
    doctorDevice: false,
    preview: false,
    phone: true,
    phoneUa: true,
    userId: USER,
    userDoctor: false,
    gbCookie: null,
    gbLive: true,
    gbArm: gbArm as never,
    ...over,
  });
  const ATTRS = [CARD_QA_ATTR, CARD_RING_ATTR, CARD_ARM_ATTR, CARD_READY_ATTR, CARD_TIMEOUT_ATTR, CARD_ENTRY_ATTR, CARD_SSR_ATTR, CARD_SSR_GB_ATTR, CARD_GB_STICKY_ATTR, CARD_LEAK_ATTR];
  const clean = () => {
    __resetCardArm();
    ATTRS.forEach(a => root.removeAttribute(a));
    document.cookie = `${CARD_GB_COOKIE}=; path=/; max-age=0`;
    document.cookie = 'dcard_ring=; path=/; max-age=0';
  };
  beforeEach(() => {
    __setCardExpStart(null); // as shipped: no code window, only GrowthBook
    clean();
    go('/s/tehran/psychiatry/');
  });
  afterEach(() => {
    clean();
    jest.restoreAllMocks();
    go('/');
  });

  it('a design: drawn here in that arm, the list hidden until its cards are drawn, dcard_gb written for this user', () => {
    expect(readCardView(env({}, () => 'design2'), true)).toEqual({ arm: 'design2', held: false, entry: false });
    expect(root.getAttribute(CARD_ARM_ATTR)).toBe('design2');
    expect(root.hasAttribute(CARD_SSR_GB_ATTR)).toBe(true);
    expect(root.hasAttribute(CARD_GB_STICKY_ATTR)).toBe(true);
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(false); // hidden until drawn (the usual failsafe), as for dcard_gb
    expect(document.cookie).toContain(`${CARD_GB_COOKIE}=design2.${idPrint(USER)}`);
  });

  it('control: tagged control (today’s card), nothing hidden, dcard_gb written', () => {
    expect(readCardView(env({}, () => 'control'), true).arm).toBe('control');
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
    expect(document.cookie).toContain(`${CARD_GB_COOKIE}=control.${idPrint(USER)}`);
  });

  it('the rules give no arm (out) or no answer (not loaded, error): today’s card, nothing written', () => {
    for (const answer of ['out', null] as Arm[]) {
      clean();
      go('/s/zahedan/');
      expect(readCardView(env({}, () => answer), true).arm).toBeNull();
      expect(document.cookie).not.toContain(`${CARD_GB_COOKIE}=`);
      expect(root.hasAttribute(CARD_GB_STICKY_ATTR)).toBe(false);
      expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
    }
  });

  it('never for anyone the server would not arm: the rules are not even asked', () => {
    const gbArm = jest.fn(() => 'design1' as const);
    const cases: Over[] = [
      { userDoctor: true }, // a doctor
      { userDoctor: undefined }, // not known yet whether a doctor
      { userId: null }, // logged out / not loaded
      { userId: '' },
      { doctorDevice: true },
      { preview: true },
      { phoneUa: false }, // desktop, tablet, the old app web view (the server's own user-agent test)
      { gbLive: false }, // a stop: production off ⇒ no rules
      { gbLive: undefined }, // the browser's GrowthBook not loaded
    ];
    for (const c of cases) {
      clean();
      go('/s/qom/');
      expect([c, readCardView(env(c, gbArm), true).arm]).toEqual([c, null]);
      expect(document.cookie).not.toContain(`${CARD_GB_COOKIE}=`);
    }
    expect(gbArm).not.toHaveBeenCalled();
  });

  it('a QA look keeps its own arm and never asks the rules', () => {
    const gbArm = jest.fn(() => 'design2' as const);
    readCardView(env({ armCookie: 'qa_design1' }, gbArm), true);
    expect(gbArm).not.toHaveBeenCalled();
    expect(document.cookie).not.toContain(`${CARD_GB_COOKIE}=`);
  });

  it('another account logged in on the same page load (no reload): its new searches are not shown in the first user’s arm', () => {
    expect(readCardView(env({}, () => 'design2'), true).arm).toBe('design2');
    go('/s/mashhad/');
    expect(readCardView(env({ userId: OTHER }, () => 'design1'), true).arm).toBeNull();
    // the same user again, or the user store between answers (unknown): the arm stays, nothing blinks
    go('/s/shiraz/');
    expect(readCardView(env({}, () => 'design2'), true).arm).toBe('design2');
    go('/s/tabriz/');
    expect(readCardView(env({ userId: null }, () => 'design2'), true).arm).toBe('design2');
  });

  it('decided once per page load: later searches stay in it, even if the rules would answer otherwise; nothing switches', () => {
    let answer: Arm = 'design1';
    const gbArm = jest.fn(() => answer);
    expect(readCardView(env({}, gbArm), true).arm).toBe('design1');
    answer = 'design2';
    go('/s/mashhad/dermatology/');
    expect(readCardView(env({}, gbArm), true).arm).toBe('design1');
    go('/s/tehran/psychiatry/');
    expect(readCardView(env({}, gbArm), true).arm).toBe('design1');
    expect(gbArm).toHaveBeenCalledTimes(1);
  });

  it('another user’s dcard_gb on this phone (account switch): this user takes their own arm, never the other’s', () => {
    const asked: unknown[] = [];
    const cookie = `design2.${idPrint(OTHER)}`;
    expect(readCardView(env({ gbCookie: cookie }, id => (asked.push(id), 'control')), true).arm).toBe('control');
    expect(asked).toEqual([USER]);
    expect(document.cookie).toContain(`${CARD_GB_COOKIE}=control.${idPrint(USER)}`);
  });

  it('a visitor dcard_gb already holds keeps the existing path (live rules over the cookie), asked once', () => {
    const gbArm = jest.fn(() => 'design2' as const);
    expect(readCardView(env({ gbCookie: `design2.${idPrint(USER)}` }, gbArm), true).arm).toBe('design2');
    expect(gbArm).toHaveBeenCalledTimes(1);
  });

  it('not a search page: never decided there', () => {
    const gbArm = jest.fn(() => 'design1' as const);
    go('/dr/someone/');
    expect(readCardView(env({}, gbArm), true).arm).toBeNull();
    expect(gbArm).not.toHaveBeenCalled();
  });
});

describe('conditionOnShared: the browser answers only for rules on attributes the server sets the same way', () => {
  it('today’s rules (coverage blocks, force lists on user_id) pass; a url, saved group or other attribute does not', () => {
    const block = { device: 'mobile', is_doctor: false, logged_in: true };
    expect(conditionOnShared(undefined)).toBe(true);
    expect(conditionOnShared(block)).toBe(true);
    expect(conditionOnShared({ ...block, user_id: { $in: [1, 2] } })).toBe(true);
    expect(conditionOnShared({ $and: [block, { user_id: { $nin: [3] } }] })).toBe(true);
    expect(conditionOnShared({ ...block, url: { $regex: '/s/tehran' } })).toBe(false);
    expect(conditionOnShared({ ...block, city: 'tehran' })).toBe(false);
    expect(conditionOnShared({ user_id: { $inGroup: 'g1' } })).toBe(false);
    expect(conditionOnShared('x')).toBe(false);
  });
  it('a rule hashed on another attribute, with prerequisites or filters: no answer either', () => {
    expect(ruleOnShared({ coverage: 0.5, hashAttribute: 'user_id', condition: { logged_in: true } })).toBe(true);
    expect(ruleOnShared({ force: 'design1', condition: { user_id: { $in: [1] } } })).toBe(true);
    expect(ruleOnShared({ coverage: 0.5, hashAttribute: 'terminal_id' })).toBe(false);
    expect(ruleOnShared({ coverage: 0.5, hashAttribute: 'user_id', fallbackAttribute: 'id' })).toBe(false);
    expect(ruleOnShared({ force: 'design1', parentConditions: [{ id: 'x', condition: { value: true } }] })).toBe(false);
    expect(ruleOnShared({ force: 'design1', filters: [{ seed: 'x', ranges: [[0, 0.5]] }] })).toBe(false);
    expect(ruleOnShared(null)).toBe(false);
  });
  it('armInBrowser gives no answer when a rule is conditioned on anything else', () => {
    const gb = { ready: true, getFeatures: () => ({ 'search:doctor-card-rollout': { defaultValue: 'off', rules: [{ force: 'design1', condition: { url: { $regex: 'x' } } }] } }) };
    expect(armInBrowser('5', gb as never)).toBeNull();
    const ok = { ready: true, getFeatures: () => ({ 'search:doctor-card-rollout': { defaultValue: 'off', rules: [{ force: 'design1', condition: { logged_in: true } }] } }) };
    expect(armInBrowser('5', ok as never)).toBe('design1');
  });
});

describe('noteCardUser: the user and whether a doctor, as the search page loaded them', () => {
  afterEach(() => noteCardUser(null));
  it('keeps the doctor flag only with a user, only when it is known', () => {
    noteCardUser(USER, false);
    expect([cardUserId(), cardUserIsDoctor()]).toEqual([USER, false]);
    noteCardUser(USER, true);
    expect(cardUserIsDoctor()).toBe(true);
    noteCardUser(USER);
    expect(cardUserIsDoctor()).toBeNull();
    noteCardUser(null, false);
    expect([cardUserId(), cardUserIsDoctor()]).toEqual([null, null]);
  });
});
