/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.paziresh24.com/"}
 */
/**
 * The fixed card of every /s/* page (experiment.ts `cardFixed()`, owner 2026-11-22 «درست پیش برو»): «زیرِ هم» (design2) with
 * the blue ring for everyone — phone and desktop, patient and doctor — with no GrowthBook, no arm cookie, no two-card page,
 * no hidden list (except a desktop's first paint, until the desktop layout is drawn), no failsafe, no «held» search.
 */
import {
  CARD_ARM_ATTR,
  CARD_ARM_COOKIE,
  CARD_FIXED_DEFAULT,
  CARD_GB_COOKIE,
  CARD_LEAK_ATTR,
  CARD_QA_ATTR,
  CARD_READY_ATTR,
  CARD_RING_ATTR,
  CARD_RING_COOKIE,
  CARD_SSR_ATTR,
  CARD_SSR_FIXED_ATTR,
  CARD_SSR_RING_ATTR,
  CARD_READY_TIMEOUT_MS,
  DESKTOP_CARD_QUERY,
  FACTOR_MODAL_SLUGS,
  __resetCardArm,
  cardArmScript,
  cardFixed,
  isServerDrawnSearch,
  readCardView,
  ssrCardArm,
} from './experiment';
import { cardSsrFor } from './ssr';

const root = document.documentElement;
const ATTRS = [CARD_ARM_ATTR, CARD_READY_ATTR, CARD_RING_ATTR, CARD_SSR_ATTR, CARD_LEAK_ATTR, CARD_QA_ATTR];
const COOKIES = [CARD_ARM_COOKIE, CARD_GB_COOKIE, CARD_RING_COOKIE, 'dcard_qa'];
const go = (path: string) => window.history.replaceState({}, '', path);
const cookieNames = () =>
  document.cookie
    .split('; ')
    .filter(Boolean)
    .map(c => c.slice(0, c.indexOf('=')));
const clean = () => {
  __resetCardArm();
  ATTRS.forEach(a => root.removeAttribute(a));
  COOKIES.forEach(c => (document.cookie = `${c}=; path=/; max-age=0`));
  document.querySelectorAll(`[${CARD_SSR_ATTR}]`).forEach(el => el.remove());
  window.localStorage.clear();
};
const media = (desktop: boolean) =>
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (q: string) => ({ matches: q === DESKTOP_CARD_QUERY ? desktop : q === '(max-width: 767px)' ? !desktop : false }),
  });
const env =
  (over: Partial<{ preview: boolean; doctorDevice: boolean; armCookie: string | null }> = {}) =>
  () => ({ isApp: false, doctorDevice: false, preview: false, phone: true, terminalId: 't-1', armCookie: null, ...over });

beforeEach(() => {
  clean();
  media(false);
  go('/s/tehran/psychiatry/');
});
afterEach(() => {
  clean();
  jest.useRealTimers();
  go('/');
});

describe('the fixed card is on, in code', () => {
  it('design2 with the blue ring; the factor-modal list is in the code (GrowthBook value of 2026-11-22: empty)', () => {
    expect(cardFixed()).toEqual({ arm: 'design2', ring: 'blue' });
    expect(CARD_FIXED_DEFAULT).toEqual({ arm: 'design2', ring: 'blue' });
    expect(FACTOR_MODAL_SLUGS).toEqual([]);
  });
});

describe('server: one card for every visitor of /s/*', () => {
  const base = { host: 'www.paziresh24.com', now: Date.now(), query: {} };
  it('every visitor gets design2 — whatever their cookies or GrowthBook arm, logged in or out, doctor or not', () => {
    expect(ssrCardArm(base)).toEqual({ arm: 'design2', qa: false, fixed: true });
    expect(ssrCardArm({ ...base, cookie: 'design1', gbArm: 'control', anonGlobalArm: 'design1' })).toEqual({ arm: 'design2', qa: false, fixed: true });
  });
  it('outside it, as before: a preview link, another host; a QA look keeps its own arm', () => {
    expect(ssrCardArm({ ...base, query: { doctor_card_live: 'icon' } })).toBeNull();
    expect(ssrCardArm({ ...base, query: { visit_price_preview: '1' } })).toBeNull();
    expect(ssrCardArm({ ...base, host: 'p24-patient.darkube.app' })).toBeNull();
    expect(ssrCardArm({ ...base, qaParam: 'c' })).toEqual({ arm: 'control', qa: true });
    expect(ssrCardArm({ ...base, qaParam: '1' })).toEqual({ arm: 'design1', qa: true });
  });
  it('the page props: design2, blue, marked fixed, no two-card copy, no GrowthBook fields, the code list', async () => {
    const ssr = await cardSsrFor({
      host: 'www.paziresh24.com',
      query: {},
      cookies: { dcard_arm: 'design1', dcard_gb: 'control.x' },
      searchData: { search: { result: [] } },
      factorModalSlugs: [...FACTOR_MODAL_SLUGS],
      gb: null,
      anon: null,
      get: async () => null,
      channels: async () => [],
      presence: async () => [],
    });
    expect(ssr).toMatchObject({ arm: 'design2', qa: false, ring: 'blue', fixed: true, factorModalSlugs: [] });
    expect(ssr).not.toHaveProperty('dual');
    expect(ssr).not.toHaveProperty('gb');
    expect(ssr).not.toHaveProperty('global');
  });
});

describe('pre-paint script on a page the server drew with the fixed card', () => {
  const run = (attrs: Record<string, string> = {}) => {
    const marker = document.createElement('span');
    marker.setAttribute(CARD_SSR_ATTR, 'design2');
    marker.setAttribute(CARD_SSR_FIXED_ATTR, '');
    marker.setAttribute(CARD_SSR_RING_ATTR, 'blue');
    Object.entries(attrs).forEach(([k, v]) => marker.setAttribute(k, v));
    document.body.appendChild(marker);
    // eslint-disable-next-line no-new-func
    new Function(cardArmScript())();
  };
  it('a phone: design2 + blue, shown at once, writes no cookie, marks no leak', () => {
    run();
    expect(root.getAttribute(CARD_ARM_ATTR)).toBe('design2');
    expect(root.getAttribute(CARD_RING_ATTR)).toBe('blue');
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
    expect(root.hasAttribute(CARD_LEAK_ATTR)).toBe(false);
    expect(cookieNames()).toEqual([]);
  });
  it('drops the experiment cookies a browser still holds (dcard_arm, dcard_gb, dcard_ring), keeps a QA look', () => {
    document.cookie = `${CARD_ARM_COOKIE}=design1; path=/`;
    document.cookie = `${CARD_GB_COOKIE}=control.abc; path=/`;
    document.cookie = `${CARD_RING_COOKIE}=grey.abc; path=/`;
    run();
    expect(cookieNames()).toEqual([]);
    expect(root.hasAttribute(CARD_LEAK_ATTR)).toBe(false);
    clean();
    document.cookie = `${CARD_ARM_COOKIE}=qa_design1; path=/`;
    run();
    expect(cookieNames()).toEqual([CARD_ARM_COOKIE]);
  });
  it('a doctor device is no exception: the same card', () => {
    window.localStorage.setItem('doctor-home-device', '1');
    run();
    expect(root.getAttribute(CARD_ARM_ATTR)).toBe('design2');
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });
  it('a desktop: the list waits for the first card commit (no phone card painted first), with a backstop', () => {
    jest.useFakeTimers();
    media(true);
    run();
    expect(root.getAttribute(CARD_ARM_ATTR)).toBe('design2');
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(false);
    jest.advanceTimersByTime(CARD_READY_TIMEOUT_MS);
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });
});

describe('browser: every search of the visit draws the fixed card', () => {
  it('the page the server drew: that card; its own search is server-drawn', () => {
    root.setAttribute(CARD_ARM_ATTR, 'design2');
    root.setAttribute(CARD_SSR_ATTR, 'design2');
    root.setAttribute(CARD_RING_ATTR, 'blue');
    expect(readCardView(env(), true)).toEqual({ arm: 'design2', held: false, entry: false });
    expect(isServerDrawnSearch()).toBe(true);
    // a later search of the same visit: the same card, nothing hidden, never held
    go('/s/tehran/cardiovascular/');
    expect(readCardView(env(), true)).toEqual({ arm: 'design2', held: false, entry: false });
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(false); // left to the pre-paint script / the first card commit
  });
  it('a search reached inside the site (no pre-paint script): the fixed card, shown at once, no cookie', () => {
    expect(readCardView(env(), true)).toEqual({ arm: 'design2', held: false, entry: false });
    expect(root.getAttribute(CARD_ARM_ATTR)).toBe('design2');
    expect(root.getAttribute(CARD_RING_ATTR)).toBe('blue');
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
    expect(cookieNames()).toEqual([]);
  });
  it('doctors and doctor devices included; a preview browser keeps its preview (no arm)', () => {
    expect(readCardView(env({ doctorDevice: true }), true).arm).toBe('design2');
    clean();
    expect(readCardView(env({ preview: true }), true).arm).toBeNull();
  });
  it('a page load the server drew without it (an error page: the script marked no arm): that search as drawn, later ones fixed', () => {
    root.setAttribute(CARD_ARM_ATTR, '');
    root.setAttribute(CARD_READY_ATTR, '');
    expect(readCardView(env(), true).arm).toBeNull(); // the page on screen never switches
    go('/s/tehran/cardiovascular/');
    expect(readCardView(env(), true).arm).toBe('design2'); // the next search of the visit
    // «more results» of the page load's own search is the same search: still as drawn
    go('/s/tehran/psychiatry/?page=2');
    expect(readCardView(env(), true).arm).toBeNull();
  });
  it('a preview link page load (the script marked no arm): no arm for the whole visit', () => {
    root.setAttribute(CARD_ARM_ATTR, '');
    root.setAttribute(CARD_READY_ATTR, '');
    expect(readCardView(env({ preview: true }), true).arm).toBeNull();
    go('/s/tehran/cardiovascular/');
    expect(readCardView(env({ preview: true }), true).arm).toBeNull();
  });
  it('a QA look keeps the measured path (its own arm)', () => {
    root.setAttribute(CARD_ARM_ATTR, 'design1');
    root.setAttribute(CARD_QA_ATTR, '');
    root.setAttribute(CARD_SSR_ATTR, 'design1');
    root.setAttribute(CARD_READY_ATTR, '');
    expect(readCardView(env(), true).arm).toBe('design1');
  });
  it('outside /s/*: nothing (the clinic page keeps its own choice, CENTER_CARD_ROLLOUT_ON)', () => {
    go('/center/some-clinic/');
    expect(readCardView(env(), true).arm).toBeNull();
  });
});
