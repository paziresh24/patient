/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/"}
 */
/**
 * Whole-platform mode (owner 2026-11-19, the hourly test: «فول رول اوت برای کللل پلتفرم چه ورود چه ناورود ولی هنوز پزشکان و
 * دسکتاپ نیستند … هرکدوم 2 ساعت پشت هم»). One GrowthBook rule, first in `search:doctor-card-rollout`: force
 * `global:<arm>[:<ring>]`. Logged in: the server draws that arm for the login (as today). Logged out: the CDN shares one
 * copy between phones, desktops and crawlers, so the server draws both cards and the pre-paint script shows one.
 * Off (no such first rule, e.g. today's 10/45/45 hash rules): everything exactly as before.
 */
import ProductCard from '.plasmic/ProductCard';
import { __resetDoctorPresenceCache } from '@/modules/search/hooks/useDoctorPresence';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { CardSsrContext, armInBrowser, globalArmInBrowser, ringInBrowser, type CardSsr } from './cardExperimentClient';
import { __resetDoctorCardLiveFlag, __resetDoctorCardV2Flag } from './config';
import { DESKTOP_GRID_CSS } from './desktopGrid';
import {
  CARD_ARM_ATTR,
  CARD_DUAL_ATTR,
  CARD_DUAL_BOX_ATTR,
  CARD_DUAL_CSS,
  CARD_GLOBAL_ATTR,
  CARD_READY_ATTR,
  CARD_RING_ATTR,
  CARD_SSR_ATTR,
  CARD_SSR_DUAL_ATTR,
  CARD_SSR_GLOBAL_ATTR,
  __resetCardArm,
  cardArmScript,
  centerCardChoice,
  globalCardOfRules,
  hiddenDualBox,
  parseGlobalCardValue,
  readCardView,
  ssrCardArm,
} from './experiment';
import { __resetRismanCache } from './gate';
import { CARD_ROLLOUT_FEATURE, __resetMeBreaker, gbAnonGlobal, gbCardArm, type MeUser } from './gbArm';
import { __resetSsrBreaker, cardSsrFor } from './ssr';
import { CARD_FIXED_DEFAULT, __setCardFixed } from './experiment';

// the measured rollout's own path (before the fixed card, experiment.ts `cardFixed()`); the fixed card: fixedCard.spec.ts
beforeAll(() => __setCardFixed(null));
afterAll(() => __setCardFixed(CARD_FIXED_DEFAULT));

Object.assign(global, { TextEncoder: require('util').TextEncoder, TextDecoder: require('util').TextDecoder });
const { renderToString } = require('react-dom/server') as typeof import('react-dom/server');

jest.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureValue: (id: string, fallback: unknown) => (id === 'search-online-visit-factor-modal' ? null : fallback),
  useGrowthBook: () => ({ ready: false, getApiInfo: () => ['https://gb', 'key'] }),
}));
jest.mock('next/dynamic', () => (loader: () => unknown, opts?: { ssr?: boolean; loading?: () => unknown }) => {
  const src = String(loader);
  if (opts?.ssr !== false && src.includes('doctorCardV2/doctorCardV2')) {
    return require('./doctorCardV2').DoctorCardV2;
  }
  const Loading = () => (opts?.loading ? (opts.loading as () => React.ReactElement)() : null);
  return Loading;
});

const PHONE = 'Mozilla/5.0 (Linux; Android 13; SM-A515F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const GLOBAL_RULE = { id: 'fr_global', force: 'global:design2:blue' };
/** today's live shape (10/45/45): hash rules on the user, nested coverages, conditions on the shared attributes */
const HASH_RULES = [
  { id: 'r1', force: 'control', coverage: 0.0999, hashAttribute: 'user_id', condition: { logged_in: true, device: 'mobile', is_doctor: false } },
  { id: 'r2', force: 'design1', coverage: 0.5499, hashAttribute: 'user_id', condition: { logged_in: true, device: 'mobile', is_doctor: false } },
  { id: 'r3', force: 'design2', coverage: 0.9999, hashAttribute: 'user_id', condition: { logged_in: true, device: 'mobile', is_doctor: false } },
];

describe('the whole-platform rule', () => {
  it('reads only `global:<arm>[:<ring>]`', () => {
    expect(parseGlobalCardValue('global:design2:blue')).toEqual({ arm: 'design2', ring: 'blue' });
    expect(parseGlobalCardValue('global:design1')).toEqual({ arm: 'design1', ring: null });
    expect(parseGlobalCardValue('global:control:blue')).toEqual({ arm: 'control', ring: null }); // control has no ring
    for (const v of ['design2', 'global:design3', 'global:design2:red', 'GLOBAL:design2', '', null, 3]) expect(parseGlobalCardValue(v)).toBeNull();
  });

  it('is on only as the FIRST rule, a force rule for everyone (no condition, full coverage)', () => {
    expect(globalCardOfRules([GLOBAL_RULE, ...HASH_RULES])).toEqual({ arm: 'design2', ring: 'blue' });
    expect(globalCardOfRules([{ ...GLOBAL_RULE, condition: {} }])).toEqual({ arm: 'design2', ring: 'blue' });
    expect(globalCardOfRules([{ ...GLOBAL_RULE, coverage: 1 }])).toEqual({ arm: 'design2', ring: 'blue' });
    expect(globalCardOfRules([...HASH_RULES, GLOBAL_RULE])).toBeNull(); // not first: GrowthBook would never reach it for most
    expect(globalCardOfRules([{ ...GLOBAL_RULE, condition: { logged_in: true } }])).toBeNull();
    expect(globalCardOfRules([{ ...GLOBAL_RULE, coverage: 0.5 }])).toBeNull();
    expect(globalCardOfRules([{ variations: ['global:design1', 'global:design2'] }])).toBeNull();
  });

  it("today's 10/45/45 rules are not whole-platform mode", () => {
    expect(globalCardOfRules(HASH_RULES)).toBeNull();
    expect(globalCardOfRules([])).toBeNull();
    expect(globalCardOfRules(undefined)).toBeNull();
  });
});

/** A GrowthBook double: `value` for the attributes set, `rules` as in the payload. */
const gb = (value: unknown, rules: unknown[], ready = true) => {
  let attrs: Record<string, unknown> = { url: 'https://www.paziresh24.com/s/tehran/psychiatry/' };
  return {
    ready,
    getFeatures: () => ({ [CARD_ROLLOUT_FEATURE]: { rules } }),
    getAttributes: () => attrs,
    setAttributes: jest.fn((a: Record<string, unknown>) => (attrs = a)),
    getFeatureValue: jest.fn((key: string, fallback: unknown) => (key === CARD_ROLLOUT_FEATURE ? value : fallback)),
  };
};
const patient: MeUser = { id: 123456, provider: { job_title: null, centers: [] } };
const doctor = { id: 99, provider: { job_title: 'doctor', centers: [{ id: 1 }] } } as unknown as MeUser;

describe('logged in: the server draws the mode for the login (gbCardArm)', () => {
  beforeEach(() => __resetMeBreaker());
  const args = (over: Record<string, unknown> = {}) =>
    ({
      growthbook: gb('global:design2:blue', [GLOBAL_RULE, ...HASH_RULES]),
      host: 'www.paziresh24.com',
      userAgent: PHONE,
      cookies: { token: 'tok-1' },
      query: {},
      me: jest.fn(async () => patient),
      ...over,
    } as unknown as Parameters<typeof gbCardArm>[0]);

  it("a patient's phone gets the mode's arm and ring, whatever their hash", async () => {
    expect(await gbCardArm(args())).toMatchObject({ arm: 'design2', ring: 'blue', userId: '123456', global: true });
  });
  it('a desktop stays on today’s card; a doctor’s phone gets the mode (owner 2026-11-21)', async () => {
    expect(await gbCardArm(args({ userAgent: DESKTOP }))).toBeNull();
    __resetMeBreaker();
    expect(await gbCardArm(args({ cookies: { token: 'tok-doc' }, me: jest.fn(async () => doctor) }))).toMatchObject({ arm: 'design2', global: true });
  });
  it('without the mode a doctor is still out', async () => {
    __resetMeBreaker();
    expect(await gbCardArm(args({ growthbook: gb('design1', HASH_RULES), cookies: { token: 'tok-doc2' }, me: jest.fn(async () => doctor) }))).toBeNull();
  });
  it('without the mode: the arm the hash rules give, not marked global (today)', async () => {
    const r = await gbCardArm(args({ growthbook: gb('design1', HASH_RULES) }));
    expect(r).toMatchObject({ arm: 'design1' });
    expect(r?.global).toBeUndefined();
  });
});

describe('logged out: the shared copy (gbAnonGlobal, cardSsrFor)', () => {
  const anonArgs = (over: Record<string, unknown> = {}) =>
    ({ growthbook: gb('off', [GLOBAL_RULE, ...HASH_RULES]), host: 'www.paziresh24.com', cookies: {}, query: {}, ...over } as Parameters<
      typeof gbAnonGlobal
    >[0]);

  it('a request without a login cookie gets the mode — never by its user agent (the CDN shares the copy)', () => {
    expect(gbAnonGlobal(anonArgs())).toEqual({ arm: 'design2', ring: 'blue' });
  });
  it('nothing for a login cookie, a preview or QA link, another host, GrowthBook not loaded, or no mode', () => {
    expect(gbAnonGlobal(anonArgs({ cookies: { token: 't' } }))).toBeNull();
    expect(gbAnonGlobal(anonArgs({ cookies: { gozargah_token: 't' } }))).toBeNull();
    for (const k of ['doctor_card_live', 'doctor_card_v2', 'visit_price_preview', 'dcard_qa']) expect(gbAnonGlobal(anonArgs({ query: { [k]: '1' } }))).toBeNull();
    expect(gbAnonGlobal(anonArgs({ host: 'partner.example' }))).toBeNull();
    expect(gbAnonGlobal(anonArgs({ growthbook: gb('off', [GLOBAL_RULE], false) }))).toBeNull();
    expect(gbAnonGlobal(anonArgs({ growthbook: gb('off', HASH_RULES) }))).toBeNull(); // today's rules
    expect(gbAnonGlobal(anonArgs({ growthbook: gb('off', []) }))).toBeNull();
  });

  const searchData = { search: { result: [{ _id: 'a1', slug: 'dr-a', url: '/dr/dr-a', actions: [{ title: 'ویزیت آنلاین' }, { title: 'نوبت‌دهی', outline: true }] }] } };
  const reads = { get: jest.fn(async () => null), channels: jest.fn(async () => ['secure_call']), presence: jest.fn(async () => []) };
  beforeEach(() => __resetSsrBreaker());

  it('a design: the server reads what the card needs and marks the copy as two-card', async () => {
    const r = await cardSsrFor({ host: 'www.paziresh24.com', query: {}, cookies: {}, searchData, factorModalSlugs: [], anon: { arm: 'design2', ring: 'blue' }, ...reads });
    expect(r).toMatchObject({ arm: 'design2', qa: false, dual: true, global: true, ring: 'blue' });
    expect(r?.gb).toBeUndefined();
    expect(r?.phoneCall).toEqual({ 'dr-a': true });
  });
  it('control: today’s page, nothing read, no key added', async () => {
    const r = await cardSsrFor({ host: 'www.paziresh24.com', query: {}, cookies: {}, searchData, factorModalSlugs: [], anon: { arm: 'control', ring: null }, ...reads });
    expect(r).toBeNull();
  });
  it('QA: `&dcard_qa_dual=1` draws the two-card copy of a design, marked QA (never counted), with the QA ring', async () => {
    expect(ssrCardArm({ host: 'www.paziresh24.com', qaParam: '2', now: 0, query: { dcard_qa: '2', dcard_qa_dual: '1' } })).toEqual({ arm: 'design2', qa: true, dual: true });
    expect(ssrCardArm({ host: 'www.paziresh24.com', qaParam: 'c', now: 0, query: { dcard_qa: 'c', dcard_qa_dual: '1' } })).toEqual({ arm: 'control', qa: true });
    const r = await cardSsrFor({ host: 'www.paziresh24.com', query: { dcard_qa: '1', dcard_qa_dual: '1', dcard_qa_ring: 'blue' }, cookies: {}, searchData, factorModalSlugs: [], ...reads });
    expect(r).toMatchObject({ arm: 'design1', qa: true, dual: true, ring: 'blue' });
    expect(r?.global).toBeUndefined();
  });
  it('a QA link wins; a GrowthBook arm (logged in) is never two-card', async () => {
    expect(ssrCardArm({ host: 'www.paziresh24.com', qaParam: '1', now: 0, anonGlobalArm: 'design2' })).toEqual({ arm: 'design1', qa: true });
    expect(ssrCardArm({ host: 'www.paziresh24.com', now: 0, gbArm: 'design1', anonGlobalArm: 'design2' })).toEqual({ arm: 'design1', qa: false, gb: true });
    const gbArm = { arm: 'design2' as const, userId: '1', experiment: null, variation: null, hash: null, meMs: 0, global: true as const, ring: 'blue' as const };
    const r = await cardSsrFor({ host: 'www.paziresh24.com', query: {}, cookies: { token: 't' }, searchData, factorModalSlugs: [], gb: gbArm, anon: { arm: 'design1', ring: null }, ...reads });
    expect(r).toMatchObject({ arm: 'design2', gb: true, global: true });
    expect(r?.dual).toBeUndefined();
  });
  it('without the mode: no key at all (today’s props, byte for byte)', async () => {
    expect(await cardSsrFor({ host: 'www.paziresh24.com', query: {}, cookies: {}, searchData, factorModalSlugs: [], anon: null, ...reads })).toBeNull();
  });
});

describe('the browser reads the mode from its own copy of the rules', () => {
  const browserGb = (rules: unknown[]) => ({ ready: true, getFeatures: () => ({ [CARD_ROLLOUT_FEATURE]: { rules } }) });
  it('armInBrowser maps `global:<arm>` like the server; ringInBrowser takes the mode’s ring', () => {
    expect(armInBrowser(123, browserGb([GLOBAL_RULE, ...HASH_RULES]) as never)).toBe('design2');
    expect(ringInBrowser(123, browserGb([GLOBAL_RULE, ...HASH_RULES]) as never)).toBe('blue');
    expect(globalArmInBrowser(browserGb([GLOBAL_RULE]) as never)).toEqual({ arm: 'design2', ring: 'blue' });
    expect(globalArmInBrowser(browserGb(HASH_RULES) as never)).toBeNull();
    expect(globalArmInBrowser({ ready: false } as never)).toBeNull();
  });
});

/** The pre-paint script on a page with the server's marker, in a fake document (as experiment.spec.ts does). */
const runScript = ({ ua = PHONE, mobile = true, storage = {}, search = '', cookie = '', marker }: {
  ua?: string;
  mobile?: boolean;
  storage?: Record<string, string>;
  search?: string;
  cookie?: string;
  marker: Record<string, string>;
}) => {
  const attrs: Record<string, string> = {};
  let jar = cookie;
  const doc = {
    get cookie() {
      return jar;
    },
    set cookie(v: string) {
      jar = v;
    },
    referrer: '',
    querySelector: (sel: string) => (sel.includes(CARD_SSR_ATTR) ? { getAttribute: (k: string) => marker[k] ?? null, hasAttribute: (k: string) => k in marker } : null),
    documentElement: {
      hasAttribute: (k: string) => k in attrs,
      setAttribute: (k: string, v: string) => (attrs[k] = v),
      removeAttribute: (k: string) => delete attrs[k],
      getAttribute: (k: string) => attrs[k] ?? null,
    },
  };
  const win = { localStorage: { getItem: (k: string) => storage[k] ?? null }, matchMedia: (q: string) => ({ matches: q === '(max-width: 767px)' ? mobile : false }) };
  // eslint-disable-next-line no-new-func
  new Function('document', 'window', 'location', 'navigator', 'setTimeout', cardArmScript())(doc, win, { hostname: 'www.paziresh24.com', search, protocol: 'https:' }, { userAgent: ua }, () => undefined);
  return attrs;
};
const DUAL_MARKER = { [CARD_SSR_ATTR]: 'design2', [CARD_SSR_DUAL_ATTR]: '', [CARD_SSR_GLOBAL_ATTR]: '', 'data-dcard-ssr-ring': 'blue' };

describe('pre-paint script on a two-card page', () => {
  it('a phone on the mobile layout: the design, at once (ready, nothing hidden, no leak)', () => {
    const a = runScript({ marker: DUAL_MARKER });
    expect(a[CARD_DUAL_ATTR]).toBe('m');
    expect(a[CARD_ARM_ATTR]).toBe('design2');
    expect(a[CARD_SSR_ATTR]).toBe('design2');
    expect(a[CARD_RING_ATTR]).toBe('blue');
    expect(CARD_READY_ATTR in a).toBe(true);
    expect(CARD_GLOBAL_ATTR in a).toBe(true);
    expect('data-dcard-leak' in a).toBe(false);
  });
  it('a doctor device on a phone: the design too (owner 2026-11-21)', () => {
    const a = runScript({ marker: DUAL_MARKER, storage: { 'doctor-home-device': '1' } });
    expect(a[CARD_DUAL_ATTR]).toBe('m');
    expect(a[CARD_ARM_ATTR]).toBe('design2');
  });
  it('a desktop, a tablet, a phone on a wide layout or a preview: today’s card, no arm', () => {
    for (const r of [
      { ua: DESKTOP },
      { mobile: false },
      { storage: { doctor_card_live: '1' } },
      { cookie: 'visit_price_preview=on' },
      { search: '?visit_price_preview=1' },
    ]) {
      const a = runScript({ marker: DUAL_MARKER, ...r });
      expect(a[CARD_DUAL_ATTR]).toBe('d');
      expect(a[CARD_ARM_ATTR]).toBe('');
      expect(CARD_RING_ATTR in a).toBe(false);
      expect(CARD_READY_ATTR in a).toBe(true);
      expect('data-dcard-leak' in a).toBe(false);
    }
  });
  it('a QA two-card page: the same choice, marked QA', () => {
    const a = runScript({ marker: { ...DUAL_MARKER, 'data-dcard-ssr-qa': '' } });
    expect(a[CARD_DUAL_ATTR]).toBe('m');
    expect(a[CARD_ARM_ATTR]).toBe('design2');
    expect('data-dcard-qa' in a).toBe(true);
    expect(runScript({ marker: { ...DUAL_MARKER, 'data-dcard-ssr-qa': '' }, ua: DESKTOP })[CARD_DUAL_ATTR]).toBe('d');
  });
  it('no JavaScript (a plain crawler): the CSS shows today’s card and hides the design', () => {
    expect(CARD_DUAL_CSS).toContain(`[${CARD_DUAL_BOX_ATTR}=m]{display:none}`);
    expect(CARD_DUAL_CSS).toContain(`html[${CARD_DUAL_ATTR}=m] [${CARD_DUAL_BOX_ATTR}=m]{display:contents}`);
    expect(CARD_DUAL_CSS).toContain(`html[${CARD_DUAL_ATTR}=m] [${CARD_DUAL_BOX_ATTR}=d]{display:none}`);
  });
  it('the desktop layout of the new card never turns on for a desktop that sees today’s card', () => {
    expect(DESKTOP_GRID_CSS).toContain(`html:not([${CARD_DUAL_ATTR}="d"]) [class*="PlasmicSearchResults_resultCardsVerticalStack2"]:has([data-doctor-card-v2])`);
  });
});

const resetHtml = () =>
  [CARD_ARM_ATTR, CARD_READY_ATTR, CARD_SSR_ATTR, CARD_DUAL_ATTR, CARD_GLOBAL_ATTR, CARD_RING_ATTR, 'data-dcard-entry', 'data-dcard-ssr-gb', 'data-dcard-gb-sticky'].forEach(a =>
    document.documentElement.removeAttribute(a),
  );

describe('a search inside the app (no pre-paint decision on this page load)', () => {
  beforeEach(() => {
    __resetCardArm();
    resetHtml();
  });
  const env = (over: Record<string, unknown> = {}) => () =>
    ({ isApp: false, doctorDevice: false, preview: false, phone: true, phoneUa: true, terminalId: 't', userId: null, gbLive: true, globalArm: { arm: 'design2', ring: 'blue' }, ...over } as Parameters<
      typeof readCardView
    >[0] extends () => infer E
      ? E
      : never);

  it('logged out, a phone: the mode’s design, marked global, its ring, no arm cookie written', () => {
    const before = document.cookie;
    expect(readCardView(env()).arm).toBe('design2');
    expect(document.documentElement.hasAttribute(CARD_GLOBAL_ATTR)).toBe(true);
    expect(document.documentElement.getAttribute(CARD_RING_ATTR)).toBe('blue');
    expect(document.cookie).toBe(before);
  });
  it('a doctor device, a logged-in doctor or a user not yet known: the mode’s design too (owner 2026-11-21)', () => {
    for (const over of [{ doctorDevice: true }, { userId: 5 }, { userId: 5, userDoctor: true }, { userId: 5, doctorDevice: true }]) {
      __resetCardArm();
      resetHtml();
      expect(readCardView(env(over)).arm).toBe('design2');
    }
  });
  it('a desktop, a preview, no mode or a control mode: no first arm from the mode', () => {
    for (const over of [{ phone: false }, { preview: true }, { globalArm: null }, { globalArm: { arm: 'control', ring: null } }]) {
      __resetCardArm();
      resetHtml();
      expect(readCardView(env(over)).arm).toBeNull();
    }
  });
});

describe('the clinic page in whole-platform mode', () => {
  const base = { pathname: '/center/x/', search: '', doctorDevice: false, preview: false, phone: true, phoneUa: true, gbLive: true, globalArm: { arm: 'design1' as const, ring: 'blue' as const }, rolloutOn: true };
  it('a logged-out phone, and a logged-in patient, see the mode’s card', () => {
    expect(centerCardChoice({ ...base })).toEqual({ arm: 'design1', ring: 'blue', qa: false });
    expect(centerCardChoice({ ...base, userId: 5, userDoctor: false })).toEqual({ arm: 'design1', ring: 'blue', qa: false });
  });
  it('a desktop, a doctor, a doctor device, a preview, a user not yet known: today’s card', () => {
    expect(centerCardChoice({ ...base, phone: false })).toBeNull();
    expect(centerCardChoice({ ...base, userId: 5, userDoctor: true })).toBeNull();
    expect(centerCardChoice({ ...base, userId: 5 })).toBeNull();
    expect(centerCardChoice({ ...base, doctorDevice: true })).toBeNull();
    expect(centerCardChoice({ ...base, preview: true })).toBeNull();
  });
  it('without the mode: as before (a logged-out visitor never gets a card here)', () => {
    expect(centerCardChoice({ ...base, globalArm: null })).toBeNull();
  });
});

const BOTH = [
  { title: 'ویزیت آنلاین', top_title: 'اولین نوبت: امروز', url: 'https://www.paziresh24.com/factor/v2/dr-a/97a1e2e8-adfa-4f56-9271-4c0c8b481777/' },
  { title: 'نوبت‌دهی', top_title: '', url: '/dr/dr-a/' },
];
const CENTERS = [{ id: '1', name: 'مطب', city_name: 'تهران', center_type: 1 }];
const page = (ssr: CardSsr | null) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } })}>
    <CardSsrContext.Provider value={ssr}>
      <div>
        <ProductCard slug="dr-a" searchCardId="a1" title="دکتر الف" url={{ destination: '/dr/dr-a/' } as never} actionButtons={BOTH as never} centers={CENTERS as never} />
      </div>
    </CardSsrContext.Provider>
  </QueryClientProvider>
);
const DUAL: CardSsr = {
  arm: 'design2',
  qa: false,
  risman: {},
  factorModalSlugs: [],
  phoneCall: { 'dr-a': true },
  presence: { 'dr-a': null },
  drawnAt: Date.parse('2026-11-19T12:00:00+03:30'),
  dual: true,
  global: true,
  ring: 'blue',
};

describe('ProductCard on a two-card page', () => {
  beforeEach(() => {
    __resetRismanCache();
    __resetDoctorCardV2Flag();
    __resetDoctorCardLiveFlag();
    __resetDoctorPresenceCache();
    __resetCardArm();
    resetHtml();
    window.localStorage.clear();
    (global as unknown as { fetch: unknown }).fetch = jest.fn(() => Promise.resolve({ ok: true, json: async () => [] }));
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false, onchange: null }),
    });
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-19T12:00:30+03:30'));
  });
  afterEach(() => jest.restoreAllMocks());

  /** what the pre-paint script leaves on <html>: `m` on a phone, `d` elsewhere */
  const scripted = (box: 'm' | 'd') => {
    document.documentElement.setAttribute(CARD_ARM_ATTR, box === 'm' ? 'design2' : '');
    document.documentElement.setAttribute(CARD_SSR_ATTR, 'design2');
    document.documentElement.setAttribute(CARD_READY_ATTR, '');
    document.documentElement.setAttribute(CARD_DUAL_ATTR, box);
  };

  it('the server draws both cards for the same doctor, the design in box m and today’s card in box d (same profile link and name)', () => {
    scripted('m');
    const box = document.createElement('div');
    box.innerHTML = renderToString(page(DUAL));
    const m = box.querySelector(`[${CARD_DUAL_BOX_ATTR}="m"]`)!;
    const d = box.querySelector(`[${CARD_DUAL_BOX_ATTR}="d"]`)!;
    expect(m.querySelectorAll('[data-doctor-card-v2]')).toHaveLength(1);
    expect(d.querySelectorAll('[data-doctor-card-v2]')).toHaveLength(0);
    expect(d.querySelectorAll('[data-doctor-slug="dr-a"]')).toHaveLength(1);
    expect(m.textContent).toContain('دکتر الف');
    expect(d.textContent).toContain('دکتر الف');
    expect(m.querySelector('a[href*="/dr/dr-a"]')).not.toBeNull();
    expect(d.querySelector('a[href*="/dr/dr-a"]')).not.toBeNull();
  });

  for (const shown of ['m', 'd'] as const) {
    it(`hydrates without a mismatch when the script showed box ${shown} (${shown === 'm' ? 'phone' : 'desktop'}); both boxes stay`, async () => {
      scripted(shown);
      const html = renderToString(page(DUAL));
      __resetCardArm();
      const host = document.createElement('div');
      host.innerHTML = html;
      document.body.appendChild(host);
      const recoverable: unknown[] = [];
      const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      let root: ReturnType<typeof hydrateRoot> | undefined;
      await act(async () => {
        root = hydrateRoot(host, page(DUAL), { onRecoverableError: e => recoverable.push(e) });
      });
      await act(() => new Promise(r => setTimeout(r, 50)));
      const hydrationErrors = errors.mock.calls.filter(c => /hydrat|did not match|server HTML/i.test(String(c[0])));
      errors.mockRestore();
      expect(recoverable).toEqual([]);
      expect(hydrationErrors).toEqual([]);
      expect(host.querySelectorAll(`[${CARD_DUAL_BOX_ATTR}="m"] [data-doctor-card-v2]`)).toHaveLength(1);
      expect(host.querySelectorAll(`[${CARD_DUAL_BOX_ATTR}="d"] [data-doctor-slug="dr-a"]`)).toHaveLength(1);
      expect(hiddenDualBox()).toBe(shown === 'm' ? 'd' : 'm');
      act(() => root?.unmount());
      host.remove();
    });
  }

  it('without the mode (no `dual`): one card, no boxes (today)', () => {
    const box = document.createElement('div');
    box.innerHTML = renderToString(page(null));
    expect(box.querySelector(`[${CARD_DUAL_BOX_ATTR}]`)).toBeNull();
    expect(box.querySelectorAll('[data-doctor-card-v2]')).toHaveLength(0);
  });
});
