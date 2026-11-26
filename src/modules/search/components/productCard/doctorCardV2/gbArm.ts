import axios from 'axios';
import { hasDoctorIdentity, type DoctorIdentityUser } from '@/common/utils/doctorIdentity';

/**
 * The user lookup the search page's filter rollout uses (`hooks/filterRolloutServer.ts`: `whoIs`, `meGet`), and the
 * rollout rule the clinic page reads in the browser (`CARD_ROLLOUT_IN_CODE`). Since the full rollout of the search card
 * (owner 2026-11-24) the card itself asks nobody: the search card is decided from the host only (`ssrCardArm`).
 */
export const CARD_ROLLOUT_FEATURE = 'search:doctor-card-rollout';

/**
 * The last rollout rule (owner 2026-11-22: «من فقط میخوام همه چیو بیارم تو کد»), read only by the clinic page's own choice
 * (`centerCardChoice`, off: `CENTER_CARD_ROLLOUT_ON`). The search card no longer reads it (full rollout 2026-11-24).
 */
export const CARD_ROLLOUT_IN_CODE: { defaultValue: string; rules: Array<{ force: string }> } = Object.freeze({
  defaultValue: 'off',
  rules: Object.freeze([Object.freeze({ force: 'global:design2:blue' })]),
}) as never;

/** The user lookup's own deadline: a slow answer leaves the visitor out (today's page), never waits longer. */
export const ME_WAIT_MS = 400;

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
