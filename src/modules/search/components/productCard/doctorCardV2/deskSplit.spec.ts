/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/s/tehran/"}
 */
import { cardArmTag } from './cardExperimentClient';
import {
  CARD_ARM_ATTR,
  CARD_DESK_ATTR,
  CARD_DESK_COOKIE,
  CARD_DUAL_ATTR,
  CARD_ENTRY_ATTR,
  CARD_GLOBAL_ATTR,
  CARD_READY_ATTR,
  CARD_READY_TIMEOUT_MS,
  CARD_RING_ATTR,
  CARD_SSR_ATTR,
  CARD_SSR_DUAL_ATTR,
  CARD_SSR_GLOBAL_ATTR,
  DESKTOP_CARD_QUERY,
  DESK_DESIGN_PCT,
  DESK_SPLIT_ON,
  GEN_KEY,
  MOBILE_QUERY,
  __resetCardArm,
  cardArmScript,
  deskArmOf,
  deskBucketOf,
  ensureDeskBucket,
  readCardView,
} from './experiment';
import { cardAnonFor, codeCardGrowthBook, gbLoggedInDesktopGlobal } from './gbArm';

/** Desktop 50/50 of the new card (owner 2026-11-23). */

const PHONE = 'Mozilla/5.0 (Linux; Android 13; SM-A515F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const DUAL = { [CARD_SSR_ATTR]: 'design2', [CARD_SSR_DUAL_ATTR]: '', [CARD_SSR_GLOBAL_ATTR]: '', 'data-dcard-ssr-ring': 'blue' };

const runScript = ({
  ua = DESKTOP,
  desktop = true,
  mobile = false,
  storage = {},
  search = '',
  cookie = '',
  referrer = '',
  host = 'www.paziresh24.com',
  marker = DUAL as Record<string, string>,
  random = 0.1,
}: {
  ua?: string;
  desktop?: boolean;
  mobile?: boolean;
  storage?: Record<string, string>;
  search?: string;
  cookie?: string;
  referrer?: string;
  host?: string;
  marker?: Record<string, string>;
  random?: number;
}) => {
  const attrs: Record<string, string> = {};
  let jar = cookie;
  const writes: string[] = [];
  const timers: Array<() => void> = [];
  const doc = {
    get cookie() {
      return jar;
    },
    set cookie(v: string) {
      writes.push(v);
      jar = jar ? `${jar}; ${v.split(';')[0]}` : v.split(';')[0];
    },
    referrer,
    querySelector: (sel: string) =>
      sel.includes(CARD_SSR_ATTR) ? { getAttribute: (k: string) => marker[k] ?? null, hasAttribute: (k: string) => k in marker } : null,
    documentElement: {
      hasAttribute: (k: string) => k in attrs,
      setAttribute: (k: string, v: string) => (attrs[k] = v),
      removeAttribute: (k: string) => delete attrs[k],
      getAttribute: (k: string) => attrs[k] ?? null,
    },
  };
  const win: Record<string, unknown> = {
    localStorage: { getItem: (k: string) => storage[k] ?? null },
    matchMedia: (q: string) => ({ matches: q === MOBILE_QUERY ? mobile : q === DESKTOP_CARD_QUERY ? desktop : false }),
  };
  const math = Object.create(Math);
  math.random = () => random;
  // eslint-disable-next-line no-new-func
  new Function('document', 'window', 'location', 'navigator', 'setTimeout', 'Math', cardArmScript())(
    doc,
    win,
    { hostname: host, search, protocol: 'https:' },
    { userAgent: ua },
    (fn: () => void) => timers.push(fn),
    math,
  );
  return { attrs, writes, timers, win };
};

describe('desktop split: the switch and the bucket', () => {
  it('is on, 50/50', () => {
    expect(DESK_SPLIT_ON).toBe(true);
    expect(DESK_DESIGN_PCT).toBe(50);
  });
  it("bucket 0–49 → the design, 50–99 → today's card", () => {
    expect(deskArmOf(0, 'design2')).toBe('design2');
    expect(deskArmOf(49, 'design2')).toBe('design2');
    expect(deskArmOf(50, 'design2')).toBe('control');
    expect(deskArmOf(99, 'design2')).toBe('control');
    expect(deskBucketOf('7')).toBe(7);
    expect(deskBucketOf('99')).toBe(99);
    for (const bad of ['100', '-1', 'x', '', null, undefined, '5.5']) expect(deskBucketOf(bad)).toBeNull();
  });
  it('ensureDeskBucket keeps a known bucket and writes a new one once', () => {
    document.cookie = `${CARD_DESK_COOKIE}=; max-age=0; path=/`;
    expect(ensureDeskBucket('12')).toBe(12);
    expect(ensureDeskBucket(undefined, () => 0.734)).toBe(73);
    expect(document.cookie).toContain(`${CARD_DESK_COOKIE}=73`);
  });
});

describe('pre-paint script, two-card page, desktop', () => {
  it('design half: the design box, arm design2, marked desk, shown at once (the desktop layout is CSS in the server HTML)', () => {
    const { attrs, writes, timers } = runScript({ random: 0.2 });
    expect(attrs[CARD_DUAL_ATTR]).toBe('m');
    expect(attrs[CARD_ARM_ATTR]).toBe('design2');
    expect(attrs[CARD_DESK_ATTR]).toBe('design');
    expect(attrs[CARD_RING_ATTR]).toBe('blue');
    expect(CARD_READY_ATTR in attrs).toBe(true);
    expect(CARD_ENTRY_ATTR in attrs).toBe(false);
    expect(writes.some(w => w.startsWith(`${CARD_DESK_COOKIE}=20;`) && w.includes(`max-age=${180 * 86400}`))).toBe(true);
    expect(timers).toHaveLength(0);
  });
  it("control half: today's card at once, arm control, marked desk", () => {
    const { attrs, timers } = runScript({ random: 0.5 });
    expect(attrs[CARD_DUAL_ATTR]).toBe('d');
    expect(attrs[CARD_ARM_ATTR]).toBe('control');
    expect(attrs[CARD_DESK_ATTR]).toBe('control');
    expect(CARD_READY_ATTR in attrs).toBe(true);
    expect(CARD_RING_ATTR in attrs).toBe(false);
    expect(timers).toHaveLength(0);
  });
  it('the bucket comes from the cookie when there is one (not a new draw)', () => {
    const a = runScript({ cookie: `${CARD_DESK_COOKIE}=70`, random: 0 });
    expect(a.attrs[CARD_ARM_ATTR]).toBe('control');
    expect(a.writes.filter(w => w.startsWith(CARD_DESK_COOKIE))).toHaveLength(0);
    const b = runScript({ cookie: `terminal_id=x; ${CARD_DESK_COOKIE}=3`, random: 0.9 });
    expect(b.attrs[CARD_ARM_ATTR]).toBe('design2');
  });
  it('never split: a doctor device, a preview, the app, another host, a tablet, a desktop without a mouse, QA', () => {
    const cases: Array<Parameters<typeof runScript>[0]> = [
      { storage: { 'doctor-home-device': '1' } },
      { storage: { visit_price_preview: 'on' } },
      { cookie: 'visit_price_preview=on' },
      { search: '?doctor_card_live=1' },
      { referrer: 'android-app://com.paziresh24' },
      { host: 'partner.example.com' },
      { ua: IPAD, desktop: false },
      { desktop: false },
      { marker: { ...DUAL, 'data-dcard-ssr-qa': '' } },
      { marker: { ...DUAL, [CARD_SSR_ATTR]: 'control' } },
    ];
    for (const over of cases) {
      const { attrs, writes } = runScript({ random: 0.1, ...over });
      expect(attrs[CARD_DUAL_ATTR]).toBe('d');
      expect(CARD_DESK_ATTR in attrs).toBe(false);
      expect(attrs[CARD_ARM_ATTR] ?? '').toBe('');
      expect(CARD_READY_ATTR in attrs).toBe(true);
      expect(writes.filter(w => w.startsWith(CARD_DESK_COOKIE))).toHaveLength(0);
    }
  });
  it('a phone is exactly as before: the design at once, no desk mark, no cookie', () => {
    const { attrs, writes, timers } = runScript({ ua: PHONE, mobile: true, desktop: false });
    expect(attrs[CARD_DUAL_ATTR]).toBe('m');
    expect(attrs[CARD_ARM_ATTR]).toBe('design2');
    expect(CARD_READY_ATTR in attrs).toBe(true);
    expect(CARD_DESK_ATTR in attrs).toBe(false);
    expect(writes.filter(w => w.startsWith(CARD_DESK_COOKIE))).toHaveLength(0);
    expect(timers).toHaveLength(0);
  });
});

describe('search events carry the desktop arm apart from the phones', () => {
  afterEach(() => {
    [CARD_ARM_ATTR, CARD_DESK_ATTR, CARD_READY_ATTR, CARD_GLOBAL_ATTR, CARD_RING_ATTR, CARD_ENTRY_ATTR].forEach(a =>
      document.documentElement.removeAttribute(a),
    );
    __resetCardArm();
  });
  const at = (path: string) => window.history.replaceState(null, '', path);
  it('desk_design2 / desk_control / desk_entry_design2; a phone stays design2', () => {
    at('/s/tehran/');
    const tag = (attrs: Record<string, string>) => {
      __resetCardArm();
      [CARD_ARM_ATTR, CARD_DESK_ATTR, CARD_ENTRY_ATTR].forEach(a => document.documentElement.removeAttribute(a));
      for (const [k, v] of Object.entries(attrs)) document.documentElement.setAttribute(k, v);
      return cardArmTag();
    };
    expect(tag({ [CARD_ARM_ATTR]: 'design2', [CARD_DESK_ATTR]: 'design' })).toBe('desk_design2');
    expect(tag({ [CARD_ARM_ATTR]: 'control', [CARD_DESK_ATTR]: 'control' })).toBe('desk_control');
    expect(tag({ [CARD_ARM_ATTR]: 'design2', [CARD_DESK_ATTR]: 'design', [CARD_ENTRY_ATTR]: '' })).toBe('desk_entry_design2');
    expect(tag({ [CARD_ARM_ATTR]: 'design2' })).toBe('design2');
  });
});

describe('a search inside the app on a desktop (the page load was not a search)', () => {
  beforeEach(() => {
    __resetCardArm();
    [CARD_ARM_ATTR, CARD_DESK_ATTR, CARD_READY_ATTR, CARD_GLOBAL_ATTR, CARD_RING_ATTR].forEach(a =>
      document.documentElement.removeAttribute(a),
    );
    window.history.replaceState(null, '', '/s/tehran/');
  });
  const env =
    (over: Record<string, unknown> = {}) =>
    () =>
      ({
        isApp: false,
        doctorDevice: false,
        preview: false,
        phone: false,
        phoneUa: false,
        desktop: true,
        deskCookie: '10',
        terminalId: 't',
        userId: null,
        gbLive: true,
        globalArm: { arm: 'design2', ring: 'blue' },
        ...over,
      } as never);
  it('the same bucket as the pre-paint script: design half → design2, control half → control, both marked desk', () => {
    expect(readCardView(env()).arm).toBe('design2');
    expect(document.documentElement.getAttribute(CARD_DESK_ATTR)).toBe('design');
    expect(document.documentElement.getAttribute(CARD_RING_ATTR)).toBe('blue');
    __resetCardArm();
    [CARD_ARM_ATTR, CARD_DESK_ATTR, CARD_READY_ATTR, CARD_RING_ATTR].forEach(a => document.documentElement.removeAttribute(a));
    expect(readCardView(env({ deskCookie: '80' })).arm).toBe('control');
    expect(document.documentElement.getAttribute(CARD_DESK_ATTR)).toBe('control');
    expect(document.documentElement.hasAttribute(CARD_RING_ATTR)).toBe(false);
  });
  it('a doctor device, the app, a preview, a phone, no mode: no desktop arm', () => {
    for (const over of [
      { doctorDevice: true },
      { isApp: true },
      { preview: true },
      { desktop: false },
      { globalArm: null },
      { globalArm: { arm: 'control', ring: null } },
    ]) {
      __resetCardArm();
      [CARD_ARM_ATTR, CARD_DESK_ATTR, CARD_READY_ATTR].forEach(a => document.documentElement.removeAttribute(a));
      expect(readCardView(env(over)).arm).toBeNull();
      expect(document.documentElement.hasAttribute(CARD_DESK_ATTR)).toBe(false);
    }
  });
});

describe('server: a logged-in desktop gets the two-card copy (the browser splits it)', () => {
  const args = (over: Record<string, unknown> = {}) =>
    ({
      growthbook: codeCardGrowthBook(),
      host: 'www.paziresh24.com',
      userAgent: DESKTOP,
      cookies: { token: 't' },
      query: {},
      ...over,
    } as never);
  it("logged-in desktop: the mode's card", () => {
    expect(gbLoggedInDesktopGlobal(args())).toEqual({ arm: 'design2', ring: 'blue' });
    expect(cardAnonFor(args())).toEqual({ arm: 'design2', ring: 'blue' });
  });
  it("a phone, logged out (gbAnonGlobal's), a preview, another host: not this rule", () => {
    expect(gbLoggedInDesktopGlobal(args({ userAgent: PHONE }))).toBeNull();
    expect(gbLoggedInDesktopGlobal(args({ cookies: {} }))).toBeNull();
    expect(gbLoggedInDesktopGlobal(args({ query: { dcard_qa: '2' } }))).toBeNull();
    expect(gbLoggedInDesktopGlobal(args({ cookies: { token: 't', visit_price_preview: 'on' } }))).toBeNull();
    expect(gbLoggedInDesktopGlobal(args({ host: 'partner.example.com' }))).toBeNull();
  });
});
