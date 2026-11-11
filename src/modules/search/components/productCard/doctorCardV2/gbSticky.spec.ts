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
const maxAge = (w: string) => Number(/max-age=(\d+)/.exec(w)?.[1]);
const gbPage = (over: Partial<{ arm: string; at: number; print: string }> = {}) => ({ arm: 'design2', gb: true, at: NOW, print: idPrint(USER), ...over });

describe('pre-paint: a page the server drew in a GrowthBook arm keeps the arm for the visit', () => {
  it('writes dcard_gb (arm + user print, no login cookie needed) until 15 minutes after the server drew the page', () => {
    const r = runScript({ cookie: 'terminal_id=clinic-1', ssr: gbPage() });
    expect(r.arm).toBe('design2');
    expect(r.gbCookie).toBe(gbValue('design2'));
    expect(r.gbWrite).toHaveLength(1);
    expect(r.gbWrite[0]).toMatch(/; path=\/; max-age=900; samesite=lax; secure$/);
    // a CDN copy drawn 10 minutes ago keeps it only for the 5 minutes left: a stop in GrowthBook is never stretched
    expect(maxAge(runScript({ ssr: gbPage({ at: NOW - 10 * 60 * 1000 }) }).gbWrite[0])).toBe(300);
    // drawn 15 minutes ago or more: nothing written
    expect(runScript({ ssr: gbPage({ at: NOW - 15 * 60 * 1000 }) }).gbWrite).toEqual([]);
    // a server clock ahead of this phone: never more than 15 minutes
    expect(maxAge(runScript({ ssr: gbPage({ at: NOW + 60 * 60 * 1000 }) }).gbWrite[0])).toBe(900);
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

  it('a search page the server did not draw: exactly as before, with or without dcard_gb (nothing switches, nothing written)', () => {
    for (const cookie of ['', 'terminal_id=clinic-1', `${CARD_GB_COOKIE}=${gbValue('design2')}`]) {
      const r = runScript({ cookie });
      expect(r.arm).toBeNull();
      expect(r.writes).toEqual([]);
      expect(CARD_ENTRY_ATTR in r.attrs).toBe(false);
    }
  });
});

describe('a search reached inside the app on a page load that was not a search (profile, factor, Back from the bank)', () => {
  const root = document.documentElement;
  const go = (path: string) => window.history.replaceState({}, '', path);
  type Over = Partial<{ userId: string | null; gbCookie: string | null; doctorDevice: boolean; preview: boolean; phoneUa: boolean }>;
  const env = (over: Over = {}) => () => ({
    terminalId: 'clinic-1',
    isApp: false,
    doctorDevice: false,
    preview: false,
    phone: true,
    phoneUa: true,
    userId: USER,
    gbCookie: gbValue('design2'),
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
