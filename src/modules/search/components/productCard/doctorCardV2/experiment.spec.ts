import {
  CARD_ARM_ATTR,
  CARD_ARM_CSS,
  CARD_DESK_FRAME_CSS,
  CARD_EXP_PER_MILLE,
  CARD_EXP_START_AT,
  __setCardExpStart,
  cardExpWindow,
  searchKeyOf,
  CARD_READY_ATTR,
  CARD_READY_TIMEOUT_MS,
  isHeldSearch,
  __resetCardArm,
  armOfBucket,
  cardArmFor,
  cardArmScript,
  DESKTOP_CARD_QUERY,
  GEN_KEY,
  cardBucket,
  readCardArm,
  readCardView,
  variantOfArm,
  CARD_TIMEOUT_ATTR,
  CARD_ENTRY_ATTR,
  CARD_LEAK_ATTR,
  CARD_SSR_ATTR,
  CARD_EXP_SEED_MS,
  CDN_KEYS_ARM_COOKIE,
  parseArmCookie,
  ssrCardArm,
  CARD_SSR_GB_ATTR,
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

  it('design 2 = stacked, design 1 («کنار هم» removed 2026-11-22) = stacked too, control = today’s card', () => {
    expect(variantOfArm('design1')).toBe('stack');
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
  desktop = false,
  referrer = '',
  search = '',
  ssr,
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
  /** the viewport matches the new card's desktop layouts (DESKTOP_CARD_QUERY: ≥768px with a mouse) */
  desktop?: boolean;
  referrer?: string;
  search?: string;
  /** the marker the server draws for a page drawn in an arm */
  ssr?: { arm: string; qa?: boolean; gb?: boolean };
}) => {
  const attrs: Record<string, string> = {};
  const timers: Array<() => void> = [];
  const jar = new Map<string, string>();
  const writes: string[] = [];
  if (terminalId) jar.set('terminal_id', encodeURIComponent(terminalId));
  cookie
    .split('; ')
    .filter(Boolean)
    .forEach(c => jar.set(c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)));
  const fakeDocument = {
    get cookie() {
      return Array.from(jar).map(([k, v]) => `${k}=${v}`).join('; ');
    },
    set cookie(v: string) {
      writes.push(v);
      const [pair] = v.split('; ');
      const k = pair.slice(0, pair.indexOf('='));
      if (/max-age=0(;|$)/.test(v)) jar.delete(k);
      else jar.set(k, pair.slice(pair.indexOf('=') + 1));
    },
    referrer,
    querySelector: (sel: string) =>
      sel.includes(CARD_SSR_ATTR) && ssr
        ? {
            getAttribute: () => ssr.arm,
            hasAttribute: (k: string) => (k === 'data-dcard-ssr-qa' && !!ssr.qa) || (k === 'data-dcard-ssr-gb' && !!ssr.gb),
          }
        : null,
    documentElement: {
      hasAttribute: (k: string) => k in attrs,
      setAttribute: (k: string, v: string) => {
        attrs[k] = v;
      },
    },
  };
  const fakeWindow: Record<string, unknown> = {
    localStorage: { getItem: (k: string) => storage[k] ?? null },
    matchMedia: (q: string) => ({
      matches: q.includes('display-mode') ? standalone : q === '(max-width: 767px)' ? mobile : q === DESKTOP_CARD_QUERY ? desktop : false,
    }),
  };
  const spy = jest.spyOn(Date, 'now').mockReturnValue(now);
  // eslint-disable-next-line no-new-func
  new Function('document', 'window', 'location', 'navigator', 'setTimeout', cardArmScript())(
    fakeDocument,
    fakeWindow,
    { hostname: host, search, protocol: 'https:' },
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
    attrs,
    armCookie: jar.get('dcard_arm') ?? null,
    writes,
    timers,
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
    expect(runScript({ terminalId: t, storage: { visit_price_preview: 'on' } }).arm).toBeNull();
    // a value left by the old «stays on» link no longer takes the browser out of the arms (Mohammad 2026-11-23)
    expect(runScript({ terminalId: t, storage: { doctor_card_live: 'stack' } }).arm).toBe(runScript({ terminalId: t }).arm);
    expect(runScript({ terminalId: t, storage: { doctor_card_v2: 'stack' } }).arm).toBeNull();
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

  it('hides nothing: the list is shown at once, no timer runs, and a page load not drawn by the server is an entry', () => {
    const t = ids(200000).find(x => cardArmFor({ ...base, terminalId: x }) === 'design2')!;
    const r = runScript({ terminalId: t });
    expect(r.arm).toBe('design2');
    expect(CARD_READY_ATTR in r.attrs).toBe(true);
    expect(r.timers).toHaveLength(0);
    expect(CARD_ENTRY_ATTR in r.attrs).toBe(true); // today's card for this page load, reported as entry_design2
    expect(r.timedOut()).toBe(false);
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

  it('desktop page frame: the page box takes the header box, only on a real desktop in a design arm, never on today\'s card', () => {
    expect(CARD_ARM_CSS).toContain(CARD_DESK_FRAME_CSS);
    expect(CARD_DESK_FRAME_CSS.startsWith(`@media ${DESKTOP_CARD_QUERY}{`)).toBe(true);
    expect(CARD_DESK_FRAME_CSS).toContain(`html[${CARD_ARM_ATTR}=design2]:not([data-dcard-dual=d]) .container:has([class*="PlasmicSearchResults_resultCardsVerticalStack2"])`);
    expect(CARD_DESK_FRAME_CSS).toContain('{width:calc(100% - 32px);max-width:1280px}');
    expect(CARD_DESK_FRAME_CSS).not.toContain('control');
    // the hiding rule is unchanged: the frame rule is the only thing after it
    expect(CARD_ARM_CSS.indexOf('{visibility:hidden}')).toBeLessThan(CARD_ARM_CSS.indexOf('@media'));
  });
});

describe('pre-paint script: the arm cookie (what the server reads)', () => {
  const inArm = (arm: string) => ids(200000).find(x => cardArmFor({ ...base, terminalId: x }) === arm)!;

  it('a visitor in an arm gets the cookie until the end of the window; nobody else ever gets one', () => {
    const r = runScript({ terminalId: inArm('design1') });
    expect(r.armCookie).toBe('design1');
    const w = r.writes.find(x => x.startsWith('dcard_arm=design1'))!;
    expect(w).toContain(`max-age=${Math.ceil((CARD_EXP_END - IN) / 1000)}`);
    expect(w).toContain('path=/');
    expect(w).toContain('secure');
    expect(runScript({ terminalId: inArm('control') }).armCookie).toBe('control');
    const out = ids(3000).filter(x => !cardArmFor({ ...base, terminalId: x }));
    for (const t of out.slice(0, 300)) expect(runScript({ terminalId: t }).writes).toEqual([]);
  });

  it('written from a day before the start (nothing drawn, no arm on the page), never earlier, never after the end', () => {
    const before = runScript({ terminalId: inArm('design2'), now: CARD_EXP_START - CARD_EXP_SEED_MS + 1000 });
    expect(before.armCookie).toBe('design2');
    expect(before.arm).toBeNull(); // before the start: today's page, not even an entry
    expect(CARD_ENTRY_ATTR in before.attrs).toBe(false);
    expect(runScript({ terminalId: inArm('design2'), now: CARD_EXP_START - CARD_EXP_SEED_MS - 1 }).writes).toEqual([]);
    expect(runScript({ terminalId: inArm('design2'), now: CARD_EXP_END }).writes).toEqual([]);
  });

  it('removed when the browser is out: a doctor device, a preview, the app, a desktop, after the end', () => {
    const t = inArm('design1');
    const gone = (o: Parameters<typeof runScript>[0]) => runScript({ terminalId: t, cookie: 'dcard_arm=design1', ...o }).armCookie;
    expect(gone({ storage: { 'doctor-home-device': '1' } })).toBeNull();
    expect(gone({ storage: { visit_price_preview: 'on' } })).toBeNull();
    expect(gone({ standalone: true })).toBeNull();
    expect(gone({ mobile: false })).toBeNull();
    expect(gone({ now: CARD_EXP_END + 1 })).toBeNull();
    expect(gone({})).toBe('design1');
  });

  it('a page the server drew in an arm: that arm, shown at once, marked as drawn by the server, not an entry', () => {
    const t = inArm('design1');
    const r = runScript({ terminalId: t, cookie: 'dcard_arm=design1', ssr: { arm: 'design1' } });
    expect(r.arm).toBe('design1');
    expect(r.attrs[CARD_SSR_ATTR]).toBe('design1');
    expect(CARD_READY_ATTR in r.attrs).toBe(true);
    expect(CARD_ENTRY_ATTR in r.attrs).toBe(false);
    expect(CARD_LEAK_ATTR in r.attrs).toBe(false);
    expect(r.writes).toEqual([]);
  });

  it('a server-drawn page on a doctor device or a preview browser: the page stays, the cookie goes (next page load is out)', () => {
    const t = inArm('design1');
    const r = runScript({ terminalId: t, cookie: 'dcard_arm=design1', ssr: { arm: 'design1' }, storage: { 'doctor-home-device': '1' } });
    expect(r.arm).toBe('design1');
    expect(r.armCookie).toBeNull();
    expect(runScript({ terminalId: t, cookie: 'dcard_arm=design1', ssr: { arm: 'design1' }, storage: { visit_price_preview: 'on' } }).armCookie).toBeNull();
    expect(runScript({ terminalId: t, cookie: 'dcard_arm=qa_design1', ssr: { arm: 'design1', qa: true }, storage: { 'doctor-home-device': '1' } }).armCookie).toBe('qa_design1');
  });

  it('a server-drawn design arm on a desktop: the list waits for the first card commit (no phone card first), failsafe after 4 s', () => {
    for (const arm of ['design1', 'design2']) {
      const t = inArm(arm);
      const r = runScript({ terminalId: t, cookie: `dcard_arm=${arm}`, ssr: { arm }, mobile: false, desktop: true });
      expect(r.arm).toBe(arm);
      expect(CARD_READY_ATTR in r.attrs).toBe(false); // hidden by CARD_ARM_CSS until markCardsReady
      expect(r.timers).toHaveLength(1);
      expect(r.ready()).toBe(true); // the failsafe shows it
    }
    // a JS hide since (a later search) owns the list: the pre-paint timer stands down
    const t = inArm('design2');
    const r = runScript({ terminalId: t, cookie: 'dcard_arm=design2', ssr: { arm: 'design2' }, mobile: false, desktop: true });
    r.window[GEN_KEY] = 1;
    expect(r.ready()).toBe(false);
    // the phone and today's card (control) are shown at once, as before
    expect(CARD_READY_ATTR in runScript({ terminalId: t, cookie: 'dcard_arm=design2', ssr: { arm: 'design2' } }).attrs).toBe(true);
    const c = inArm('control');
    expect(CARD_READY_ATTR in runScript({ terminalId: c, cookie: 'dcard_arm=control', ssr: { arm: 'control' }, mobile: false, desktop: true }).attrs).toBe(true);
  });

  it('a server-drawn arm this browser is not in (a CDN copy for someone else) is marked as a leak, never switched', () => {
    const r = runScript({ terminalId: 'out', ssr: { arm: 'design2' } });
    expect(r.arm).toBe('design2'); // the page keeps what it shows: no switch on screen
    expect(r.attrs[CARD_LEAK_ATTR]).toBe('none');
    expect(runScript({ terminalId: 'x', cookie: 'dcard_arm=design1', ssr: { arm: 'design2' } }).attrs[CARD_LEAK_ATTR]).toBe('design1');
  });
});

describe('QA look (?dcard_qa=1|2|c): the same path as a visitor in that arm, marked, any time', () => {
  it('?dcard_qa= writes a QA cookie for a day, ?dcard_qa=0 removes it', () => {
    const r = runScript({ search: '?dcard_qa=2', now: CARD_EXP_START - 10 * 86400000 });
    expect(r.armCookie).toBe('qa_design2');
    expect(r.writes[0]).toContain('max-age=86400');
    expect(runScript({ search: '?dcard_qa=0', cookie: 'dcard_arm=qa_design1' }).armCookie).toBeNull();
  });

  it('with the server’s QA page: drawn, marked QA, no leak', () => {
    const r = runScript({ search: '?dcard_qa=1', ssr: { arm: 'design1', qa: true } });
    expect(r.arm).toBe('design1');
    expect('data-dcard-qa' in r.attrs).toBe(true);
    expect(CARD_LEAK_ATTR in r.attrs).toBe(false);
    expect(CARD_ENTRY_ATTR in r.attrs).toBe(false);
  });

  it('a QA cookie on a page the server did not draw: exactly what an entry visitor sees (today’s card), marked QA', () => {
    const r = runScript({ cookie: 'dcard_arm=qa_control', now: CARD_EXP_START - 1 });
    expect(r.arm).toBe('control');
    expect('data-dcard-qa' in r.attrs).toBe(true);
    expect(CARD_ENTRY_ATTR in r.attrs).toBe(true);
    expect(r.armCookie).toBe('qa_control'); // never removed by the window
  });
});

describe('ssrCardArm: what the server draws', () => {
  const at = { host: 'www.paziresh24.com', now: IN };
  it('?dcard_qa= is drawn at any time (it is in the URL, so the CDN keeps the page apart)', () => {
    expect(ssrCardArm({ ...at, qaParam: '1', now: 0 })).toEqual({ arm: 'design1', qa: true });
    expect(ssrCardArm({ ...at, qaParam: 'c' })).toEqual({ arm: 'control', qa: true });
    expect(ssrCardArm({ ...at, qaParam: '0' })).toBeNull();
    expect(ssrCardArm({ ...at, qaParam: '1', host: 'partner.example.com' })).toBeNull();
  });
  it('a start time is never set while the server cannot read the cookie (every page would be an entry)', () => {
    if (CARD_EXP_START_AT !== null) expect(CDN_KEYS_ARM_COOKIE).toBe(true);
  });
  it('a preview link is never drawn in an arm', () => {
    expect(ssrCardArm({ ...at, qaParam: '1', query: { dcard_qa: '1', visit_price_preview: '1' } })).toBeNull();
  });
  it('as committed, the cookie is never read: the CDN does not key /s/* on it yet', () => {
    expect(CDN_KEYS_ARM_COOKIE).toBe(false);
    expect(ssrCardArm({ ...at, cookie: 'design1' })).toBeNull();
  });
  it('once the CDN keys on it: a real arm only inside the window; QA any time; junk never', () => {
    const k = { ...at, cdnKeysCookie: true };
    expect(ssrCardArm({ ...k, cookie: 'design2' })).toEqual({ arm: 'design2', qa: false });
    expect(ssrCardArm({ ...k, cookie: 'design2', now: CARD_EXP_START - 1 })).toBeNull();
    expect(ssrCardArm({ ...k, cookie: 'design2', now: CARD_EXP_END })).toBeNull();
    expect(ssrCardArm({ ...k, cookie: 'qa_design1', now: 0 })).toEqual({ arm: 'design1', qa: true });
    expect(ssrCardArm({ ...k, cookie: 'design3' })).toBeNull();
    expect(ssrCardArm({ ...k, cookie: undefined })).toBeNull();
    expect(parseArmCookie('qa_control')).toEqual({ arm: 'control', qa: true });
  });
});

describe('readCardArm: one arm per page view', () => {
  const env = (terminalId: string | null, doctorDevice = false) => () => ({ terminalId, isApp: false, doctorDevice, preview: false, phone: true });
  const go = (path: string) => window.history.replaceState({}, '', path);
  beforeEach(() => go('/s/tehran/'));
  afterEach(() => {
    __resetCardArm();
    [CARD_ARM_ATTR, CARD_READY_ATTR, CARD_TIMEOUT_ATTR, CARD_ENTRY_ATTR, CARD_SSR_ATTR, 'data-dcard-qa'].forEach(a => document.documentElement.removeAttribute(a));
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

  it('the timeout attribute alone (measurement) holds nothing: only a search whose own failsafe fired is held (owner 2026-11-12)', () => {
    jest.spyOn(Date, 'now').mockReturnValue(IN);
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design2');
    const before = readCardView(env(null));
    expect(before).toEqual({ arm: 'design2', held: false, entry: false });
    expect(readCardView(env(null))).toBe(before); // same object: no re-render while nothing changed
    document.documentElement.setAttribute(CARD_TIMEOUT_ATTR, '');
    expect(readCardView(env(null))).toBe(before);
    go('/s/mashhad/');
    expect(readCardView(env(null))).toEqual({ arm: 'design2', held: false, entry: false });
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
      const qaEnv = () => ({ terminalId: 'x', isApp: false, doctorDevice: false, preview: false, phone: false, armCookie: 'qa_design2' }); // a QA look works on any device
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

  it('an entry page load: the arm is reported, today’s card is drawn, nothing is hidden', () => {
    jest.spyOn(Date, 'now').mockReturnValue(IN);
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    document.documentElement.setAttribute(CARD_ENTRY_ATTR, '');
    document.documentElement.setAttribute(CARD_READY_ATTR, '');
    expect(readCardView(env(null), true)).toEqual({ arm: 'design1', held: false, entry: true });
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
    go('/s/mashhad/'); // the next search of that page load too: never switched within the page load
    expect(readCardView(env(null), true)).toEqual({ arm: 'design1', held: false, entry: true });
    expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });

  it('the search the server drew stays in the arm whatever: a doctor found, the window’s end (never switched on screen)', () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(CARD_EXP_END + 5);
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
    document.documentElement.setAttribute(CARD_SSR_ATTR, 'design1');
    expect(readCardView(env(null, true), true)).toEqual({ arm: 'design1', held: false, entry: false });
    go('/s/mashhad/'); // a new search after the end, by a doctor: out
    expect(readCardView(env(null, true), true).arm).toBeNull();
    now.mockRestore();
  });

  it('one slow search keeps today’s card for itself only: the server-drawn search and every later search stay in the arm (owner 2026-11-12)', () => {
    jest.useFakeTimers();
    const list = document.createElement('div');
    list.className = 'PlasmicSearchResults_resultCardsVerticalStack2';
    list.innerHTML = '<div data-doctor-slug="dr-a"></div>';
    document.body.appendChild(list);
    try {
      jest.spyOn(Date, 'now').mockReturnValue(IN);
      document.documentElement.setAttribute(CARD_ARM_ATTR, 'design1');
      document.documentElement.setAttribute(CARD_SSR_ATTR, 'design1');
      document.documentElement.setAttribute(CARD_READY_ATTR, '');
      expect(readCardView(env(null), true).held).toBe(false);
      // a search inside the app whose new cards are not drawn within the failsafe: held
      go('/s/mashhad/');
      expect(readCardView(env(null), true).held).toBe(false);
      jest.advanceTimersByTime(CARD_READY_TIMEOUT_MS + 1);
      expect(readCardView(env(null), true)).toEqual({ arm: 'design1', held: true, entry: false });
      expect(isHeldSearch()).toBe(true);
      // the next search is drawn in the arm again (it used to keep today's card for the rest of the visit)
      go('/s/shiraz/');
      expect(readCardView(env(null), true)).toEqual({ arm: 'design1', held: false, entry: false });
      expect(isHeldSearch()).toBe(false); // its «ready» event no longer says timed_out
      document.documentElement.setAttribute(CARD_READY_ATTR, '');
      jest.advanceTimersByTime(CARD_READY_TIMEOUT_MS + 1);
      expect(readCardView(env(null), true).held).toBe(false);
      // Back: the server-drawn search and the slow one each show what they showed
      go('/s/tehran/');
      expect(readCardView(env(null), true)).toEqual({ arm: 'design1', held: false, entry: false });
      go('/s/mashhad/');
      expect(readCardView(env(null), true).held).toBe(true);
    } finally {
      list.remove();
      jest.useRealTimers();
    }
  });

  it('a leaked page (the server drew an arm this browser is not in): that page stays, every later search is out', () => {
    jest.spyOn(Date, 'now').mockReturnValue(IN);
    document.documentElement.setAttribute(CARD_ARM_ATTR, 'design2');
    document.documentElement.setAttribute(CARD_SSR_ATTR, 'design2');
    document.documentElement.setAttribute(CARD_LEAK_ATTR, 'none');
    expect(readCardView(env(null), true).arm).toBe('design2');
    go('/s/mashhad/');
    expect(readCardView(env(null), true).arm).toBeNull();
    document.documentElement.removeAttribute(CARD_LEAK_ATTR);
  });

  it('a page the server drew: its own search is never hidden; a later search inside the app is, until drawn', () => {
    jest.useFakeTimers();
    try {
      jest.spyOn(Date, 'now').mockReturnValue(IN);
      document.documentElement.setAttribute(CARD_ARM_ATTR, 'design2');
      document.documentElement.setAttribute(CARD_SSR_ATTR, 'design2');
      document.documentElement.setAttribute(CARD_READY_ATTR, '');
      expect(readCardView(env(null), true)).toEqual({ arm: 'design2', held: false, entry: false });
      expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(true);
      go('/s/mashhad/');
      readCardView(env(null), true);
      expect(document.documentElement.hasAttribute(CARD_READY_ATTR)).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('GrowthBook arm (a logged-in phone visitor, decided on the server)', () => {
  it('ssrCardArm draws the GrowthBook arm on www only, never on a preview link; the QA link still wins', () => {
    const now = Date.now();
    expect(ssrCardArm({ host: 'www.paziresh24.com', now, gbArm: 'design2' })).toEqual({ arm: 'design2', qa: false, gb: true });
    expect(ssrCardArm({ host: 'www.paziresh24.com', now, gbArm: 'control' })).toEqual({ arm: 'control', qa: false, gb: true });
    expect(ssrCardArm({ host: 'p24-patient.darkube.app', now, gbArm: 'design1' })).toBeNull();
    expect(ssrCardArm({ host: 'www.paziresh24.com', now, gbArm: 'design1', query: { doctor_card_live: '1' } })).toBeNull();
    expect(ssrCardArm({ host: 'www.paziresh24.com', now, gbArm: 'design1', qaParam: 'c' })).toEqual({ arm: 'control', qa: true });
    expect(ssrCardArm({ host: 'www.paziresh24.com', now, gbArm: null })).toBeNull();
    expect(ssrCardArm({ host: 'www.paziresh24.com', now, gbArm: 'other' as never })).toBeNull();
  });

  it('the shipped code keeps the cookie path and the terminal split off: only GrowthBook or the QA link draw an arm', () => {
    expect(CARD_EXP_START_AT).toBeNull();
    expect(CDN_KEYS_ARM_COOKIE).toBe(false);
  });

  it('pre-paint: a GrowthBook page is that arm at once, marked, no cookie needed, never a leak, nothing written', () => {
    const r = runScript({ terminalId: 'anyone', ssr: { arm: 'design1', gb: true }, now: Date.parse('2027-01-01T00:00:00Z') });
    expect(r.arm).toBe('design1');
    expect(CARD_SSR_GB_ATTR in r.attrs).toBe(true);
    expect(CARD_READY_ATTR in r.attrs).toBe(true);
    expect(CARD_LEAK_ATTR in r.attrs).toBe(false);
    expect(CARD_ENTRY_ATTR in r.attrs).toBe(false);
    expect(r.writes).toEqual([]);
    // the same page without the GrowthBook mark (a cookie arm) and no cookie is still a leak, as before
    expect(runScript({ terminalId: 'anyone', ssr: { arm: 'design1' } }).attrs[CARD_LEAK_ATTR]).toBe('none');
  });
});

describe('GrowthBook arm: later searches of the same page load', () => {
  const env = (doctorDevice = false) => () => ({ terminalId: null, isApp: false, doctorDevice, preview: false, phone: true });
  const go = (path: string) => window.history.replaceState({}, '', path);
  const root = document.documentElement;
  const drawn = (arm: string) => {
    root.setAttribute(CARD_ARM_ATTR, arm);
    root.setAttribute(CARD_SSR_ATTR, arm);
    root.setAttribute(CARD_SSR_GB_ATTR, '');
    root.setAttribute(CARD_READY_ATTR, '');
  };
  beforeEach(() => go('/s/tehran/psychiatry/'));
  afterEach(() => {
    __resetCardArm();
    [CARD_ARM_ATTR, CARD_READY_ATTR, CARD_TIMEOUT_ATTR, CARD_ENTRY_ATTR, CARD_SSR_ATTR, CARD_SSR_GB_ATTR, CARD_LEAK_ATTR].forEach(a =>
      root.removeAttribute(a),
    );
    jest.restoreAllMocks();
    go('/');
  });

  it('the page itself and a later search inside the app stay in the arm (no code window: GrowthBook decides)', () => {
    __setCardExpStart(null);
    try {
      drawn('design2');
      expect(readCardView(env(), true)).toEqual({ arm: 'design2', held: false, entry: false });
      go('/s/mashhad/');
      expect(readCardView(env(), true).arm).toBe('design2');
    } finally {
      __setCardExpStart(TEST_START);
    }
  });

  it('a doctor found during the visit: the page on screen stays, the next search is today’s card', () => {
    __setCardExpStart(null);
    try {
      drawn('design1');
      expect(readCardView(env(true), true).arm).toBe('design1');
      go('/s/mashhad/');
      expect(readCardView(env(true), true).arm).toBeNull();
    } finally {
      __setCardExpStart(TEST_START);
    }
  });

  it('a preview opened during the visit: the page on screen stays, the next search is today’s card', () => {
    __setCardExpStart(null);
    try {
      drawn('design2');
      const previewEnv = () => ({ terminalId: null, isApp: false, doctorDevice: false, preview: true, phone: true });
      expect(readCardView(previewEnv, true).arm).toBe('design2');
      go('/s/mashhad/');
      expect(readCardView(previewEnv, true).arm).toBeNull();
    } finally {
      __setCardExpStart(TEST_START);
    }
  });

  it('control: today’s card everywhere, still tagged as control', () => {
    __setCardExpStart(null);
    try {
      drawn('control');
      expect(readCardView(env(), true).arm).toBe('control');
      go('/s/mashhad/');
      expect(readCardView(env(), true).arm).toBe('control');
    } finally {
      __setCardExpStart(TEST_START);
    }
  });
});
