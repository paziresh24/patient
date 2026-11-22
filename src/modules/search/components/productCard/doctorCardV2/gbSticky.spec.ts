/**
 * A visitor GrowthBook put in an arm stays in that arm for the visit (owner 2026-11-10: «صفحه بین طراحی هامون نپره»،
 * «انقد با کاربر بازی نکن، نرو و بیا»). Measured 2026-11-10 on the live rollout: 15–22% of the searches after a
 * visitor's first armed search had no arm, and no card_exp_* event came after them — the visitor saw today's card. The
 * cause: a page load that was not a search (profile, factor, the app's home, Back from the bank) followed by a search
 * inside the app; the browser decided alone and knew nothing of GrowthBook (the server's arm never reaches a client-side
 * navigation: data requests get empty props).
 *
 * The page the server drew in a GrowthBook arm carries the arm, when it was drawn and a print of the user id; the
 * pre-paint script keeps them in `dcard_gb` until 15 minutes after that draw. On www the login cookie is HttpOnly (no
 * script can read it), so these tests never give the script a readable token.
 */
import {
  CARD_ARM_ATTR,
  CARD_ENTRY_ATTR,
  CARD_GB_COOKIE,
  CARD_GB_STICKY_ATTR,
  CARD_GB_KEEP_MS,
  CARD_GB_STICKY_MS,
  CARD_LEAK_ATTR,
  CARD_READY_ATTR,
  CARD_SSR_AT_ATTR,
  CARD_SSR_ATTR,
  CARD_SSR_GB_ATTR,
  CARD_SSR_PRINT_ATTR,
  CARD_TIMEOUT_ATTR,
  __resetCardArm,
  __setCardExpStart,
  cardArmScript,
  gbCookieArm,
  idPrint,
  readCardView,
} from './experiment';
import { cardSsrFor } from './ssr';
import { CARD_FIXED_DEFAULT, __setCardFixed } from './experiment';

// the measured rollout's own path (before the fixed card, experiment.ts `cardFixed()`); the fixed card: fixedCard.spec.ts
beforeAll(() => __setCardFixed(null));
afterAll(() => __setCardFixed(CARD_FIXED_DEFAULT));

const USER = '123456';
const OTHER = '999999';
const PHONE_UA = 'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36';
const NOW = Date.parse('2026-11-12T18:00:00Z');
const gbValue = (arm: string, user = USER) => `${arm}.${idPrint(user)}`;

describe('dcard_gb: the arm GrowthBook gave, bound to the user', () => {
  it('the print is the same for the same user, different for another, and is not the id itself', () => {
    expect(idPrint(USER)).toBe(idPrint(123456));
    expect(idPrint(USER)).not.toBe(idPrint(OTHER));
    expect(idPrint(USER)).toMatch(/^[0-9a-z]+$/);
    expect(idPrint(USER)).not.toContain(USER);
  });

  it('read back only for the same user, only for a real arm', () => {
    expect(gbCookieArm(gbValue('design2'), USER)).toBe('design2');
    expect(gbCookieArm(gbValue('control'), 123456)).toBe('control');
    expect(gbCookieArm(gbValue('design2'), OTHER)).toBeNull();
    for (const nobody of ['', null, undefined]) expect(gbCookieArm(gbValue('design2'), nobody)).toBeNull();
    expect(gbCookieArm(`design3.${idPrint(USER)}`, USER)).toBeNull();
    expect(gbCookieArm('design2', USER)).toBeNull();
    expect(gbCookieArm(undefined, USER)).toBeNull();
  });

  it('15 minutes: no longer than the CDN keeps a page drawn for this login', () => {
    expect(CARD_GB_STICKY_MS).toBe(15 * 60 * 1000);
  });

  it('the server puts the print on a GrowthBook page only (never on a QA page, never for anyone else)', async () => {
    const base = { host: 'www.paziresh24.com', searchData: {}, factorModalSlugs: [], now: NOW, get: async () => ({}), channels: async () => [], presence: async () => [] };
    const gb = { arm: 'design2' as const, userId: USER, experiment: null, variation: null, hash: null, meMs: 10 };
    const page = await cardSsrFor({ ...base, query: {}, gb } as never);
    expect(page).toMatchObject({ arm: 'design2', gb: true, gbPrint: idPrint(USER), gbInfo: { drawnAt: NOW } });
    expect(await cardSsrFor({ ...base, query: { dcard_qa: '2' } } as never)).not.toHaveProperty('gbPrint');
    expect(await cardSsrFor({ ...base, query: {}, gb: null } as never)).toBeNull();
  });
});

/** Runs the pre-paint script against a fake browser (same double as experiment.spec.ts, with the marker's time and print). */
const runScript = ({
  cookie = '',
  ssr,
  now = NOW,
  storage = {},
}: {
  cookie?: string;
  ssr?: { arm: string; gb?: boolean; qa?: boolean; at?: number; print?: string };
  now?: number;
  storage?: Record<string, string>;
}) => {
  const attrs: Record<string, string> = {};
  const jar = new Map<string, string>();
  const writes: string[] = [];
  cookie
    .split('; ')
    .filter(Boolean)
    .forEach(c => jar.set(c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)));
  const own: Record<string, string | undefined> = ssr
    ? {
        [CARD_SSR_ATTR]: ssr.arm,
        ...(ssr.gb && { [CARD_SSR_GB_ATTR]: '' }),
        ...(ssr.qa && { 'data-dcard-ssr-qa': '' }),
        ...(ssr.at !== undefined && { [CARD_SSR_AT_ATTR]: String(ssr.at) }),
        ...(ssr.print !== undefined && { [CARD_SSR_PRINT_ATTR]: ssr.print }),
      }
    : {};
  const marker = ssr ? { getAttribute: (k: string) => own[k] ?? null, hasAttribute: (k: string) => k in own } : null;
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
    documentElement: {
      hasAttribute: (k: string) => k in attrs,
      setAttribute: (k: string, v: string) => {
        attrs[k] = v;
      },
    },
  };
  const fakeWindow = {
    localStorage: { getItem: (k: string) => storage[k] ?? null },
    matchMedia: (q: string) => ({ matches: q === '(max-width: 767px)' }),
  };
  const spy = jest.spyOn(Date, 'now').mockReturnValue(now);
  // eslint-disable-next-line no-new-func
  new Function('document', 'window', 'location', 'navigator', 'setTimeout', cardArmScript())(
    fakeDocument,
    fakeWindow,
    { hostname: 'www.paziresh24.com', search: '', protocol: 'https:' },
    { userAgent: PHONE_UA },
    () => undefined,
  );
  spy.mockRestore();
  const gbWrite = writes.filter(w => w.startsWith(`${CARD_GB_COOKIE}=`));
  return { attrs, arm: attrs[CARD_ARM_ATTR] || null, writes, gbWrite, gbCookie: jar.get(CARD_GB_COOKIE) ?? null };
};
const TO_END = 7 * 24 * 3600; // rolling: 7 days from the last page or search drawn in the arm
const maxAge = (w: string) => Number(/max-age=(\d+)/.exec(w)?.[1]);
const gbPage = (over: Partial<{ arm: string; at: number; print: string }> = {}) => ({ arm: 'design2', gb: true, at: NOW, print: idPrint(USER), ...over });

describe('pre-paint: a page the server drew in a GrowthBook arm keeps the arm for the visit', () => {
  it('writes dcard_gb (arm + user print, no login cookie needed) until the end of the phase, from a fresh page only', () => {
    const r = runScript({ cookie: 'terminal_id=clinic-1', ssr: gbPage() });
    expect(r.arm).toBe('design2');
    expect(r.gbCookie).toBe(gbValue('design2'));
    expect(r.gbWrite).toHaveLength(1);
    expect(r.gbWrite[0]).toMatch(new RegExp(`; path=/; max-age=${TO_END}; samesite=lax; secure$`));
    // a CDN copy drawn 10 minutes ago is still fresh: kept to the end of the phase too
    expect(maxAge(runScript({ ssr: gbPage({ at: NOW - 10 * 60 * 1000 }) }).gbWrite[0])).toBe(TO_END);
    // drawn 15 minutes ago or more: nothing written (an old copy never revives an arm a stop has ended)
    expect(runScript({ ssr: gbPage({ at: NOW - 15 * 60 * 1000 }) }).gbWrite).toEqual([]);
  });

  // Owner 2026-11-16 («اینارو درست پیش ببر»): the fixed end of phase had to be moved by hand at every phase change, and
  // when it was not, design visitors fell back to today's card (2026-11-14). Now a rolling lifetime: no date to forget.
  // Red before the change: the max-age ran to 2026-11-17 09:00 and was 900 s after it.
  it('lasts 7 days from the draw, on any date (no end of phase to move by hand)', () => {
    expect(CARD_GB_KEEP_MS).toBe(7 * 24 * 3600 * 1000);
    for (const at of [Date.parse('2026-11-17T05:40:00Z'), Date.parse('2026-12-20T10:00:00Z')]) {
      expect(maxAge(runScript({ ssr: gbPage({ at }), now: at }).gbWrite[0])).toBe(TO_END);
      expect(maxAge(runScript({ ssr: gbPage({ at: at - 10 * 60 * 1000 }), now: at }).gbWrite[0])).toBe(TO_END);
      // still only from a fresh page: an old CDN copy writes nothing
      expect(runScript({ ssr: gbPage({ at: at - 15 * 60 * 1000 }), now: at }).gbWrite).toEqual([]);
    }
  });

  it('a stop or the close reaches a kept visitor at their next search page: a search page outside an arm removes dcard_gb', () => {
    const kept = `${CARD_GB_COOKIE}=${gbValue('design2')}`;
    // no arm marker: GrowthBook gave no arm (stopped, closed, or not in the rollout)
    const off = runScript({ cookie: `terminal_id=clinic-1; ${kept}` });
    expect(off.gbCookie).toBeNull();
    expect(off.arm).toBeNull();
    // a page drawn in an arm that did not come from GrowthBook
    expect(runScript({ cookie: kept, ssr: { arm: 'design2' } }).gbCookie).toBeNull();
    // a QA look keeps whatever is there (QA never touches the rollout), by the server or by its own cookie
    expect(runScript({ cookie: kept, ssr: { arm: 'design2', qa: true } }).gbCookie).toBe(gbValue('design2'));
    expect(runScript({ cookie: `dcard_arm=qa_design1; ${kept}` }).gbCookie).toBe(gbValue('design2'));
  });

  it('control is kept too; the page is never a leak or an entry', () => {
    const r = runScript({ ssr: gbPage({ arm: 'control' }) });
    expect(r.gbCookie).toBe(gbValue('control'));
    expect(CARD_LEAK_ATTR in r.attrs).toBe(false);
    expect(CARD_ENTRY_ATTR in r.attrs).toBe(false);
  });

  it('nothing written without the server’s time and print, on a QA page, or with a junk value', () => {
    expect(runScript({ ssr: { arm: 'design2', gb: true } }).gbWrite).toEqual([]);
    expect(runScript({ ssr: { arm: 'design2', gb: true, at: NOW } }).gbWrite).toEqual([]);
    expect(runScript({ ssr: { arm: 'design2', qa: true, at: NOW, print: idPrint(USER) } }).gbWrite).toEqual([]);
    expect(runScript({ ssr: gbPage({ print: 'x;y' }) }).gbWrite).toEqual([]);
    expect(runScript({ ssr: gbPage({ arm: 'design3' }) }).gbWrite).toEqual([]);
  });

  it('a doctor device or a preview browser: the page on screen stays, dcard_gb goes', () => {
    const doc = runScript({ cookie: `${CARD_GB_COOKIE}=${gbValue('design2')}`, ssr: gbPage(), storage: { 'doctor-home-device': '1' } });
    expect(doc.arm).toBe('design2');
    expect(doc.gbCookie).toBeNull();
    expect(runScript({ ssr: gbPage({ arm: 'design1' }), storage: { doctor_card_live: '2' } }).gbCookie).toBeNull();
  });

  it('a search page the server did not draw: nothing switches; nothing written but the removal of dcard_gb', () => {
    for (const cookie of ['', 'terminal_id=clinic-1', `${CARD_GB_COOKIE}=${gbValue('design2')}`]) {
      const r = runScript({ cookie });
      expect(r.arm).toBeNull();
      expect(r.writes.filter(w => !/^dcard_gb=; path=\/; max-age=0;/.test(w))).toEqual([]);
      expect(CARD_ENTRY_ATTR in r.attrs).toBe(false);
    }
  });
});

describe('a search reached inside the app on a page load that was not a search (profile, factor, Back from the bank)', () => {
  const root = document.documentElement;
  const go = (path: string) => window.history.replaceState({}, '', path);
  type Over = Partial<{ userId: string | null; gbCookie: string | null; doctorDevice: boolean; preview: boolean; phoneUa: boolean; gbLive: boolean | undefined }>;
  const env = (over: Over = {}) => () => ({
    terminalId: 'clinic-1',
    isApp: false,
    doctorDevice: false,
    preview: false,
    phone: true,
    phoneUa: true,
    userId: USER,
    gbCookie: gbValue('design2'),
    gbLive: true,
    ...over,
  });
  const ATTRS = [CARD_ARM_ATTR, CARD_READY_ATTR, CARD_TIMEOUT_ATTR, CARD_ENTRY_ATTR, CARD_SSR_ATTR, CARD_SSR_GB_ATTR, CARD_GB_STICKY_ATTR, CARD_LEAK_ATTR];
  const clean = () => {
    __resetCardArm();
    ATTRS.forEach(a => root.removeAttribute(a));
  };
  beforeEach(() => {
    __setCardExpStart(null); // as shipped: no code window, only GrowthBook
    go('/s/tehran/psychiatry/');
  });
  afterEach(() => {
    clean();
    document.cookie = `${CARD_GB_COOKIE}=; path=/; max-age=0`;
    jest.restoreAllMocks();
    go('/');
  });

  it('takes the arm GrowthBook gave this user: drawn here, the list hidden until its cards are drawn', () => {
    expect(readCardView(env(), true)).toEqual({ arm: 'design2', held: false, entry: false });
    expect(root.getAttribute(CARD_ARM_ATTR)).toBe('design2');
    expect(root.hasAttribute(CARD_GB_STICKY_ATTR)).toBe(true);
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(false); // hidden until drawn (the usual 4s failsafe)
  });

  it('later searches of that page load stay in the arm, also after dcard_gb expires; nothing on screen ever switches', () => {
    expect(readCardView(env(), true).arm).toBe('design2');
    go('/s/mashhad/dermatology/');
    expect(readCardView(env(), true).arm).toBe('design2');
    // 15 minutes later the cookie is gone: this page load still stays in the arm (owner: «یهو صفحش عوض نشه نره رو قدیمی»)
    go('/s/shiraz/');
    expect(readCardView(env({ gbCookie: null }), true).arm).toBe('design2');
    // a doctor found, or a preview opened, later: new searches are out (the ones already seen stay)
    go('/s/tabriz/');
    expect(readCardView(env({ doctorDevice: true }), true).arm).toBeNull();
    go('/s/qom/');
    expect(readCardView(env({ preview: true }), true).arm).toBeNull();
    go('/s/mashhad/dermatology/');
    expect(readCardView(env({ doctorDevice: true }), true).arm).toBe('design2');
  });

  it('a stop: the browser GrowthBook has no rules (or is not loaded) ⇒ dcard_gb is not honoured, today’s card', () => {
    for (const gbLive of [false, undefined]) {
      clean();
      go('/s/zahedan/');
      expect([gbLive, readCardView(env({ gbLive }), true).arm]).toEqual([gbLive, null]);
    }
  });

  // Owner 2026-11-16: the split may change (control 25% ⇒ 10%); a visitor dcard_gb holds must follow the live rules in a
  // search inside the app, not keep a stale arm for the cookie's 7 days.
  it('the live rules win over dcard_gb: a changed split reaches a search inside the app, and the cookie is rewritten', () => {
    const writes: string[] = [];
    const desc = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie')!;
    jest.spyOn(document, 'cookie', 'set').mockImplementation(v => {
      writes.push(v);
      desc.set!.call(document, v);
    });
    const asked: unknown[] = [];
    const gbArm = (id: string | number) => (asked.push(id), 'design1' as const);
    expect(readCardView(() => ({ ...env({ gbCookie: gbValue('control') })(), gbArm }), true).arm).toBe('design1');
    expect(asked).toEqual([USER]);
    // rewritten to the live arm (then kept going by this very search, the same value)
    const gb = writes.filter(w => w.startsWith(`${CARD_GB_COOKIE}=`));
    expect(gb.length).toBeGreaterThanOrEqual(1);
    gb.forEach(w => expect(w).toMatch(new RegExp(`^${CARD_GB_COOKIE}=design1\\.${idPrint(USER)}; path=/; max-age=${TO_END}; samesite=lax`)));
  });

  it('the live rules put the user out (a block closed, coverage lowered): today’s card, dcard_gb and dcard_ring dropped', () => {
    document.cookie = `${CARD_GB_COOKIE}=${gbValue('design2')}; path=/`;
    document.cookie = `dcard_ring=blue.${idPrint(USER)}; path=/`;
    expect(readCardView(() => ({ ...env()(), gbArm: () => 'out' as const }), true).arm).toBeNull();
    expect(document.cookie).not.toContain(`${CARD_GB_COOKIE}=`);
    expect(document.cookie).not.toContain('dcard_ring=');
    expect(root.hasAttribute(CARD_GB_STICKY_ATTR)).toBe(false);
  });

  it('moved from a design to control by the live rules: control, and the old ring is dropped', () => {
    document.cookie = `dcard_ring=blue.${idPrint(USER)}; path=/`;
    expect(readCardView(() => ({ ...env()(), gbArm: () => 'control' as const }), true).arm).toBe('control');
    expect(document.cookie).toContain(`${CARD_GB_COOKIE}=control.${idPrint(USER)}`);
    expect(document.cookie).not.toContain('dcard_ring=');
    document.cookie = 'dcard_ring=; path=/; max-age=0';
  });

  it('no live answer (not loaded, no rules, an error): the cookie stands, nothing rewritten', () => {
    const writes: string[] = [];
    const desc = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie')!;
    jest.spyOn(document, 'cookie', 'set').mockImplementation(v => {
      writes.push(v);
      desc.set!.call(document, v);
    });
    expect(readCardView(() => ({ ...env()(), gbArm: () => null }), true).arm).toBe('design2');
    expect(writes.filter(w => w.startsWith(`${CARD_GB_COOKIE}=`))).toEqual([]);
  });

  it('the live rules are asked only for a visitor dcard_gb holds: never gives an arm to anyone else (a doctor, another user, a stop)', () => {
    const gbArm = jest.fn(() => 'design1' as const);
    const cases: Over[] = [{ gbCookie: null }, { userId: OTHER }, { doctorDevice: true }, { preview: true }, { phoneUa: false }, { gbLive: false }];
    for (const c of cases) {
      clean();
      expect(readCardView(() => ({ ...env(c)(), gbArm }), true).arm).toBeNull();
    }
    expect(gbArm).not.toHaveBeenCalled();
  });

  it('control stays control (today’s card, tagged); nothing hidden', () => {
    expect(readCardView(env({ gbCookie: gbValue('control') }), true).arm).toBe('control');
    expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
  });

  it('another user on the same phone, logged out, the user not loaded yet, no dcard_gb, a doctor device, a preview, not a phone: out, as before', () => {
    const cases: Over[] = [{ userId: OTHER }, { userId: null }, { gbCookie: null }, { doctorDevice: true }, { preview: true }, { phoneUa: false }];
    for (const c of cases) {
      clean();
      expect(readCardView(env(c), true).arm).toBeNull();
      expect(root.hasAttribute(CARD_GB_STICKY_ATTR)).toBe(false);
      expect(root.hasAttribute(CARD_READY_ATTR)).toBe(true);
    }
  });

  it('a doctor device or a preview removes dcard_gb, so a later page load is out too', () => {
    document.cookie = `${CARD_GB_COOKIE}=${gbValue('design2')}; path=/`;
    readCardView(env({ doctorDevice: true }), true);
    expect(document.cookie).not.toContain(`${CARD_GB_COOKIE}=`);
  });

  it('not a search page: never decided there (the same card on the home page stays as it is)', () => {
    go('/dr/someone/');
    expect(readCardView(env(), true).arm).toBeNull();
    expect(root.hasAttribute(CARD_ARM_ATTR)).toBe(false);
  });

  it('a page load the server drew in a GrowthBook arm keeps its own rule (dcard_gb is not needed there)', () => {
    root.setAttribute(CARD_ARM_ATTR, 'design1');
    root.setAttribute(CARD_SSR_ATTR, 'design1');
    root.setAttribute(CARD_SSR_GB_ATTR, '');
    root.setAttribute(CARD_READY_ATTR, '');
    expect(readCardView(env({ gbCookie: null }), true).arm).toBe('design1');
    go('/s/mashhad/');
    expect(readCardView(env({ gbCookie: null }), true).arm).toBe('design1');
    expect(root.hasAttribute(CARD_GB_STICKY_ATTR)).toBe(false);
  });
});

/**
 * Measured 2026-11-11 (phase 3) and 2026-11-12 (phase 4): 83 of 103 searches that lost the arm after an armed one were
 * a page load that was not a search (the app's home `/apphome/`, a profile, the panel) more than 15 minutes after the last
 * search page the server drew, while the visitor kept searching in the arm inside the app: `dcard_gb` had run out, so
 * that whole page load drew today's card. An armed search drawn in the browser keeps `dcard_gb` going, for that user only.
 */
describe('dcard_gb is kept going by the searches the visitor sees in the arm', () => {
  const root = document.documentElement;
  const go = (path: string) => window.history.replaceState({}, '', path);
  const env = (over: Partial<{ userId: string | null; gbCookie: string | null; doctorDevice: boolean; preview: boolean; gbLive: boolean }> = {}) => () => ({
    terminalId: 'clinic-1',
    isApp: false,
    doctorDevice: false,
    preview: false,
    phone: true,
    phoneUa: true,
    userId: USER,
    gbCookie: gbValue('design2'),
    gbLive: true,
    ...over,
  });
  const ATTRS = [CARD_ARM_ATTR, CARD_READY_ATTR, CARD_SSR_ATTR, CARD_SSR_GB_ATTR, CARD_GB_STICKY_ATTR, CARD_LEAK_ATTR, 'data-dcard-qa'];
  let marker: HTMLSpanElement | null = null;
  let writes: string[] = [];
  const serverDrewDesign2 = (print = idPrint(USER)) => {
    // what the pre-paint script leaves on a page the server drew in a GrowthBook arm
    marker = document.createElement('span');
    marker.setAttribute(CARD_SSR_ATTR, 'design2');
    marker.setAttribute(CARD_SSR_GB_ATTR, '');
    marker.setAttribute(CARD_SSR_AT_ATTR, String(Date.now()));
    marker.setAttribute(CARD_SSR_PRINT_ATTR, print);
    document.body.appendChild(marker);
    root.setAttribute(CARD_ARM_ATTR, 'design2');
    root.setAttribute(CARD_SSR_ATTR, 'design2');
    root.setAttribute(CARD_SSR_GB_ATTR, '');
    root.setAttribute(CARD_READY_ATTR, '');
  };
  const gbWrites = () => writes.filter(w => w.startsWith(`${CARD_GB_COOKIE}=`));
  beforeEach(() => {
    __setCardExpStart(null);
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    // the cookie the pre-paint script wrote on this visit's search page
    document.cookie = `${CARD_GB_COOKIE}=${gbValue('design2')}; path=/`;
    writes = [];
    const desc = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie')!;
    jest.spyOn(document, 'cookie', 'set').mockImplementation(v => {
      writes.push(v);
      desc.set!.call(document, v);
    });
  });
  afterEach(() => {
    __resetCardArm();
    ATTRS.forEach(a => root.removeAttribute(a));
    marker?.remove();
    marker = null;
    jest.restoreAllMocks();
    document.cookie = `${CARD_GB_COOKIE}=; path=/; max-age=0`;
    go('/');
  });

  it('a page the server drew in the arm: each later search inside the app keeps dcard_gb to the end of the phase', () => {
    go('/s/orumieh/');
    serverDrewDesign2();
    expect(readCardView(env(), true).arm).toBe('design2'); // the page load's own search: the pre-paint script wrote it
    expect(gbWrites()).toEqual([]);
    go('/s/orumieh/?text=x&ref=search_suggestion_box');
    expect(readCardView(env(), true).arm).toBe('design2');
    expect(gbWrites()).toHaveLength(1);
    expect(gbWrites()[0]).toMatch(new RegExp(`^${CARD_GB_COOKIE}=design2\\.${idPrint(USER)}; path=/; max-age=${TO_END}; samesite=lax`));
    // the same search read again (more results, a re-render): no new write
    readCardView(env(), true);
    expect(gbWrites()).toHaveLength(1);
  });

  it('a page load that was not a search, armed from dcard_gb: its searches keep it going too', () => {
    go('/s/zahedan/pediatrics/');
    expect(readCardView(env(), true).arm).toBe('design2');
    go('/s/zahedan/');
    expect(readCardView(env(), true).arm).toBe('design2');
    expect(gbWrites().length).toBeGreaterThanOrEqual(2);
    gbWrites().forEach(w => expect(w).toContain(`${CARD_GB_COOKIE}=design2.${idPrint(USER)};`));
  });

  // review 2026-11-12: a page left open must never bring back a dcard_gb a stop (or another tab's search page outside the
  // arm) removed, a stop must reach in-app searches, and nothing is refreshed after the end of the phase
  it('a removed or expired dcard_gb is never brought back by a page left open', () => {
    go('/s/orumieh/');
    serverDrewDesign2();
    readCardView(env(), true);
    document.cookie = `${CARD_GB_COOKIE}=; path=/; max-age=0`; // another tab: a search page outside the arm
    writes = [];
    go('/s/orumieh/?text=after-stop');
    expect(readCardView(env(), true).arm).toBe('design2'); // the page on screen never switches
    expect(gbWrites()).toEqual([]);
  });

  it('the browser GrowthBook has no rules any more (a stop) or is not loaded: never refreshed', () => {
    go('/s/orumieh/');
    serverDrewDesign2();
    readCardView(env(), true);
    go('/s/orumieh/?text=a');
    readCardView(env({ gbLive: false }), true);
    expect(gbWrites()).toEqual([]);
  });

  it('on any later date the searches in the arm keep refreshing it (rolling), while the rollout is live', () => {
    (Date.now as jest.Mock).mockReturnValue(Date.parse('2026-12-01T05:31:00Z'));
    go('/s/orumieh/');
    serverDrewDesign2();
    readCardView(env(), true);
    go('/s/orumieh/?text=a');
    readCardView(env(), true);
    expect(gbWrites()).toHaveLength(1);
    expect(gbWrites()[0]).toMatch(new RegExp(`^${CARD_GB_COOKIE}=design2\\.${idPrint(USER)}; path=/; max-age=${TO_END}; samesite=lax`));
  });

  it('never for another user logged in on that page load, a doctor device, a preview, or a QA look', () => {
    go('/s/orumieh/');
    serverDrewDesign2();
    readCardView(env(), true);
    go('/s/orumieh/?text=a');
    readCardView(env({ userId: OTHER }), true);
    go('/s/orumieh/?text=b');
    readCardView(env({ userId: null }), true);
    go('/s/orumieh/?text=c');
    readCardView(env({ doctorDevice: true }), true);
    expect(gbWrites().filter(w => !/max-age=0/.test(w))).toEqual([]);
    __resetCardArm();
    root.setAttribute('data-dcard-qa', '');
    go('/s/orumieh/?text=d');
    readCardView(env(), true);
    expect(gbWrites().filter(w => !/max-age=0/.test(w))).toEqual([]);
  });
});
