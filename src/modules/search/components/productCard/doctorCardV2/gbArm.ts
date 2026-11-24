import axios from 'axios';
import { GrowthBook } from '@growthbook/growthbook-react';
import { hasDoctorIdentity, type DoctorIdentityUser } from '@/common/utils/doctorIdentity';
import {
  CARD_EXP_HOSTS,
  CARD_RING_FEATURE,
  DESK_SPLIT_ON,
  PREVIEW_STORAGE_KEYS,
  globalCardOfRules,
  isCardRing,
  isPhoneUserAgent,
  parseGlobalCardValue,
  type GlobalCard,
  type CardArm,
  type CardRing,
} from './experiment';

/**
 * The rollout arm decided on the SERVER by GrowthBook, for a logged-in phone visitor only (owner 2026-11-10: «رول اوت رو
 * ببریم داخل گروس بوک و سمت سرورش … سمت مرورگر نبری … افرادی که لاگین هستند»).
 *
 * Why only logged-in: the CDN (Arvan, rule /s/*) keys the cached HTML on the login cookies (`token`, `gozargah_token`;
 * measured live 2026-11-10: token=a MISS→HIT, token=b MISS, other cookies do not change the key). A page drawn in an arm
 * for one token is therefore only ever served to that token. A visitor without a login cookie shares the cached page
 * with everyone, so they are never drawn in an arm.
 *
 * Known by design (the CDN key has no device part): the Android app window shares Chrome's cookies, so a user in an arm
 * sees the same design in the app and in Chrome on that phone (consistent; the view event says `is_app`). A phone in
 * «desktop site» mode with the same token may get the phone page from the CDN for its 15 minutes.
 *
 * GrowthBook feature `search:doctor-card-rollout` (string): `control` | `design1` | `design2`, anything else = out.
 * The split (1% / 1% / 1%), the hash attribute (`user_id`) and the on/off live in GrowthBook. While the feature has no
 * rule (off), nothing extra is asked: no user lookup, the page exactly as before.
 */
export const CARD_ROLLOUT_FEATURE = 'search:doctor-card-rollout';

/**
 * The rollout rule, in the code (owner 2026-11-22: «من فقط میخوام همه چیو بیارم تو کد»): exactly what GrowthBook served on
 * 2026-11-22 for `search:doctor-card-rollout` — its first rule `force: global:design2:blue`, which has no condition, so every
 * later rule (the per-user lists, the 1% splits) was unreachable. The site behaves as it did with that rule (phones, patients and
 * doctors: «زیرِ هم» with the blue ring; desktop: today's card; a logged-out /s/* page: the two-card copy), but no longer
 * reads GrowthBook for it: turning the rule off in GrowthBook changes nothing. To change the card, change this value.
 */
export const CARD_ROLLOUT_IN_CODE: { defaultValue: string; rules: Array<{ force: string }> } = Object.freeze({
  defaultValue: 'off',
  rules: Object.freeze([Object.freeze({ force: 'global:design2:blue' })]),
}) as never;

/**
 * A GrowthBook holding only the rollout rule above (`CARD_ROLLOUT_IN_CODE`), for the server's arm (`gbCardArm`,
 * `gbAnonGlobal`): always «ready», evaluated with the attributes those set, never touching the request's own GrowthBook.
 */
export const codeCardGrowthBook = (): MinimalGrowthBook => {
  const gb = new GrowthBook({ features: { [CARD_ROLLOUT_FEATURE]: CARD_ROLLOUT_IN_CODE } as never });
  let attrs: Record<string, unknown> = {};
  return {
    ready: true,
    getFeatures: () => ({ [CARD_ROLLOUT_FEATURE]: CARD_ROLLOUT_IN_CODE }),
    getAttributes: () => attrs,
    setAttributes: a => {
      attrs = { ...a };
      gb.setAttributes(attrs as never);
    },
    evalFeature: key => gb.evalFeature(key) as FeatureResultLike,
    getFeatureValue: <T,>(key: string, fallback: T) => gb.getFeatureValue(key, fallback as never) as T,
  };
};
/** The user lookup's own deadline: a slow answer leaves the visitor out (today's page), never waits longer. */
export const ME_WAIT_MS = 400;

type FeatureResultLike = {
  value?: unknown;
  /** the experiment rule that assigned the value (its `key` is the experiment's tracking key) */
  experiment?: { key?: unknown } | null;
  /** the assignment itself (`key` there is the variation's key, not the experiment's) */
  experimentResult?: { variationId?: unknown; bucket?: unknown } | null;
};
export type MinimalGrowthBook = {
  ready?: boolean;
  getFeatures?: () => Record<string, { rules?: unknown[] } | undefined>;
  getAttributes?: () => Record<string, unknown>;
  setAttributes?: (attrs: Record<string, unknown>) => unknown;
  evalFeature?: (key: string) => FeatureResultLike;
  getFeatureValue?: <T>(key: string, fallback: T) => T;
};

export type MeUser = DoctorIdentityUser & { id?: number | string | null };
/** The user, or null when the login cookie is not a valid login (401/403). Throws on a network error / 5xx / timeout. */
export type MeGet = (token: string, timeoutMs: number) => Promise<MeUser | null>;

/** The same request the site makes for the logged-in user (`getMe`: /v1/auth/me, first user), with the server's deadline. */
export const meGet: MeGet = async (token, timeoutMs) => {
  const base = process.env.API_GATEWAY_BASE_URL || 'https://apigw.paziresh24.com';
  try {
    const { data } = await axios.get(`${base}/v1/auth/me`, { headers: { Authorization: `Bearer ${token}` }, timeout: timeoutMs });
    return (data?.users?.[0] as MeUser | undefined) ?? null;
  } catch (e) {
    const status = (e as { response?: { status?: number } })?.response?.status;
    if (status === 400 || status === 401 || status === 403) return null; // not a login: not a failure of the service
    throw e;
  }
};

/** Per process: after this many failed lookups in a row, nobody NEW is looked up for a minute (a sick service is left alone). */
const ME_BREAKER_FAILURES = 10;
const ME_BREAKER_MS = 60_000;
let meFailures = 0;
let meBreakerUntil = 0;

/**
 * Per process: the last answer per login cookie, so one visitor's arm never flips between two page loads because of a
 * slow or failed lookup (a known visitor is decided from here, also while the breaker is open). Bounded in size and time.
 */
type Known = { user: { id: string; doctor: boolean } | null; until: number };
const ME_CACHE_MAX = 20_000;
const ME_CACHE_MS = 30 * 60_000;
const ME_CACHE_NOT_LOGGED_IN_MS = 5 * 60_000;
const known = new Map<string, Known>();
/** The memory key of a login cookie: its last 64 characters (a JWT's signature part; unique per login, small in memory). */
const keyOf = (token: string) => token.slice(-64);
const remember = (token: string, user: Known['user'], now: number) => {
  if (known.size >= ME_CACHE_MAX) known.delete(known.keys().next().value as string);
  known.set(keyOf(token), { user, until: now + (user ? ME_CACHE_MS : ME_CACHE_NOT_LOGGED_IN_MS) });
};

/** tests only */
export const __resetMeBreaker = () => {
  meFailures = 0;
  meBreakerUntil = 0;
  known.clear();
  inflight.clear();
};

/** The phone apps' old web views are not in the rollout (the same test the site uses, `isNativeWebView`). */
export const isAppWebViewUserAgent = (ua: unknown) => {
  const u = String(ua ?? '').toLowerCase();
  return (u.includes('android') && u.includes('wv')) || (u.includes('iphone') && !u.includes('safari'));
};

// the live-card link still counts while it is in the URL (it is no longer kept in storage)
const PREVIEW_QUERY = [...PREVIEW_STORAGE_KEYS, 'doctor_card_live', 'dcard_qa'];

export type GbArm = {
  arm: CardArm;
  userId: string;
  /** GrowthBook's own record of the assignment (`hash` = the user's bucket 0..1; a changed split re-buckets users) */
  experiment: string | null;
  variation: number | null;
  hash: number | null;
  /** how long the user lookup took on this render (0 when known from this process) */
  meMs: number;
  /** design arms only: the avatar ring colour GrowthBook gives this user (`search:doctor-card-ring`); absent = today's card */
  ring?: CardRing;
  /** whole-platform mode (`global:<arm>` first rule): the arm is the mode's, not the user's hash */
  global?: true;
};

/** Who this login cookie is: from this process's memory, else one lookup within `waitMs`. undefined = unknown (out). */
const whoIsOnce = async (token: string, me: MeGet, waitMs: number): Promise<{ user: Known['user'] | undefined; ms: number }> => {
  const now = Date.now();
  const hit = known.get(keyOf(token));
  if (hit && hit.until > now) return { user: hit.user, ms: 0 };
  if (now < meBreakerUntil) return { user: undefined, ms: 0 };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('timeout')), waitMs)));
  const started = Date.now();
  try {
    const found = await Promise.race([me(token, waitMs), late]);
    meFailures = 0;
    const id = found?.id;
    const user = id === undefined || id === null || String(id) === '' ? null : { id: String(id), doctor: hasDoctorIdentity(found) };
    remember(token, user, Date.now());
    return { user, ms: Date.now() - started };
  } catch {
    if (++meFailures >= ME_BREAKER_FAILURES) {
      meBreakerUntil = Date.now() + ME_BREAKER_MS;
      meFailures = 0;
      // once per opening (at most once a minute per pod): the rollout quietly shrinks while it is open
      console.warn('[doctor-card-rollout] /v1/auth/me failing: user lookups paused for 60s on this pod');
    }
    return { user: undefined, ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Who this login cookie is (see whoIsOnce). Two rollouts on the same page (card, filters) ask at the same moment: a lookup already
 * on its way for this cookie is shared instead of sending a second request.
 */
const inflight = new Map<string, ReturnType<typeof whoIsOnce>>();
export const whoIs = (token: string, me: MeGet, waitMs: number): ReturnType<typeof whoIsOnce> => {
  const key = keyOf(token);
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = whoIsOnce(token, me, waitMs).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
};

/**
 * The arm GrowthBook gives this visitor, or null (today's page, as for everyone). Never throws, never waits more than
 * `ME_WAIT_MS`. Meant to run alongside the search request (it does not add to the page's time unless the lookup is
 * slower than the search).
 */
export const gbCardArm = async ({
  growthbook: growthbookIn,
  host,
  userAgent,
  cookies,
  query,
  me = meGet,
  waitMs = ME_WAIT_MS,
}: {
  /** the request's own GrowthBook instance (only the methods in `MinimalGrowthBook` are used) */
  growthbook: unknown;
  host?: string | null;
  userAgent?: unknown;
  cookies?: Record<string, string | undefined>;
  query?: Record<string, unknown>;
  me?: MeGet;
  waitMs?: number;
}): Promise<GbArm | null> => {
  try {
    const growthbook = growthbookIn as MinimalGrowthBook | null | undefined;
    if (!growthbook?.ready) return null;
    // off in GrowthBook (no rule): nothing is looked up for anyone
    const rules = growthbook.getFeatures?.()?.[CARD_ROLLOUT_FEATURE]?.rules;
    if (!Array.isArray(rules) || rules.length === 0) return null;
    if (!CARD_EXP_HOSTS.includes(String(host ?? ''))) return null;
    if (query && PREVIEW_QUERY.some(k => k in query)) return null;
    // a browser that opened the price preview keeps it in a cookie (in this login's own CDN copy): never in the rollout
    if (cookies?.visit_price_preview === 'on') return null;
    // phones only: desktop and tablets never see the new card (an iPad / Android tablet has no «Mobi»)
    if (!isPhoneUserAgent(userAgent) || isAppWebViewUserAgent(userAgent)) return null;
    // logged in only: the CDN keeps a page drawn for this login cookie apart from everyone else's
    const token = cookies?.token;
    if (!token) return null;

    const { user, ms } = await whoIs(token, me, waitMs);
    // unknown (slow, failed, breaker) or not a login: never in. A doctor: only in whole-platform mode (owner 2026-11-21:
    // «برای پزشکان روشن باشه … فقط روی دسکتاپ نشون نمیدیم») — the server and the browser (doctor device) then agree
    if (!user) return null;
    if (user.doctor && !globalCardOfRules(rules)) return null;

    growthbook.setAttributes?.({
      ...(growthbook.getAttributes?.() ?? {}),
      id: user.id,
      user_id: Number.isFinite(Number(user.id)) ? Number(user.id) : user.id,
      logged_in: true,
      is_doctor: user.doctor,
      device: 'mobile',
    });
    const result = growthbook.evalFeature?.(CARD_ROLLOUT_FEATURE);
    const raw = result ? result.value : growthbook.getFeatureValue?.<unknown>(CARD_ROLLOUT_FEATURE, 'off');
    // whole-platform mode: `global:<arm>[:<ring>]` (experiment.ts `parseGlobalCardValue`)
    const globalCard = parseGlobalCardValue(raw);
    const value = globalCard ? globalCard.arm : raw;
    if (value !== 'control' && value !== 'design1' && value !== 'design2') return null;
    const exp = result?.experimentResult;
    const expKey = result?.experiment?.key;
    // the ring colour, a split of its own inside the design arms (same attributes, its own feature key => its own seed)
    let ring: CardRing | undefined = globalCard?.ring ?? undefined;
    if (value !== 'control' && !ring) {
      try {
        const r = growthbook.evalFeature
          ? growthbook.evalFeature(CARD_RING_FEATURE)?.value
          : growthbook.getFeatureValue?.<unknown>(CARD_RING_FEATURE, 'off');
        if (isCardRing(r)) ring = r;
      } catch {
        // no ring: today's card
      }
    }
    return {
      ...(ring && { ring }),
      arm: value,
      userId: user.id,
      experiment: expKey !== undefined && expKey !== null ? String(expKey) : null,
      variation: typeof exp?.variationId === 'number' ? exp.variationId : null,
      hash: typeof exp?.bucket === 'number' ? exp.bucket : null,
      meMs: ms,
      ...(globalCard && { global: true as const }),
    };
  } catch {
    return null;
  }
};

/**
 * Whole-platform mode for a LOGGED-OUT request (no login cookie): the mode's card, or null. The CDN shares this copy with
 * every logged-out visitor — phones, desktops and crawlers alike — so nothing here reads the user agent: the page is drawn
 * with both cards and the browser shows one (experiment.ts `CARD_DUAL_ATTR`). Same host and preview rules as `gbCardArm`;
 * a request carrying a login cookie is `gbCardArm`'s (its own CDN copy). Never throws.
 */
export const gbAnonGlobal = ({
  growthbook: growthbookIn,
  host,
  cookies,
  query,
}: {
  growthbook: unknown;
  host?: string | null;
  cookies?: Record<string, string | undefined>;
  query?: Record<string, unknown>;
}): GlobalCard | null => {
  try {
    const growthbook = growthbookIn as MinimalGrowthBook | null | undefined;
    if (!growthbook?.ready) return null;
    const card = globalCardOfRules(growthbook.getFeatures?.()?.[CARD_ROLLOUT_FEATURE]?.rules);
    if (!card) return null;
    if (!CARD_EXP_HOSTS.includes(String(host ?? ''))) return null;
    if (query && PREVIEW_QUERY.some(k => k in query)) return null;
    if (cookies?.token || cookies?.gozargah_token || cookies?.['gozargah-token']) return null;
    return card;
  } catch {
    return null;
  }
};

/**
 * Whole-platform mode for a LOGGED-IN phone whose user lookup gave no answer (slow past `ME_WAIT_MS`, failed, breaker open,
 * or a login cookie that is not a login): the mode's card does not depend on who the visitor is (phones, patients and
 * doctors alike), so the page is drawn as for a logged-out phone — both cards, the pre-paint script shows «زیرِ هم» — never
 * today's card (2026-11-23: a slow lookup drew a logged-in iPhone the old card). Only when `gbCardArm` is null: a known
 * user keeps its own arm. Desktop, tablets and the apps' old web views stay out, as in `gbCardArm`. Never throws.
 */
export const gbLoggedInPhoneGlobal = ({
  growthbook: growthbookIn,
  host,
  userAgent,
  cookies,
  query,
}: {
  growthbook: unknown;
  host?: string | null;
  userAgent?: unknown;
  cookies?: Record<string, string | undefined>;
  query?: Record<string, unknown>;
}): GlobalCard | null => {
  try {
    const growthbook = growthbookIn as MinimalGrowthBook | null | undefined;
    if (!growthbook?.ready) return null;
    const card = globalCardOfRules(growthbook.getFeatures?.()?.[CARD_ROLLOUT_FEATURE]?.rules);
    if (!card) return null;
    if (!CARD_EXP_HOSTS.includes(String(host ?? ''))) return null;
    if (query && PREVIEW_QUERY.some(k => k in query)) return null;
    if (cookies?.visit_price_preview === 'on') return null;
    if (!isPhoneUserAgent(userAgent) || isAppWebViewUserAgent(userAgent)) return null;
    if (!(cookies?.token || cookies?.gozargah_token || cookies?.['gozargah-token'])) return null;
    return card;
  } catch {
    return null;
  }
};

/**
 * The desktop split (experiment.ts `DESK_SPLIT_ON`, owner 2026-11-23: «50 درصد کل کاربرای دستاپ»): a LOGGED-IN request that is
 * not a phone gets the two-card copy too, so the pre-paint script can split it like a logged-out desktop (its own CDN copy:
 * the CDN keys on the login cookie). Who sees what is decided only in the browser (a real desktop, no doctor device, the
 * `dcard_desk` bucket); a tablet or anything else that is not a desktop gets today's card from the same copy. Never throws.
 */
export const gbLoggedInDesktopGlobal = ({
  growthbook: growthbookIn,
  host,
  userAgent,
  cookies,
  query,
}: Parameters<typeof gbLoggedInPhoneGlobal>[0]): GlobalCard | null => {
  try {
    if (!DESK_SPLIT_ON) return null;
    const growthbook = growthbookIn as MinimalGrowthBook | null | undefined;
    if (!growthbook?.ready) return null;
    const card = globalCardOfRules(growthbook.getFeatures?.()?.[CARD_ROLLOUT_FEATURE]?.rules);
    if (!card || card.arm === 'control') return null;
    if (!CARD_EXP_HOSTS.includes(String(host ?? ''))) return null;
    if (query && PREVIEW_QUERY.some(k => k in query)) return null;
    if (cookies?.visit_price_preview === 'on') return null;
    if (isPhoneUserAgent(userAgent) || isAppWebViewUserAgent(userAgent)) return null;
    if (!(cookies?.token || cookies?.gozargah_token || cookies?.['gozargah-token'])) return null;
    return card;
  } catch {
    return null;
  }
};

/**
 * The two-card copy for a page with no known user: logged out (`gbAnonGlobal`), a logged-in phone not looked up in time, or
 * a logged-in desktop (the desktop split).
 */
export const cardAnonFor = (args: Parameters<typeof gbLoggedInPhoneGlobal>[0]): GlobalCard | null =>
  gbAnonGlobal(args) ?? gbLoggedInPhoneGlobal(args) ?? gbLoggedInDesktopGlobal(args);
