import {
  CARD_ARM_ATTR,
  CARD_ARM_CSS,
  CARD_EXP_PER_MILLE,
  CARD_EXP_START_AT,
  __setCardExpStart,
  cardExpWindow,
  searchKeyOf,
  CARD_READY_ATTR,
  __resetCardArm,
  armOfBucket,
  cardArmFor,
  cardArmScript,
  cardBucket,
  readCardArm,
  readCardView,
  variantOfArm,
  CARD_TIMEOUT_ATTR,
} from './experiment';
import { landingBucket } from '../../landingV0/landingVariant';

// A scheduled window for these tests; the code itself ships unscheduled (see the safety test below).
const TEST_START = '2026-11-10T10:00:00+03:30';
__setCardExpStart(TEST_START);
const CARD_EXP_START = Date.parse(TEST_START);
const CARD_EXP_END = CARD_EXP_START + 1 * 60 * 60 * 1000;
const IN = CARD_EXP_START + 30 * 60 * 1000;
const base = { now: IN, host: 'www.paziresh24.com', isApp: false, doctorDevice: false, preview: false, phone: true };
const ids = (n: number) => Array.from({ length: n }, (_, i) => `t-${i}-${(i * 2654435761) >>> 0}`);

describe('card rollout: shipped unscheduled', () => {
  afterAll(() => __setCardExpStart(TEST_START));
  it('as committed, nobody is in an arm at any time (no start until Mohammad orders it)', () => {
    __setCardExpStart(null);
    expect(CARD_EXP_START_AT).toBeNull();
    expect(cardExpWindow().start).toBe(Number.POSITIVE_INFINITY);
    const times = [Date.parse('2026-11-09T12:00:00Z'), Date.parse('2026-11-10T07:00:00Z'), Date.parse('2027-06-01T00:00:00Z'), 8.64e15];
    for (const t of ids(3000)) for (const now of times) expect(cardArmFor({ ...base, terminalId: t, now })).toBeNull();
    for (const t of ids(200)) for (const now of times) expect(runScript({ terminalId: t, now }).arm).toBeNull();
  });
});

describe('card rollout: who is in which arm', () => {
  it('the window is exactly one hour (owner 2026-11-10)', () => {
    expect(cardExpWindow().end - cardExpWindow().start).toBe(1 * 60 * 60 * 1000);
    expect(cardExpWindow().start).toBe(CARD_EXP_START);
  });

  it('1% control, 1% design 1, 1% design 2 — everyone else is outside', () => {
    expect(CARD_EXP_PER_MILLE).toBe(10);
    expect([0, 9, 10, 19, 20, 29, 30, 999].map(armOfBucket)).toEqual(['control', 'control', 'design1', 'design1', 'design2', 'design2', null, null]);
    const counts: Record<string, number> = { control: 0, design1: 0, design2: 0, none: 0 };
    const all = ids(200000);
    all.forEach(t => counts[cardArmFor({ ...base, terminalId: t }) ?? 'none']++);
    for (const arm of ['control', 'design1', 'design2']) {
      expect(counts[arm] / all.length).toBeGreaterThan(0.009);
      expect(counts[arm] / all.length).toBeLessThan(0.011);
    }
  });

  it('the same terminal always gets the same arm; the split is independent of the landing split', () => {
    const t = 'abc-123';
    expect(cardArmFor({ ...base, terminalId: t })).toBe(cardArmFor({ ...base, terminalId: t }));
    const inArm = ids(200000).filter(x => cardBucket(x) < 30);
    const lowLanding = inArm.filter(x => landingBucket(x) < 50).length / inArm.length;
    expect(lowLanding).toBeGreaterThan(0.45);
    expect(lowLanding).toBeLessThan(0.55);
  });

  it('nobody is in an arm before the start or from the end on', () => {
    const t = ids(200000).find(x => cardArmFor({ ...base, terminalId: x }) === 'design1')!;
    expect(cardArmFor({ ...base, terminalId: t, now: CARD_EXP_START - 1 })).toBeNull();
    expect(cardArmFor({ ...base, terminalId: t, now: CARD_EXP_START })).toBe('design1');
    expect(cardArmFor({ ...base, terminalId: t, now: CARD_EXP_END - 1 })).toBe('design1');
    expect(cardArmFor({ ...base, terminalId: t, now: CARD_EXP_END })).toBeNull();
  });

  it('no terminal, the app, a doctor device, a preview link or another host: never in an arm', () => {
    const t = ids(200000).find(x => cardArmFor({ ...base, terminalId: x }) === 'design2')!;
    expect(cardArmFor({ ...base, terminalId: null })).toBeNull();
    expect(cardArmFor({ ...base, terminalId: t, isApp: true })).toBeNull();
    expect(cardArmFor({ ...base, terminalId: t, doctorDevice: true })).toBeNull();
    expect(cardArmFor({ ...base, terminalId: t, preview: true })).toBeNull();
    expect(cardArmFor({ ...base, terminalId: t, host: 'partner.example.com' })).toBeNull();
    expect(cardArmFor({ ...base, terminalId: t, host: 'localhost' })).toBeNull();
    expect(cardArmFor({ ...base, terminalId: t, phone: false })).toBeNull(); // desktop or tablet: never in an arm
  });

  it('design 1 = side by side, design 2 = stacked, control = today’s card', () => {
    expect(variantOfArm('design1')).toBe('icon');
    expect(variantOfArm('design2')).toBe('stack');
    expect(variantOfArm('control')).toBeNull();
    expect(variantOfArm(null)).toBeNull();
  });
});

/** Runs the inline pre-paint script against a fake browser and returns what it set on <html>. */
const runScript = ({
  terminalId,
  now = IN,
  host = 'www.paziresh24.com',
  storage = {},
  cookie = '',
  ua = 'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36',
  standalone = false,
  mobile = true,
  referrer = '',
  listHasCard = true,
}: {
  terminalId?: string;
  now?: number;
  host?: string;
  storage?: Record<string, string>;
  cookie?: string;
  ua?: string;
  standalone?: boolean;
  /** the viewport matches the site's mobile layout (< 768px) */
  mobile?: boolean;
  referrer?: string;
  listHasCard?: boolean;
}) => {
  const attrs: Record<string, string> = {};
  const timers: Array<() => void> = [];
  const fakeDocument = {
    cookie: [terminalId ? `terminal_id=${encodeURIComponent(terminalId)}` : '', cookie].filter(Boolean).join('; '),
    referrer,
    querySelector: () => (listHasCard ? {} : null),
    documentElement: {
      hasAttribute: (k: string) => k in attrs,
      setAttribute: (k: string, v: string) => {
        attrs[k] = v;
      },
    },
  };
  const fakeWindow: Record<string, unknown> = {
    localStorage: { getItem: (k: string) => storage[k] ?? null },
    matchMedia: (q: string) => ({ matches: q.includes('display-mode') ? standalone : q === '(max-width: 767px)' ? mobile : false }),
  };
  const spy = jest.spyOn(Date, 'now').mockReturnValue(now);
  // eslint-disable-next-line no-new-func
  new Function('document', 'window', 'location', 'navigator', 'setTimeout', cardArmScript())(
    fakeDocument,
    fakeWindow,
    { hostname: host, search: '' },
    { userAgent: ua },
    (fn: () => void) => timers.push(fn),
  );
  spy.mockRestore();
  return {
    arm: attrs[CARD_ARM_ATTR] || null,
    ran: CARD_ARM_ATTR in attrs,
    ready: () => (timers.forEach(fn => fn()), CARD_READY_ATTR in attrs),
    window: fakeWindow,
    timedOut: () => CARD_TIMEOUT_ATTR in attrs,
  };
};

describe('pre-paint script', () => {
  it('decides exactly like cardArmFor, terminal by terminal', () => {
    const sample = ids(8000);
    let inArm = 0;
    for (const t of sample) {
      const expected = cardArmFor({ ...base, terminalId: t });
      if (expected) inArm++;
      expect(runScript({ terminalId: t }).arm).toBe(expected);
    }
    expect(inArm).toBeGreaterThan(60);
  });

  it('leaves out the same visitors: outside the window, no terminal, other host, doctor device, previews, the app', () => {
    const t = ids(200000).find(x => cardArmFor({ ...base, terminalId: x }) === 'design1')!;
    expect(runScript({ terminalId: t }).arm).toBe('design1');
    expect(runScript({ terminalId: t, now: CARD_EXP_START - 1 }).arm).toBeNull();
    expect(runScript({ terminalId: t, now: CARD_EXP_END }).arm).toBeNull();
    expect(runScript({}).arm).toBeNull();
    expect(runScript({ terminalId: t, host: 'localhost' }).arm).toBeNull();
    expect(runScript({ terminalId: t, storage: { 'doctor-home-device': '1' } }).arm).toBeNull();
    expect(runScript({ terminalId: t, storage: { doctor_card_live: 'icon' } }).arm).toBeNull();
    expect(runScript({ terminalId: t, storage: { doctor_card_v2: 'stack' } }).arm).toBeNull();
    expect(runScript({ terminalId: t, storage: { visit_price_preview: 'on' } }).arm).toBeNull();
    expect(runScript({ terminalId: t, cookie: 'visit_price_preview=on' }).arm).toBeNull();
    expect(runScript({ terminalId: t, standalone: true }).arm).toBeNull();
    expect(runScript({ terminalId: t, referrer: 'android-app://com.paziresh24' }).arm).toBeNull();
    expect(runScript({ terminalId: t, ua: 'Mozilla/5.0 (Linux; Android 13; wv) Chrome/120' }).arm).toBeNull();
    expect(runScript({ terminalId: t, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605.1.15 Mobile/15E148' }).arm).toBeNull();
  });

  it('phones only: a desktop, a tablet or a wide window is never in an arm (nobody sees the desktop layout)', () => {
    const t = ids(200000).find(x => cardArmFor({ ...base, terminalId: x }) === 'design1')!;
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
    expect(runScript({ terminalId: t, ua: iphone }).arm).toBe('design1');
    const desktop = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
    expect(runScript({ terminalId: t, ua: desktop }).arm).toBeNull();
    expect(runScript({ terminalId: t, ua: desktop, mobile: true }).arm).toBeNull(); // a narrow desktop window
    const androidTablet = 'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
    expect(runScript({ terminalId: t, ua: androidTablet }).arm).toBeNull();
    const oldIpad = 'Mozilla/5.0 (iPad; CPU OS 12_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1';
    expect(runScript({ terminalId: t, ua: oldIpad, mobile: false }).arm).toBeNull(); // «Mobile» but the desktop layout
    expect(runScript({ terminalId: t, mobile: false }).arm).toBeNull(); // a phone in landscape at load: the desktop layout
    // the control arm is phones only too, so the arms compare like with like
    const c = ids(200000).find(x => cardArmFor({ ...base, terminalId: x }) === 'control')!;
    expect(runScript({ terminalId: c, ua: desktop }).arm).toBeNull();
  });

  it('marks <html> as soon as it runs, so «no mark» means only «reached inside the app»', () => {
    expect(runScript({}).ran).toBe(true);
    expect(runScript({ terminalId: 'x', now: CARD_EXP_START - 1 }).ran).toBe(true);
  });

  it('a design arm always gets its list back: a timer shows it after 4s whatever happens, marked as a time-out', () => {
    const t = ids(200000).find(x => cardArmFor({ ...base, terminalId: x }) === 'design2')!;
    const r = runScript({ terminalId: t });
    expect(r.ready()).toBe(true);
    expect(r.timedOut()).toBe(true);
    const c = ids(200000).find(x => cardArmFor({ ...base, terminalId: x }) === 'control')!;
    expect(runScript({ terminalId: c }).ready()).toBe(false); // control hides nothing
  });

  it('the CSS hides only the result list, only for the two design arms, only until ready', () => {
    expect(CARD_ARM_CSS).toContain(`html[${CARD_ARM_ATTR}=design1]:not([${CARD_READY_ATTR}])`);
    expect(CARD_ARM_CSS).toContain(`html[${CARD_ARM_ATTR}=design2]:not([${CARD_READY_ATTR}])`);
    expect(CARD_ARM_CSS).not.toContain('control');
    expect(CARD_ARM_CSS).toContain('[class*="PlasmicSearchResults_resultCardsVerticalStack2"]');
    expect(CARD_ARM_CSS).toContain('[class*="PlasmicSearchResults_topSuggestedCardVerticalStack"]'); // the promoted card too
    expect(CARD_ARM_CSS).toContain('visibility:hidden');
    expect(CARD_ARM_CSS).not.toMatch(/display\s*:\s*none/);
  });
});

describe('pre-paint script: who is «held»', () => {
  it('a page with no doctor card in the list (no results, an error) is shown, and nobody is held', () => {
    const t = ids(200000).find(x => cardArmFor({ ...base, terminalId: x }) === 'design1')!;
    const r = runScript({ terminalId: t, listHasCard: false });
    expect(r.arm).toBe('design1');
    expect(r.ready()).toBe(true);
    expect(r.timedOut()).toBe(false);
  });

  it('a later search hidden by the page stands the script’s timer down (it can no longer mark that search held)', () => {
    const t = ids(200000).find(x => cardArmFor({ ...base, terminalId: x }) === 'design2')!;
    const r = runScript({ terminalId: t });
    r.window.__dcardGen = 1; // set by the page's own hide (hideUntilDrawn)
    expect(r.ready()).toBe(false);
    expect(r.timedOut()).toBe(false);
  });
});

describe('QA look (?dcard_qa=1|2|c): the same path as a visitor in that arm, marked, any time', () => {
  it('the script takes the QA arm outside the window and the share, marks it, and still reveals the list', () => {
    const r = runScript({ terminalId: 'not-in-any-arm', now: CARD_EXP_START - 86400000, cookie: 'dcard_qa=2' });
    expect(r.arm).toBe('design2');
    expect(r.ready()).toBe(true);
    expect(runScript({ cookie: 'dcard_qa=c' }).arm).toBe('control');
    expect(runScript({ cookie: 'dcard_qa=x', now: CARD_EXP_START - 1 }).arm).toBeNull();
  });
});

describe('readCardArm: one arm per page view', () => {
  const env = (terminalId: string | null, doctorDevice = false) => () => ({ terminalId, isApp: false, doctorDevice, preview: false, phone: true });
  const go = (path: string) => window.history.replaceState({}, '', path);
  beforeEach(() => go('/s/tehran/'));
  afterEach(() => {
    __resetCardArm();
    [CARD_ARM_ATTR, CARD_READY_ATTR, CARD_TIMEOUT_ATTR, 'data-dcard-qa'].forEach(a => document.documentElement.removeAttribute(a));
    jest.restoreAllMocks();
    go('/');
  });

  it('a page load takes what the pre-paint script set', () => {
    jest.spyOn(Date, 'now').mockReturnValue(IN);
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design2');
    expect(readCardArm(env(null))).toBe('design2');
  });

  it('the script ran and left the visitor out (empty mark): never decided again later', () => {
    jest.spyOn(Date, 'now').mockReturnValue(IN);
    document.documentElement.setAttribute(CARD_ARM_ATTR, '');
    const inArm = ids(200000).find(x => cardArmFor({ ...base, terminalId: x }) === 'design1')!;
    expect(readCardArm(() => ({ terminalId: inArm, isApp: false, doctorDevice: false, preview: false, phone: true }))).toBeNull();
  });

  it('a doctor found during the visit: the search on screen stays, the next search has no arm', () => {
    jest.spyOn(Date, 'now').mockReturnValue(IN);
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    expect(readCardArm(env(null))).toBe('design1');
    expect(readCardArm(env(null, true))).toBe('design1'); // same search: never switched on screen
    go('/s/mashhad/');
    expect(readCardArm(env(null, true))).toBeNull();
  });

  it('a design arm’s page drawing a search outside the arm (a doctor found) never leaves its list hidden', () => {
    jest.spyOn(Date, 'now').mockReturnValue(IN);
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design2');
    document.documentElement.removeAttribute(CARD_READY_ATTR);
    expect(readCardView(env(null, true), true).arm).toBeNull(); // the first card asks; the doctor flag is already set
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });

  it('only search pages: the same card on the home page is never in an arm', () => {
    jest.spyOn(Date, 'now').mockReturnValue(IN);
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    go('/');
    expect(readCardArm(env(null))).toBeNull();
    go('/s/tehran/');
    expect(readCardArm(env(null))).toBe('design1');
  });

  it('localhost is never in an arm: a search reached inside the app decides «none» and shows the list', () => {
    jest.spyOn(Date, 'now').mockReturnValue(IN);
    expect(readCardArm(env('anything'))).toBeNull();
    expect(document.documentElement.getAttribute(CARD_ARM_ATTR)).toBe('');
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });

  it('held: the failsafe fired before the new cards were drawn ⇒ the whole page load keeps today’s card', () => {
    jest.spyOn(Date, 'now').mockReturnValue(IN);
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    document.documentElement.setAttribute(CARD_TIMEOUT_ATTR, '');
    expect(readCardView(env(null))).toEqual({ arm: 'design1', held: true });
    go('/s/mashhad/');
    expect(readCardView(env(null))).toEqual({ arm: 'design1', held: true });
  });

  it('held arriving after hydration (failsafe at 4s on a page that already read its arm) is seen by the next read', () => {
    jest.spyOn(Date, 'now').mockReturnValue(IN);
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design2');
    const before = readCardView(env(null));
    expect(before).toEqual({ arm: 'design2', held: false });
    expect(readCardView(env(null))).toBe(before); // same object: no re-render while nothing changed
    document.documentElement.setAttribute(CARD_TIMEOUT_ATTR, '');
    expect(readCardView(env(null))).toEqual({ arm: 'design2', held: true });
  });

  it('«more results» (?page=N) is the same search: no switch, not after the window ends either', () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(IN);
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    expect(readCardArm(env(null))).toBe('design1');
    now.mockReturnValue(CARD_EXP_END + 1);
    go('/s/tehran/?page=2');
    expect(readCardArm(env(null))).toBe('design1');
    go('/s/tehran/?page=3&sheets=filters');
    expect(readCardArm(env(null))).toBe('design1');
    expect(searchKeyOf('/s/tehran/', '?page=2&text=x')).toBe(searchKeyOf('/s/tehran/', '?text=x'));
  });

  it('a search reached inside the app hides a design arm’s list too, until its cards are drawn', () => {
    jest.useFakeTimers();
    try {
      jest.spyOn(Date, 'now').mockReturnValue(IN);
      // no pre-paint mark (a search reached from the home page); QA design 2 takes the very same path as a visitor in it
      const qaEnv = () => ({ terminalId: 'x', isApp: false, doctorDevice: false, preview: false, phone: false, qa: '2' }); // a QA look works on any device
      // the page asks first (before its results): nothing hidden yet, no failsafe running
      expect(readCardArm(qaEnv)).toBe('design2');
      jest.advanceTimersByTime(5000);
      expect(document.documentElement.hasAttribute(CARD_TIMEOUT_ATTR)).toBe(false);
      const list = document.createElement('div');
      list.className = 'PlasmicSearchResults_resultCardsVerticalStack2__x';
      list.innerHTML = '<div data-doctor-slug="dr-x"></div>';
      document.body.appendChild(list);
      // the first card asks: hidden until drawn
      expect(readCardView(qaEnv, true).arm).toBe('design2');
      expect(document.documentElement.getAttribute(CARD_ARM_ATTR)).toBe('design2');
      expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(false);
      jest.advanceTimersByTime(4000);
      expect(document.documentElement.hasAttribute(CARD_TIMEOUT_ATTR)).toBe(true);
      expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true); // no page hook: shown at once
      list.remove();
    } finally {
      jest.useRealTimers();
    }
  });

  it('the arm stays for a page already seen, even after the window ends (Back too); a new search follows the end', () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(IN);
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    expect(readCardArm(env(null))).toBe('design1');
    now.mockReturnValue(CARD_EXP_END + 1);
    expect(readCardArm(env(null))).toBe('design1');
    go('/s/tehran/?sheets=filters');
    expect(readCardArm(env(null))).toBe('design1'); // a sheet opening is the same view
    go('/s/mashhad/');
    expect(readCardArm(env(null))).toBeNull();
    go('/s/tehran/');
    expect(readCardArm(env(null))).toBe('design1'); // Back to the page seen before
  });
});
