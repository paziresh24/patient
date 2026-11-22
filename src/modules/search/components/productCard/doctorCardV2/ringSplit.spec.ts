/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/psychiatry/"}
 */
/**
 * The ring colour split inside the design arms (Mohammad 2026-11-14): half of each design arm sees the avatar ring and
 * verified tick in the blue of before 2026-11-14, half in today's grey. Decided on the server with the arm, by its own
 * GrowthBook feature (`search:doctor-card-ring`), kept for the visit like the arm (`dcard_ring`), logged on the events.
 * Off (no rule, no value) ⇒ nothing changes anywhere: the same props, the same cookies, today's grey card.
 */
import { GrowthBook } from '@growthbook/growthbook-react';
import {
  CARD_ARM_ATTR,
  CARD_GB_COOKIE,
  CARD_RING_ATTR,
  CARD_RING_COOKIE,
  CARD_RING_FEATURE,
  CARD_SSR_AT_ATTR,
  CARD_SSR_ATTR,
  CARD_SSR_GB_ATTR,
  CARD_SSR_PRINT_ATTR,
  CARD_SSR_RING_ATTR,
  CARD_READY_ATTR,
  CARD_SSR_QA_ATTR,
  CARD_GB_STICKY_ATTR,
  __resetCardArm,
  __setCardExpStart,
  cardArmScript,
  cardRingOf,
  gbCookieRing,
  idPrint,
  readCardView,
} from './experiment';
import { CARD_ROLLOUT_FEATURE, __resetMeBreaker, gbCardArm } from './gbArm';
import { cardSsrFor } from './ssr';
import { ringInBrowser } from './cardExperimentClient';
import { CARD_FIXED_DEFAULT, __setCardFixed } from './experiment';

// the measured rollout's own path (before the fixed card, experiment.ts `cardFixed()`); the fixed card: fixedCard.spec.ts
beforeAll(() => __setCardFixed(null));
afterAll(() => __setCardFixed(CARD_FIXED_DEFAULT));

const USER = '123456';
const OTHER = '999999';
const PHONE_UA = 'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36';
const NOW = Date.parse('2026-11-14T15:00:00Z');
const COND = { logged_in: true, device: 'mobile', is_doctor: false };

describe('dcard_ring: bound to the user, like dcard_gb', () => {
  it('read back only for the same user and only blue/grey', () => {
    expect(gbCookieRing(`blue.${idPrint(USER)}`, USER)).toBe('blue');
    expect(gbCookieRing(`grey.${idPrint(USER)}`, 123456)).toBe('grey');
    expect(gbCookieRing(`blue.${idPrint(USER)}`, OTHER)).toBeNull();
    expect(gbCookieRing(`red.${idPrint(USER)}`, USER)).toBeNull();
    expect(gbCookieRing('blue', USER)).toBeNull();
    expect(gbCookieRing(`blue.${idPrint(USER)}`, null)).toBeNull();
  });
});

/** The real GrowthBook SDK with the rollout's own rule shapes: nested rollout coverages for the arm, 50/50 for the ring. */
const realGb = (ring: unknown[] | null, armCoverage = 0.2999) => {
  const features: Record<string, unknown> = {
    [CARD_ROLLOUT_FEATURE]: {
      defaultValue: 'off',
      rules: [
        { condition: COND, coverage: armCoverage / 3, hashAttribute: 'user_id', force: 'control' },
        { condition: COND, coverage: (2 * armCoverage) / 3, hashAttribute: 'user_id', force: 'design1' },
        { condition: COND, coverage: armCoverage, hashAttribute: 'user_id', force: 'design2' },
      ],
    },
  };
  if (ring) features[CARD_RING_FEATURE] = { defaultValue: 'off', rules: ring };
  const g = new GrowthBook({ attributes: { url: 'https://www.paziresh24.com/s/tehran/psychiatry/' }, features: features as never });
  (g as unknown as { ready: boolean }).ready = true;
  return g;
};
const RING_RULES = [
  { condition: COND, coverage: 0.4999, hashAttribute: 'user_id', force: 'blue' },
  { condition: COND, force: 'grey' },
];
const draw = (growthbook: unknown, id: number) =>
  gbCardArm({
    growthbook,
    host: 'www.paziresh24.com',
    userAgent: PHONE_UA,
    cookies: { token: `tok-${id}` },
    query: {},
    me: async () => ({ id, provider: { job_title: null, centers: [] } } as never),
  });

describe('server: the ring is drawn with the arm, design arms only', () => {
  beforeEach(() => __resetMeBreaker());

  it('ring feature absent: no ring key at all (the server props exactly as today)', async () => {
    for (let id = 1; id <= 400; id++) {
      const r = await draw(realGb(null), id);
      if (r) expect(r).not.toHaveProperty('ring');
    }
  });

  it('control never gets a ring; design arms always do; the same user always the same ring', async () => {
    let design = 0;
    for (let id = 1; id <= 3000; id++) {
      const r = await draw(realGb(RING_RULES), id);
      if (!r) continue;
      if (r.arm === 'control') expect(r).not.toHaveProperty('ring');
      else {
        design++;
        expect(['blue', 'grey']).toContain(r.ring);
        __resetMeBreaker();
        expect((await draw(realGb(RING_RULES), id))?.ring).toBe(r.ring);
      }
    }
    expect(design).toBeGreaterThan(100);
  });

  it('about half blue in each design arm, independent of the arm', async () => {
    const n: Record<string, { blue: number; grey: number }> = { design1: { blue: 0, grey: 0 }, design2: { blue: 0, grey: 0 } };
    const g = realGb(RING_RULES, 0.8999);
    for (let id = 1; id <= 12000; id++) {
      const r = await draw(g, id);
      if (r && r.arm !== 'control' && r.ring) n[r.arm][r.ring]++;
    }
    for (const arm of ['design1', 'design2']) {
      const share = n[arm].blue / (n[arm].blue + n[arm].grey);
      expect(n[arm].blue + n[arm].grey).toBeGreaterThan(2500);
      expect(share).toBeGreaterThan(0.46);
      expect(share).toBeLessThan(0.54);
    }
  });

  it('cardSsrFor: carries GrowthBook ring on a design page, never on control; QA ring only from ?dcard_qa_ring=', async () => {
    const base = { host: 'www.paziresh24.com', searchData: {}, factorModalSlugs: [], now: NOW, get: async () => ({}), channels: async () => [], presence: async () => [] };
    const gb = (arm: string, ring?: string) => ({ arm, userId: USER, experiment: null, variation: null, hash: null, meMs: 1, ...(ring && { ring }) });
    expect(await cardSsrFor({ ...base, query: {}, gb: gb('design1', 'blue') } as never)).toMatchObject({ arm: 'design1', ring: 'blue' });
    expect(await cardSsrFor({ ...base, query: {}, gb: gb('design2', 'grey') } as never)).toMatchObject({ arm: 'design2', ring: 'grey' });
    expect(await cardSsrFor({ ...base, query: {}, gb: gb('control', 'blue') } as never)).not.toHaveProperty('ring');
    expect(await cardSsrFor({ ...base, query: {}, gb: gb('design1') } as never)).not.toHaveProperty('ring');
    expect(await cardSsrFor({ ...base, query: { dcard_qa: '2', dcard_qa_ring: 'blue' } } as never)).toMatchObject({ arm: 'design2', ring: 'blue' });
    expect(await cardSsrFor({ ...base, query: { dcard_qa: '2', dcard_qa_ring: 'red' } } as never)).not.toHaveProperty('ring');
    expect(await cardSsrFor({ ...base, query: { dcard_qa: 'c', dcard_qa_ring: 'blue' } } as never)).not.toHaveProperty('ring');
  });
});

/** The pre-paint script against a fake browser (the same double as gbSticky.spec.ts, with the ring on the marker). */
const runScript = ({ cookie = '', ssr }: { cookie?: string; ssr?: Record<string, string> }) => {
  const attrs: Record<string, string> = {};
  const jar = new Map<string, string>();
  const writes: string[] = [];
  cookie
    .split('; ')
    .filter(Boolean)
    .forEach(c => jar.set(c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)));
  const marker = ssr ? { getAttribute: (k: string) => ssr[k] ?? null, hasAttribute: (k: string) => k in ssr } : null;
  const fakeDocument = {
    get cookie() {
      return Array.from(jar)
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    },
    set cookie(v: string) {
      writes.push(v);
      const [pair] = v.split('; ');
      const k = pair.slice(0, pair.indexOf('='));
      if (/max-age=0(;|$)/.test(v)) jar.delete(k);
      else jar.set(k, pair.slice(pair.indexOf('=') + 1));
    },
    referrer: '',
    querySelector: (sel: string) => (sel.includes(CARD_SSR_ATTR) ? marker : null),
    documentElement: { hasAttribute: (k: string) => k in attrs, setAttribute: (k: string, v: string) => void (attrs[k] = v) },
  };
  const spy = jest.spyOn(Date, 'now').mockReturnValue(NOW);
  // eslint-disable-next-line no-new-func
  new Function('document', 'window', 'location', 'navigator', 'setTimeout', cardArmScript())(
    fakeDocument,
    { localStorage: { getItem: () => null }, matchMedia: (q: string) => ({ matches: q === '(max-width: 767px)' }) },
    { hostname: 'www.paziresh24.com', search: '', protocol: 'https:' },
    { userAgent: PHONE_UA },
    () => undefined,
  );
  spy.mockRestore();
  const maxAge = (name: string) => Number(/max-age=(\d+)/.exec(writes.find(w => w.startsWith(`${name}=`)) ?? '')?.[1] ?? NaN);
  return { attrs, writes, jar, maxAge };
};
const gbMarker = (arm: string, ring?: string) => ({
  [CARD_SSR_ATTR]: arm,
  [CARD_SSR_GB_ATTR]: '',
  [CARD_SSR_AT_ATTR]: String(NOW),
  [CARD_SSR_PRINT_ATTR]: idPrint(USER),
  ...(ring && { [CARD_SSR_RING_ATTR]: ring }),
});

describe('pre-paint: the ring is kept with the arm', () => {
  it('a design page with a ring: <html> gets it, dcard_ring is written with the same lifetime as dcard_gb', () => {
    const r = runScript({ ssr: gbMarker('design1', 'grey') });
    expect(r.attrs[CARD_RING_ATTR]).toBe('grey');
    expect(r.jar.get(CARD_RING_COOKIE)).toBe(`grey.${idPrint(USER)}`);
    expect(r.maxAge(CARD_RING_COOKIE)).toBe(r.maxAge(CARD_GB_COOKIE));
  });

  it('a page without a ring (feature off): not a single ring write, no ring attribute — exactly as before', () => {
    const r = runScript({ ssr: gbMarker('design2') });
    expect(r.writes.filter(w => w.startsWith(`${CARD_RING_COOKIE}=`))).toEqual([]);
    expect(CARD_RING_ATTR in r.attrs).toBe(false);
  });

  it('a page without a ring removes an old ring of the visit (feature stopped)', () => {
    const r = runScript({ cookie: `${CARD_RING_COOKIE}=blue.${idPrint(USER)}`, ssr: gbMarker('design2') });
    expect(r.jar.has(CARD_RING_COOKIE)).toBe(false);
  });

  it('control never carries a ring attribute even if a marker said so', () => {
    const r = runScript({ ssr: gbMarker('control', 'blue') });
    expect(CARD_RING_ATTR in r.attrs).toBe(false);
  });

  it('a search page outside an arm removes dcard_gb and dcard_ring together', () => {
    const r = runScript({ cookie: `${CARD_GB_COOKIE}=design1.${idPrint(USER)}; ${CARD_RING_COOKIE}=blue.${idPrint(USER)}` });
    expect(r.jar.has(CARD_GB_COOKIE)).toBe(false);
    expect(r.jar.has(CARD_RING_COOKIE)).toBe(false);
  });

  it('QA with a ring: <html> gets it, no cookie', () => {
    const r = runScript({ ssr: { [CARD_SSR_ATTR]: 'design2', [CARD_SSR_QA_ATTR]: '', [CARD_SSR_RING_ATTR]: 'blue' }, cookie: 'dcard_arm=qa_design2' });
    expect(r.attrs[CARD_RING_ATTR]).toBe('blue');
    expect(r.jar.has(CARD_RING_COOKIE)).toBe(false);
  });
});

describe('browser: the ring of the page load, and of a search reached inside the app', () => {
  const root = document.documentElement;
  const ATTRS = [CARD_ARM_ATTR, CARD_READY_ATTR, CARD_SSR_ATTR, CARD_SSR_GB_ATTR, CARD_GB_STICKY_ATTR, CARD_RING_ATTR];
  beforeEach(() => {
    __setCardExpStart(null);
    __resetCardArm();
    ATTRS.forEach(a => root.removeAttribute(a));
  });
  const env = (over: Record<string, unknown> = {}) => () =>
    ({
      terminalId: 't',
      isApp: false,
      doctorDevice: false,
      preview: false,
      phone: true,
      phoneUa: true,
      userId: USER,
      gbCookie: `design2.${idPrint(USER)}`,
      ringCookie: `blue.${idPrint(USER)}`,
      gbLive: true,
      ...over,
    } as never);

  it('a page the server drew: the ring from <html> (the pre-paint script took it from the marker)', () => {
    root.setAttribute(CARD_ARM_ATTR, 'design1');
    root.setAttribute(CARD_SSR_ATTR, 'design1');
    root.setAttribute(CARD_SSR_GB_ATTR, '');
    root.setAttribute(CARD_RING_ATTR, 'blue');
    expect(cardRingOf(readCardView(env(), true))).toBe('blue');
  });

  it('control reads no ring even with a ring attribute', () => {
    root.setAttribute(CARD_ARM_ATTR, 'control');
    root.setAttribute(CARD_RING_ATTR, 'blue');
    expect(cardRingOf(readCardView(env(), true))).toBeNull();
  });

  it('inside the app: the arm and ring kept from dcard_gb / dcard_ring, for this user only', () => {
    expect(cardRingOf(readCardView(env(), true))).toBe('blue');
    expect(root.getAttribute(CARD_RING_ATTR)).toBe('blue');
  });

  it('inside the app with dcard_gb but no dcard_ring (kept before the split began): the browser GrowthBook gives the server’s ring', async () => {
    __resetMeBreaker();
    let checked = 0;
    for (let id = 1; id <= 1500; id++) {
      const server = await draw(realGb(RING_RULES, 0.8999), id);
      if (!server || server.arm === 'control') continue;
      expect(ringInBrowser(id, realGb(RING_RULES) as never)).toBe(server.ring);
      checked++;
    }
    expect(checked).toBeGreaterThan(500);
    // the whole path: arm from dcard_gb, ring from the browser's GrowthBook
    expect(cardRingOf(readCardView(env({ ringCookie: null, gbRing: () => 'grey' }), true))).toBe('grey');
  });

  it('the browser GrowthBook without the ring feature (off): no ring, today’s card', () => {
    expect(ringInBrowser(USER, realGb(null) as never)).toBeNull();
    expect(ringInBrowser(USER, null)).toBeNull();
    expect(ringInBrowser(USER, { ready: false } as never)).toBeNull();
  });

  it('inside the app: the live GrowthBook rule wins over an older dcard_ring, and the cookie is rewritten to it', () => {
    document.cookie = `${CARD_RING_COOKIE}=grey.${idPrint(USER)}; path=/`;
    expect(cardRingOf(readCardView(env({ ringCookie: `grey.${idPrint(USER)}`, gbRing: () => 'blue' }), true))).toBe('blue');
    expect(root.getAttribute(CARD_RING_ATTR)).toBe('blue');
    expect(document.cookie).toContain(`${CARD_RING_COOKIE}=blue.${idPrint(USER)}`);
    document.cookie = `${CARD_RING_COOKIE}=; path=/; max-age=0`;
  });

  it('inside the app: the browser GrowthBook without ring rules (not loaded, or off) falls back to dcard_ring, cookie untouched', () => {
    document.cookie = `${CARD_RING_COOKIE}=grey.${idPrint(USER)}; path=/`;
    expect(cardRingOf(readCardView(env({ ringCookie: `grey.${idPrint(USER)}`, gbRing: () => null }), true))).toBe('grey');
    expect(document.cookie).toContain(`${CARD_RING_COOKIE}=grey.${idPrint(USER)}`);
    document.cookie = `${CARD_RING_COOKIE}=; path=/; max-age=0`;
  });

  it('inside the app: a GrowthBook arm of control gets no ring even when the live rule says blue', () => {
    expect(cardRingOf(readCardView(env({ gbCookie: `control.${idPrint(USER)}`, gbRing: () => 'blue' }), true))).toBeNull();
    expect(root.hasAttribute(CARD_RING_ATTR)).toBe(false);
  });

  it('inside the app: a ring of another user, or none, is no ring (today’s card)', () => {
    expect(cardRingOf(readCardView(env({ ringCookie: `blue.${idPrint(OTHER)}`, gbRing: () => null }), true))).toBeNull();
    __resetCardArm();
    root.removeAttribute(CARD_ARM_ATTR);
    root.removeAttribute(CARD_RING_ATTR);
    expect(cardRingOf(readCardView(env({ ringCookie: null }), true))).toBeNull();
  });
});
