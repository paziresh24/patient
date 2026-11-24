/**
 * The new search card on real visitors, for a short measured window (owner, Mohammad Mohammadi, 2026-11-09):
 * «فقط یک درصد … بر اساس ترمینال آیدی … یک و نیم درصد: نیم درصد هیچ تغییری نمی‌بینند ولی زیر ذره‌بین‌اند، نیم درصد طرح اول،
 * نیم درصد طرح دوم … پزشکان کنار … فقط ۲ ساعت … خودکار … پرش صفحه از طرح قبلی به کنونی نداشته باشم».
 *
 * Same rules as the DR-56 landing split (landingV0/landingVariant.ts):
 * - the split is a hash of `terminal_id`, decided in the browser only: the HTML of /s/* is shared by the CDN, so a
 *   server-side split would hand one visitor's arm to everyone;
 * - visitors without a terminal (first visit, crawlers), the app (PWA / native web view), other hosts (partners' own
 *   sites) and a device a doctor has logged in on (`doctor-home-device`) are left out and keep today's page;
 * - its own salt, so it is independent of every other split on the same id;
 * - the window is fixed in code: before START and from END on nobody is in an arm, with no one to turn it off.
 *
 * Owner 2026-11-10 (the rollout as run): «3 درصد … 1 درصد … طراحی کنونی … فقط نشانشون میکنیم، 1 درصد طراحی اول، 1 درصد
 * طراحی دوم … پزشکان تو این طراحی نباشن … افراد کاربری دسکتاپ نباید باشن اصلا … صفحه بین طراحی هامون نپره». So each arm is
 * 1%, and only a phone is in an arm: a phone browser (`Mobi` in the user agent) on the mobile layout (< 768px, the site's
 * own breakpoint, `useResponsive`), decided once at page load. A desktop or a tablet is never in an arm, so nobody ever
 * sees the desktop layout of the new card; the control arm is phones too, so the arms compare like with like.
 * A doctor found during the visit (logged in on this device) gets no arm for any later search of that page load and
 * none on the next page load (`doctor-home-device`); the search on screen is never switched.
 *
 * Only the search card changes. The visit-price preview, the insurance filter and everything else on the page are
 * other people's work and stay as they are for these visitors.
 */

export type CardArm = 'control' | 'design1' | 'design2';

/**
 * The start, Tehran time, e.g. '2026-11-10T10:00:00+03:30'. `null` = not scheduled: nobody is ever in an arm, whatever
 * is merged or deployed (Mohammad 2026-11-09: «تا من دستور ندادم … اصلاً نباید بره بالا»). Set only on his word, to an
 * hour after the deploy has landed; END is exactly one hour later and needs no one to turn it off
 * (Mohammad 2026-11-10: «ساعت 1 ساعت باشه ها»).
 */
export const CARD_EXP_START_AT: string | null = null;
export const CARD_EXP_DURATION_MS = 1 * 60 * 60 * 1000;
const parseStart = (at: string | null) => {
  const t = at ? Date.parse(at) : NaN;
  return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY; // unscheduled or unreadable ⇒ never starts
};
let windowStart = parseStart(CARD_EXP_START_AT);
/** The window in force: [start, end). Both Infinity while unscheduled. */
export const cardExpWindow = () => ({ start: windowStart, end: windowStart + CARD_EXP_DURATION_MS });
/** tests only: a scheduled window, or `null` back to what the code says. */
export const __setCardExpStart = (at: string | null) => {
  windowStart = parseStart(at ?? CARD_EXP_START_AT);
};

/** Each arm is 10 in 1000 terminals (1%): control, design 1, design 2 — 3% in all (owner 2026-11-10). */
export const CARD_EXP_PER_MILLE = 10;

/** The site's mobile layout (`useResponsive`: < 768px). */
export const MOBILE_QUERY = '(max-width: 767px)';
/**
 * A desktop with a mouse: the new card's desktop layouts (`doctorCardV2.tsx` re-exports it as DESKTOP_LAYOUT_QUERY). Here so the
 * pre-paint script can read it without importing the card.
 */
export const DESKTOP_CARD_QUERY = '(min-width: 768px) and (hover: hover) and (pointer: fine)';
/** The desktop two-column card (Tailwind `desk:` in tailwind.config.js uses the same query): a desktop at least 1024px wide. */
export const DESK_COLS_QUERY = '(min-width: 1024px) and (hover: hover) and (pointer: fine)';
/** A phone browser: every phone browser puts «Mobi» in its user agent (iPhone, Android phones); desktops and tablets do not. */
export const isPhoneUserAgent = (ua: unknown) => /Mobi/i.test(String(ua ?? ''));

export const CARD_EXP_HOSTS = ['www.paziresh24.com'];

/**
 * The doctors whose online box opens the factor modal (today's card) instead of the new card. Was GrowthBook's
 * `search-online-visit-factor-modal`; its value on 2026-11-22 was empty (default `[]`, no rules). In the code now, so no
 * card waits for GrowthBook (a slow phone waited 3–5 s on a search inside the site) and both cards read the same list.
 */
export const FACTOR_MODAL_SLUGS: readonly string[] = Object.freeze([]);

/**
 * Owner 2026-11-10: «نمیخوام این پرشه … داشته باشیم … تا میتونی کمش کن و درستش کن این تاخیر رو». A card drawn in the browser
 * comes only after the page has hydrated (~4-5s on a phone, measured on the live site: hydration is one long task, then
 * React #418 makes it redraw the whole page), so a visitor in a design arm either waited for the list or saw today's card
 * turn into the new one. The arm is therefore decided on the SERVER, from a cookie, and the new cards are in the HTML
 * itself, exactly like today's card for everyone else: no wait, no switch.
 *
 * `dcard_arm` = `control` | `design1` | `design2`, or `qa_<arm>` for a QA look. Written by the browser (same split as
 * before, by `terminal_id`), only for a visitor in an arm; nobody else ever has it. The HTML of /s/* is shared by the CDN,
 * so the server may read the cookie only once the CDN rule for /s/* keys its cache on it (as it does on `token` for
 * DR-02): `CDN_KEYS_ARM_COOKIE` stays false until that is verified live (one value MISS then HIT, another value MISS,
 * no cookie HIT as before). Until then only `?dcard_qa=` (in the URL, so in the cache key) is drawn on the server.
 */
export const CARD_ARM_COOKIE = 'dcard_arm';
export const CDN_KEYS_ARM_COOKIE = false;
/** The cookie is written from a day before the start, so most visitors of the hour already carry it on their first page. */
export const CARD_EXP_SEED_MS = 24 * 60 * 60 * 1000;
/** On the hidden marker the server draws before the pre-paint script: the arm it drew the cards in (`-qa` for QA). */
export const CARD_SSR_ATTR = 'data-dcard-ssr';
export const CARD_SSR_QA_ATTR = 'data-dcard-ssr-qa';
/** On the marker and on <html>: the server drew this page in the arm GrowthBook gave the logged-in visitor (no cookie involved). */
export const CARD_SSR_GB_ATTR = 'data-dcard-ssr-gb';
/**
 * On <html>: a visitor in an arm whose page was not drawn in that arm on the server (first page before the cookie, or a
 * cached page). That whole page load keeps today's card — nothing is hidden, nothing switches — and is reported as an
 * entry (`entry_<arm>`), not as the arm.
 */
export const CARD_ENTRY_ATTR = 'data-dcard-entry';
/** On <html>: the server drew an arm this browser is not in (a CDN copy served to the wrong visitor). Reported at once. */
export const CARD_LEAK_ATTR = 'data-dcard-leak';

/**
 * The arm GrowthBook gave this user, kept for the visit (`<arm>.<print of the user id>`). Measured 2026-11-10 on the
 * live rollout: a visitor whose page load was not a search (profile, factor, the app's home, Back from the bank) and then
 * searched inside the app lost the arm and saw today's card again — 15–22% of the searches after the first armed one
 * (owner: «صفحه بین طراحی هامون نپره»). The server's arm never reaches the browser on a client-side navigation
 * (`withCSR` gives data requests empty props, and `/_next/data` is cached for everyone), so the browser keeps it.
 *
 * Written by the pre-paint script only on a page the server drew in a GrowthBook arm, until 15 minutes after the
 * server drew it (`CARD_SSR_AT_ATTR`): never longer than the CDN keeps that page, so a stop in GrowthBook still ends
 * within 15 minutes for every NEW page load. Refreshed only by a fresh GrowthBook decision and, for the same user, by each
 * new search drawn in that arm (`keepGbArm`), for `CARD_GB_KEEP_MS` after the last one. Honoured only while the browser's own GrowthBook
 * still has rules for the feature (`gbLive`): a stop (production off) ends it at the next page load. A page load
 * already in an arm keeps it until reloaded (the same as a page load the server drew: cards never switch mid-visit). Read only by `readCardView` for a
 * search reached inside the app on a page load that was not a search. Bound to the user id (the login cookie is HttpOnly
 * on www: JavaScript cannot read it), compared with the user the site itself loaded (`useUserInfoStore`); another user
 * on the same phone never gets it. Removed on a doctor device or a preview.
 */
export const CARD_GB_COOKIE = 'dcard_gb';
export const CARD_GB_STICKY_MS = 15 * 60 * 1000;
/**
 * How long `dcard_gb` (and `dcard_ring`) last after the last page or search drawn in the arm: a rolling lifetime, not a
 * date. Until 2026-11-16 this was a fixed end of phase (`CARD_GB_KEEP_UNTIL`) that had to be moved by hand at every phase
 * change; when it was not (2026-11-14), design visitors' later searches fell back to today's card (owner: «چرا داری به
 * کاربر دو کارد نشون میدی»). Owner 2026-11-16: «اینارو درست پیش ببر» — the cookie's life is tied to the rollout being live,
 * not to a date. What still ends it, as before: a stop (production off ⇒ the browser's GrowthBook has no rules ⇒ `gbLive`
 * false ⇒ not honoured, never refreshed), the next search page the server draws outside an arm (removes it), a doctor device
 * or a preview (removed), another user on the phone (bound to the user print). A changed split reaches in-app searches at
 * once: the browser's own GrowthBook arm wins over the cookie (`readCardView`, `gbArm`). Still written only from a page the
 * server drew in a GrowthBook arm in the last 15 minutes.
 */
export const CARD_GB_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
/** Seconds `dcard_gb` lasts from now (rolling: every page or search drawn in the arm starts it again). */
export const gbKeepSeconds = (_now?: number) => Math.round(CARD_GB_KEEP_MS / 1000);
/** On the arm marker: when the server drew this page (ms), and the print of the user it drew it for. */
export const CARD_SSR_AT_ATTR = 'data-dcard-ssr-at';
export const CARD_SSR_PRINT_ATTR = 'data-dcard-ssr-print';
/** On <html>: the arm of this page load came from `dcard_gb` (reported as `gb_sticky`). */
export const CARD_GB_STICKY_ATTR = 'data-dcard-gb-sticky';

/**
 * The avatar ring + verified tick colour, a second split inside the design arms only (Mohammad 2026-11-14): half of
 * each design arm sees them in the blue of before 2026-11-14 (`blue`), half in today's grey (`grey`). Decided on the
 * server by its own GrowthBook feature (`search:doctor-card-ring`, hash `user_id`, its own seed), together with the arm.
 * No value (feature off, control, QA without `dcard_qa_ring`) => null => the card exactly as today (grey).
 * Kept for the visit like the arm: `dcard_ring=<ring>.<print of the user id>`, written and removed with `dcard_gb`.
 */
export type CardRing = 'blue' | 'grey';
export const CARD_RING_FEATURE = 'search:doctor-card-ring';
export const CARD_RING_COOKIE = 'dcard_ring';
/** On the arm marker: the ring the server drew this page with. */
export const CARD_SSR_RING_ATTR = 'data-dcard-ssr-ring';
/** On <html>: this page load's ring (set by the pre-paint script from the marker, or from `dcard_ring` inside the app). */
export const CARD_RING_ATTR = 'data-dcard-ring';
/** QA only, with `?dcard_qa=1|2`: `?dcard_qa_ring=blue|grey` (part of the URL, so the CDN keeps that page apart). */
export const CARD_QA_RING_PARAM = 'dcard_qa_ring';
export const isCardRing = (v: unknown): v is CardRing => v === 'blue' || v === 'grey';
/** `dcard_ring` -> the ring, only for the same user; anything else -> null. */
export const gbCookieRing = (raw: unknown, userId: unknown): CardRing | null => {
  const id = userId === undefined || userId === null ? '' : String(userId);
  const m = /^(blue|grey)\.([0-9a-z]+)$/.exec(String(raw ?? ''));
  if (!m || !id) return null;
  return m[2] === idPrint(id) ? (m[1] as CardRing) : null;
};

/**
 * Whole-platform mode (owner 2026-11-19, the hourly test: «فول رول اوت برای کللل پلتفرم چه ورود چه ناورود ولی هنوز پزشکان و
 * دسکتاپ نیستند … هرکدوم 2 ساعت پشت هم»; after the test the last design stays). One GrowthBook rule, the FIRST rule of
 * `search:doctor-card-rollout`: a force rule with no condition and the value `global:<arm>` or `global:<arm>:<ring>`
 * (e.g. `global:design2:blue`). While it is first, every phone visitor who is not a doctor sees that arm:
 * - logged in: as today, drawn by the server for that login (`gbCardArm`; the CDN keys on the login cookie);
 * - logged out: the CDN shares one copy of /s/* between every logged-out visitor (phone, desktop, crawler), so the server
 *   draws BOTH cards in that copy and the pre-paint script shows one (`CARD_DUAL_ATTR`): a phone on the mobile layout that
 *   is no doctor device and no preview sees the design, everyone else today's card. Nothing switches after the first paint.
 * Removing the rule (or moving it below another) ends the mode at the next page load. Any other value shape is ignored.
 */
export const CARD_GLOBAL_PREFIX = 'global:';
export type GlobalCard = { arm: CardArm; ring: CardRing | null };
export const parseGlobalCardValue = (v: unknown): GlobalCard | null => {
  const m = /^global:(control|design1|design2)(?::(blue|grey))?$/.exec(typeof v === 'string' ? v : '');
  if (!m) return null;
  const arm = m[1] as CardArm;
  return { arm, ring: arm !== 'control' && m[2] ? (m[2] as CardRing) : null };
};
const emptyCondition = (c: unknown) =>
  c === undefined || c === null || (typeof c === 'object' && !Array.isArray(c) && Object.keys(c as object).length === 0);
/** The whole-platform card, when the first rule of the rollout feature is that force rule; else null. Never throws. */
export const globalCardOfRules = (rules: unknown): GlobalCard | null => {
  try {
    if (!Array.isArray(rules) || !rules.length) return null;
    const r = rules[0] as Record<string, unknown> | null;
    if (!r || typeof r !== 'object' || !('force' in r)) return null;
    if (!emptyCondition(r.condition)) return null;
    if (r.coverage !== undefined && r.coverage !== 1) return null;
    if (r.range !== undefined || r.parentConditions !== undefined || r.filters !== undefined) return null;
    return parseGlobalCardValue(r.force);
  } catch {
    return null;
  }
};
/** On the server's marker: this page holds both cards (a logged-out copy in whole-platform mode). */
export const CARD_SSR_DUAL_ATTR = 'data-dcard-ssr-dual';
/** On the server's marker: drawn in whole-platform mode (logged in or out). */
export const CARD_SSR_GLOBAL_ATTR = 'data-dcard-ssr-global';
/** On <html>, set by the pre-paint script on a two-card page: `m` = the design is shown, `d` = today's card is shown. */
export const CARD_DUAL_ATTR = 'data-dcard-dual';
/** On <html>: this page load is in whole-platform mode (reported as `global`). */
export const CARD_GLOBAL_ATTR = 'data-dcard-global';
/** On the two boxes of a two-card page: `m` holds the design, `d` today's card. */
export const CARD_DUAL_BOX_ATTR = 'data-dcard-dual-box';
/** QA only, with `?dcard_qa=1|2`: `&dcard_qa_dual=1` draws the logged-out two-card copy (looks the same on any login). */
export const CARD_QA_DUAL_PARAM = 'dcard_qa_dual';
/** Today's card unless the script chose the design: a crawler without JavaScript reads today's card. */
export const CARD_DUAL_CSS = `[${CARD_DUAL_BOX_ATTR}]{display:contents}[${CARD_DUAL_BOX_ATTR}=m]{display:none}html[${CARD_DUAL_ATTR}=m] [${CARD_DUAL_BOX_ATTR}=m]{display:contents}html[${CARD_DUAL_ATTR}=m] [${CARD_DUAL_BOX_ATTR}=d]{display:none}`;
/** The box a two-card page hides now (`m` or `d`), or null on any other page. */
export const hiddenDualBox = (): 'm' | 'd' | null => {
  if (typeof document === 'undefined') return null;
  const v = document.documentElement.getAttribute(CARD_DUAL_ATTR);
  return v === 'm' ? 'd' : v === 'd' ? 'm' : null;
};

const fnv1a32Of = (input: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};
/**
 * A short print of a user id: binds `dcard_gb` to that user. Not a secret (ids are sequential, the hash is easy to
 * reverse); it only keeps another user of the same phone out. The id itself is already in that user's own page.
 */
export const idPrint = (userId: unknown): string => fnv1a32Of(`dcard-gb:${String(userId ?? '')}`).toString(36);
/** `dcard_gb` → the arm, only for the same user and only for a real arm; anything else → null. */
export const gbCookieArm = (raw: unknown, userId: unknown): CardArm | null => {
  const id = userId === undefined || userId === null ? '' : String(userId);
  const m = /^(control|design1|design2)\.([0-9a-z]+)$/.exec(String(raw ?? ''));
  if (!m || !id) return null;
  return m[2] === idPrint(id) ? (m[1] as CardArm) : null;
};

const ARM_OF_QA: Record<string, CardArm> = { '1': 'design1', '2': 'design2', c: 'control' };
/** `dcard_arm` cookie value → arm (and whether it is a QA look); anything else → null. */
export const parseArmCookie = (raw: unknown): { arm: CardArm; qa: boolean } | null => {
  const v = String(raw ?? '');
  const qa = v.startsWith('qa_');
  const arm = qa ? v.slice(3) : v;
  return arm === 'control' || arm === 'design1' || arm === 'design2' ? { arm, qa } : null;
};

/**
 * The arm the server draws this page in, or null (today's page, as for everyone). `?dcard_qa=1|2|c` is always honoured
 * (it is part of the URL, so the CDN keeps that page apart); the cookie only once the CDN keys on it, and a real arm only
 * inside the window.
 */
export const ssrCardArm = ({
  host,
  qaParam,
  cookie,
  now,
  query,
  cdnKeysCookie = CDN_KEYS_ARM_COOKIE,
  gbArm,
  anonGlobalArm,
}: {
  host?: string | null;
  qaParam?: unknown;
  cookie?: unknown;
  now: number;
  /** the page's query: a preview link (`doctor_card_live`, `doctor_card_v2`, `visit_price_preview`) is never drawn in an arm */
  query?: Record<string, unknown>;
  cdnKeysCookie?: boolean;
  /** the arm GrowthBook gave this logged-in phone visitor on the server (`gbArm.ts`); the CDN keys on the login cookie */
  gbArm?: CardArm | null;
  /** whole-platform mode with no known user (`cardAnonFor`): a design arm draws both cards (control: today's page) */
  anonGlobalArm?: CardArm | null;
}): { arm: CardArm; qa: boolean; gb?: true; dual?: true } | null => {
  if (!CARD_EXP_HOSTS.includes(String(host ?? ''))) return null;
  if (query && ['doctor_card_live', 'doctor_card_v2', 'visit_price_preview'].some(k => k in query)) return null;
  if (typeof qaParam === 'string') {
    const qaArm = ARM_OF_QA[qaParam];
    if (!qaArm) return null;
    // a QA look at the two-card copy of whole-platform mode (`&dcard_qa_dual=1`, in the URL so the CDN keeps it apart)
    return query?.[CARD_QA_DUAL_PARAM] === '1' && qaArm !== 'control' ? { arm: qaArm, qa: true, dual: true } : { arm: qaArm, qa: true };
  }
  if (gbArm === 'control' || gbArm === 'design1' || gbArm === 'design2') return { arm: gbArm, qa: false, gb: true };
  if (anonGlobalArm === 'design1' || anonGlobalArm === 'design2') return { arm: anonGlobalArm, qa: false, dual: true };
  if (!cdnKeysCookie) return null;
  const parsed = parseArmCookie(cookie);
  if (!parsed) return null;
  if (parsed.qa) return parsed;
  const { start, end } = cardExpWindow();
  return now >= start && now < end ? parsed : null;
};

/** `<html data-dcard-arm>`: set before the first paint by the inline script; `data-dcard-ready` once the cards are drawn. */
export const CARD_ARM_ATTR = 'data-dcard-arm';
export const CARD_READY_ATTR = 'data-dcard-ready';
/** Set by the failsafe when the new cards were not drawn in time: that page view keeps today's card (no late switch). */
export const CARD_TIMEOUT_ATTR = 'data-dcard-timeout';
export const CARD_READY_TIMEOUT_MS = 4000;
/**
 * At the failsafe, a hydrated page first redraws today's card under the still-hidden list (the visitor never sees a
 * box fill in); the list is shown when today's cards are drawn, or after this backstop whatever happens.
 */
export const CARD_HELD_BACKSTOP_MS = 1500;
/** Set on window by the hydrated page: the failsafe calls it so React redraws today's card (see `subscribeCardView`). */
export const HELD_HOOK = '__dcardHeld';
/** Set by every JS hide (a later search): the pre-paint script's timer then stands down for good. */
export const GEN_KEY = '__dcardGen';
/**
 * A look at an arm on the live site before (or during) the window, by the owner or for checks: `?dcard_qa=1|2|c`
 * (design 1, design 2, control) keeps that arm in this browser for a day, `?dcard_qa=0` drops it. Ignores the window
 * and the share, takes the very same path as a visitor in that arm, and is marked (`data-dcard-qa`, `qa: true` on every
 * event) so no report counts it.
 */
export const CARD_QA_ATTR = 'data-dcard-qa';
export const CARD_QA_COOKIE = 'dcard_qa';
export const qaArmOf = (raw: unknown): CardArm | null => (raw === '1' ? 'design1' : raw === '2' ? 'design2' : raw === 'c' ? 'control' : null);

/** A browser that opened one of the owner's own preview links (or Mr. Ghane's) keeps that preview, outside the arms. */
// `doctor_card_live` is not kept any more (only its URL param counts): a stale stored value must not take a browser out of the arms
export const PREVIEW_STORAGE_KEYS = ['doctor_card_v2', 'visit_price_preview'];
export const DOCTOR_DEVICE_KEY = 'doctor-home-device';

const SALT = 'dcard1:';

const fnv1a32 = (input: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};
const fmix32 = (h: number): number => {
  let x = h >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return x >>> 0;
};

/** 0..999 */
export const cardBucket = (terminalId: string): number => fmix32(fnv1a32(SALT + terminalId)) % 1000;

export const armOfBucket = (bucket: number): CardArm | null =>
  bucket < CARD_EXP_PER_MILLE
    ? 'control'
    : bucket < 2 * CARD_EXP_PER_MILLE
    ? 'design1'
    : bucket < 3 * CARD_EXP_PER_MILLE
    ? 'design2'
    : null;

export const cardArmFor = ({
  terminalId,
  now,
  host,
  isApp,
  doctorDevice,
  preview,
  phone,
  seed = false,
}: {
  terminalId?: string | null;
  now: number;
  host?: string | null;
  isApp: boolean;
  doctorDevice: boolean;
  preview: boolean;
  /** a phone on the mobile layout (see `isPhoneUserAgent`, `MOBILE_QUERY`); anything else is never in an arm */
  phone: boolean;
  /** the cookie only: from `CARD_EXP_SEED_MS` before the start (nobody is drawn before the start) */
  seed?: boolean;
}): CardArm | null => {
  const { start, end } = cardExpWindow();
  if (!(now >= (seed ? start - CARD_EXP_SEED_MS : start) && now < end)) return null;
  if (!terminalId || isApp || doctorDevice || preview || !phone) return null;
  if (!CARD_EXP_HOSTS.includes(String(host ?? ''))) return null;
  return armOfBucket(cardBucket(String(terminalId)));
};

/**
 * Desktop 50/50 (owner 2026-11-23: «رول اوت داشته باشیم 50 50 یعنی 50 درصد کل کاربرای دستاپ یه طرح منو ببینن … 50 درصد فعلی
 * … همه امار باید ثبت بشه»). While whole-platform mode draws a design (the two-card copy), a real desktop
 * (`DESKTOP_CARD_QUERY`, no «Mobi») on www, not a doctor device, not the app, no preview, is split by its own first-party
 * cookie `dcard_desk` (a random 0–99 written once, 180 days; never read by the server, so it never splits the CDN copy):
 * below `DESK_DESIGN_PCT` the design (`desk_design2` on every search event), the rest today's card measured as
 * `desk_control`. Decided before the first paint by the pre-paint script on a search page load, and by `readCardView` for a
 * search reached inside the app, from the same cookie. Phones, tablets, clinic pages: unchanged. Off: `DESK_SPLIT_ON = false`.
 */
export const DESK_SPLIT_ON = true;
export const DESK_DESIGN_PCT = 50;
export const CARD_DESK_COOKIE = 'dcard_desk';
export const CARD_DESK_COOKIE_DAYS = 180;
/** On <html>: this page load is in the desktop split, `design` or `control` (the arm is on `data-dcard-arm` as for phones). */
export const CARD_DESK_ATTR = 'data-dcard-desk';
/** `dcard_desk` → its bucket 0–99, anything else → null. */
export const deskBucketOf = (raw: unknown): number | null => {
  const m = /^(\d{1,2})$/.exec(String(raw ?? ''));
  return m ? Number(m[1]) : null;
};
/** The bucket of this browser, written once if it has none yet (the same cookie the pre-paint script writes). */
export const ensureDeskBucket = (raw: unknown, random: () => number = Math.random): number => {
  const known = deskBucketOf(raw);
  if (known !== null) return known;
  const b = Math.min(99, Math.max(0, Math.floor(random() * 100)));
  try {
    document.cookie = `${CARD_DESK_COOKIE}=${b}; path=/; max-age=${CARD_DESK_COOKIE_DAYS * 86400}; samesite=lax${
      window.location.protocol === 'https:' ? '; secure' : ''
    }`;
  } catch {
    // no cookie: this page load still gets its bucket
  }
  return b;
};
/** The arm of a desktop bucket while the mode draws `designArm`. */
export const deskArmOf = (bucket: number, designArm: CardArm): CardArm => (bucket < DESK_DESIGN_PCT ? designArm : 'control');

/** The arm the card draws: design 1 = side by side (`icon`), design 2 = stacked (`stack`); control keeps today's card. */
export const variantOfArm = (arm: CardArm | null): 'stack' | null =>
  // «کنار هم» (design 1) was removed 2026-11-22 (owner: «کنار هم بره»): an arm that still names it (a QA look `?dcard_qa=1`,
  // an old cookie) draws «زیرِ هم», never today's card and never an empty box
  arm === 'design1' || arm === 'design2' ? 'stack' : null;

/**
 * The inline script that runs before the first paint (same split as `cardArmFor`, kept in sync by a test). It hides
 * nothing (the server drew the page):
 * - a page the server drew in an arm (marker `data-dcard-ssr`): that arm, list shown at once; if this browser's cookie
 *   says otherwise, the page is marked as a leak (reported, never switched). On a DESKTOP (`DESKTOP_CARD_QUERY`) in a design
 *   arm nothing is hidden either: the desktop layout is the card's own CSS (`desk:`), already in the server HTML (until
 *   2026-11-23 it was drawn after matchMedia and the list waited hidden for it, ~3 s after the first paint on the live site);
 * - otherwise a visitor in an arm gets the cookie (from a day before the start, until the end) and, inside the window,
 *   this page load is an entry: today's card, reported as `entry_<arm>`. Out of the arm (doctor device, app, preview,
 *   desktop…) the cookie is removed.
 * `?dcard_qa=1|2|c` writes a QA cookie for a day (`?dcard_qa=0` removes it).
 */
export const cardArmScript = (): string => {
  const { start, end } = cardExpWindow();
  const hosts = JSON.stringify(CARD_EXP_HOSTS);
  const keys = JSON.stringify(PREVIEW_STORAGE_KEYS);
  const seedFrom = Number.isFinite(start) ? start - CARD_EXP_SEED_MS : 'Infinity';
  const ck = CARD_ARM_COOKIE;
  const gk = CARD_GB_COOKIE;
  const rk = CARD_RING_COOKIE;
  const stickyMs = CARD_GB_STICKY_MS;
  const stickyS = Math.round(CARD_GB_STICKY_MS / 1000);
  return `(function(){try{var d=document.documentElement;if(d.hasAttribute('${CARD_ARM_ATTR}'))return;d.setAttribute('${CARD_ARM_ATTR}','');var W=function(v,s){document.cookie='${ck}='+v+'; path=/; max-age='+s+'; samesite=lax'+(location.protocol==='https:'?'; secure':'');};var G=function(v,s){document.cookie='${gk}='+v+'; path=/; max-age='+s+'; samesite=lax'+(location.protocol==='https:'?'; secure':'');if(!s&&RV())R('',0);};var RV=function(){return /(?:^|; )${rk}=/.test(document.cookie);};var R=function(v,s){document.cookie='${rk}='+v+'; path=/; max-age='+s+'; samesite=lax'+(location.protocol==='https:'?'; secure':'');};var GV=/(?:^|; )${gk}=/.test(document.cookie);var q=location.search.match(/[?&]${CARD_QA_COOKIE}=([^&#]*)/),Q={'1':'design1','2':'design2','c':'control'};if(q){if(Q[q[1]])W('qa_'+Q[q[1]],86400);else W('',0);}var g=document.cookie.match(/(?:^|; )${ck}=([^;]*)/),C=g?g[1]:'';var M=document.querySelector('[${CARD_SSR_ATTR}]');if(M){var a=M.getAttribute('${CARD_SSR_ATTR}'),mq=M.hasAttribute('${CARD_SSR_QA_ATTR}'),mg=M.hasAttribute('${CARD_SSR_GB_ATTR}');var rg=M.getAttribute('${CARD_SSR_RING_ATTR}');if(rg!=='blue'&&rg!=='grey')rg='';if(rg&&(a==='design1'||a==='design2'))d.setAttribute('${CARD_RING_ATTR}',rg);if(M.hasAttribute('${CARD_SSR_GLOBAL_ATTR}'))d.setAttribute('${CARD_GLOBAL_ATTR}','');if(M.hasAttribute('${CARD_SSR_DUAL_ATTR}')){if(mq)d.setAttribute('${CARD_QA_ATTR}','');var ok=false,pv=false,dd=true;try{var S2=window.localStorage,K2=${keys};ok=/Mobi/i.test(navigator.userAgent)&&window.matchMedia('${MOBILE_QUERY}').matches;for(var y=0;y<K2.length;y++){if(S2.getItem(K2[y])){ok=false;pv=true;}}dd=S2.getItem('${DOCTOR_DEVICE_KEY}')==='1';}catch(e){ok=false;}if(/(?:^|; )visit_price_preview=on/.test(document.cookie)||/[?&](?:doctor_card_v2|doctor_card_live|visit_price_preview)=/.test(location.search)){ok=false;pv=true;}if(GV)G('',0);d.setAttribute('${CARD_SSR_ATTR}',a);var dz='';if(${DESK_SPLIT_ON ? 'true' : 'false'}&&!ok&&!pv&&!dd&&!mq&&(a==='design1'||a==='design2')){try{var du=navigator.userAgent.toLowerCase(),dr=document.referrer;if(window.matchMedia('${DESKTOP_CARD_QUERY}').matches&&!/Mobi/i.test(navigator.userAgent)&&${hosts}.indexOf(location.hostname)>=0&&!window.matchMedia('(display-mode: standalone)').matches&&dr.indexOf('android-app://')<0&&dr.indexOf('ios-app://')<0&&!(du.indexOf('android')>=0&&du.indexOf('wv')>=0)){var bm=document.cookie.match(/(?:^|; )${CARD_DESK_COOKIE}=(\\d{1,2})(?:;|$)/),bv=bm?Number(bm[1]):Math.floor(Math.random()*100);if(!bm)document.cookie='${CARD_DESK_COOKIE}='+bv+'; path=/; max-age=${CARD_DESK_COOKIE_DAYS * 86400}; samesite=lax'+(location.protocol==='https:'?'; secure':'');dz=bv<${DESK_DESIGN_PCT}?'design':'control';}}catch(e){dz='';}}if(ok){d.setAttribute('${CARD_READY_ATTR}','');d.setAttribute('${CARD_DUAL_ATTR}','m');d.setAttribute('${CARD_ARM_ATTR}',a);}else if(dz==='design'){d.setAttribute('${CARD_READY_ATTR}','');d.setAttribute('${CARD_DUAL_ATTR}','m');d.setAttribute('${CARD_ARM_ATTR}',a);d.setAttribute('${CARD_DESK_ATTR}','design');}else{d.setAttribute('${CARD_READY_ATTR}','');d.setAttribute('${CARD_DUAL_ATTR}','d');d.removeAttribute('${CARD_RING_ATTR}');if(dz==='control'){d.setAttribute('${CARD_ARM_ATTR}','control');d.setAttribute('${CARD_DESK_ATTR}','control');}}return;}var gw=false;var gp=M.getAttribute('${CARD_SSR_PRINT_ATTR}');if(mg&&!mq&&gp&&/^[0-9a-z]+$/.test(gp)&&/^(control|design1|design2)$/.test(a)){var at=Number(M.getAttribute('${CARD_SSR_AT_ATTR}')),gt=Math.min(${stickyS},Math.ceil((at+${stickyMs}-Date.now())/1000));if(at>0&&gt>0){var gu=${gbKeepSeconds()};G(a+'.'+gp,gu>gt?gu:gt);if(rg)R(rg+'.'+gp,gu>gt?gu:gt);else if(RV())R('',0);gw=true;}}if(!mg&&!mq&&GV)G('',0);d.setAttribute('${CARD_ARM_ATTR}',a);d.setAttribute('${CARD_SSR_ATTR}',a);if(mq)d.setAttribute('${CARD_QA_ATTR}','');if(mg)d.setAttribute('${CARD_SSR_GB_ATTR}','');d.setAttribute('${CARD_READY_ATTR}','');if(!mg&&C!==(mq?'qa_':'')+a&&!(mq&&q))d.setAttribute('${CARD_LEAK_ATTR}',C||'none');try{var S=window.localStorage,K=${keys},o=S.getItem('${DOCTOR_DEVICE_KEY}')==='1';for(var z=0;z<K.length;z++){if(S.getItem(K[z]))o=true;}if(o&&C&&C.indexOf('qa_')!==0)W('',0);if(o&&(GV||gw))G('',0);}catch(e){}return;}d.setAttribute('${CARD_READY_ATTR}','');if(C.indexOf('qa_')===0){var qa=C.slice(3);if(qa==='control'||qa==='design1'||qa==='design2'){d.setAttribute('${CARD_ARM_ATTR}',qa);d.setAttribute('${CARD_QA_ATTR}','');d.setAttribute('${CARD_ENTRY_ATTR}','');}return;}if(GV)G('',0);var X=function(){if(C)W('',0);};var n=Date.now();if(!(n>=${seedFrom}&&n<${end})){X();return;}if(${hosts}.indexOf(location.hostname)<0)return X();var m=document.cookie.match(/(?:^|; )terminal_id=([^;]*)/);var t=m?decodeURIComponent(m[1]):'';if(!t)return X();var s=window.localStorage;if(s.getItem('${DOCTOR_DEVICE_KEY}')==='1')return X();if(!/Mobi/i.test(navigator.userAgent)||!window.matchMedia('${MOBILE_QUERY}').matches)return X();var k=${keys};for(var i=0;i<k.length;i++){if(s.getItem(k[i]))return X();}if(/(?:^|; )visit_price_preview=on/.test(document.cookie))return X();if(/[?&](?:doctor_card_v2|doctor_card_live|visit_price_preview)=/.test(location.search))return X();var r=document.referrer,u=navigator.userAgent.toLowerCase();if(window.matchMedia('(display-mode: standalone)').matches||r.indexOf('android-app://')>=0||r.indexOf('ios-app://')>=0)return X();if((u.indexOf('android')>=0&&u.indexOf('wv')>=0)||(u.indexOf('iphone')>=0&&u.indexOf('safari')<0))return X();var h=0x811c9dc5,x='${SALT}'+t;for(var j=0;j<x.length;j++){h^=x.charCodeAt(j);h=Math.imul(h,0x01000193);}h=h>>>0;h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;var b=(h>>>0)%1000,p=${CARD_EXP_PER_MILLE};var a2=b<p?'control':b<2*p?'design1':b<3*p?'design2':'';if(!a2)return X();if(C!==a2)W(a2,Math.ceil((${end}-n)/1000));if(n>=${start}){d.setAttribute('${CARD_ARM_ATTR}',a2);d.setAttribute('${CARD_ENTRY_ATTR}','');}}catch(e){}})();`;
};

/** Hides only the result list, only for a design arm, only until the new cards are drawn. */
const HIDDEN_LISTS = ['PlasmicSearchResults_resultCardsVerticalStack2', 'PlasmicSearchResults_topSuggestedCardVerticalStack'];
/** A doctor card (or its placeholder) inside a hidden list: without one, nothing was held back and nobody is «held». */
export const CARD_IN_LIST = HIDDEN_LISTS.map(l => `[class*="${l}"] [data-doctor-slug],[class*="${l}"] [data-card-placeholder]`).join(',');
/**
 * Desktop page frame of the new card (owner 2026-11-23: «لبهٔ فهرست با لوگو و ورود | ثبت‌نام یک‌خط»): the page's `.container`
 * is Tailwind's (no side padding up to 1280px, 1536px wide from 1536px), the header is `max-w-screen-xl` inside 16px padding;
 * so at 1280px the cards touched the window and at 1920px they stood 128px outside the logo and the login button. On a
 * real desktop in a design arm the page box takes the header's box. In this server-drawn CSS, keyed on the attribute the
 * pre-paint script sets, so the frame is right in the first paint (no shift). The phone, today's card (`dual=d`) and
 * control are untouched; between 1312px and 1535px both boxes are already the same 1280px.
 */
// Since 2026-11-24 for every desktop visitor of /s/* (both halves of the desktop split), keyed on nothing that arrives late:
// real users' CLS showed the page box itself shifting in the design half when the arm attribute or the list came after the
// first paint (a search reached inside the app). The page's own container is `.container.md:space-y-3` (the footer's is not).
export const CARD_DESK_FRAME_CSS = `@media ${DESKTOP_CARD_QUERY}{.container.md\\:space-y-3{width:calc(100% - 32px);max-width:1280px}}`;
export const CARD_ARM_CSS = `${['design1', 'design2']
  .flatMap(arm => HIDDEN_LISTS.map(list => `html[${CARD_ARM_ATTR}=${arm}]:not([${CARD_READY_ATTR}]) [class*="${list}"]`))
  .join(',')}{visibility:hidden}${CARD_DESK_FRAME_CSS}`;

const isArm = (a: unknown): a is CardArm => a === 'control' || a === 'design1' || a === 'design2';

/** One search: «نمایش نتایج بیشتر» (`?page=N`, results appended under the cards on screen) and sheets are the same search. */
export const searchKeyOf = (pathname: string, search: string) => {
  const rest = String(search ?? '')
    .replace(/^\?/, '')
    .split('&')
    .filter(p => p && !/^(?:page|sheets)=/.test(p));
  return rest.length ? `${pathname}?${rest.join('&')}` : pathname;
};

/** The visitor's arm, decided once per document (page load); `undefined` until the first search page asks. */
let docArm: CardArm | null | undefined;
/** The arm was decided here (no pre-paint script on this page load): nothing was hidden before the first paint. */
let jsDecided = false;
/** The search the server drew in the arm (the page load's own): it stays in the arm whatever happens later. */
let ssrKey: string | undefined;
/** The print of the user this document's GrowthBook arm was given to (server marker or `dcard_gb`); null otherwise. */
let docGbPrint: string | null = null;
/** This document's ring (see `CardRing`), decided with the arm; null = today's card. */
let docRing: CardRing | null = null;
/** Per search: shown in the arm or not (frozen, so the window's end never changes cards on screen). */
const frozen = new Map<string, boolean>();
export type CardView = { arm: CardArm | null; held: boolean; entry: boolean };
const views = new Map<string, CardView>();
/** One frozen object per (arm, held, entry): useSyncExternalStore renders again only on a real change. */
export const viewOf = (arm: CardArm | null, held: boolean, entry = false): CardView => {
  if (!arm) return NONE;
  const k = `${arm}:${held}:${entry}`;
  let v = views.get(k);
  if (!v) views.set(k, (v = Object.freeze({ arm, held, entry })));
  return v; // same object while nothing changed: useSyncExternalStore renders again only on a real change
};

/** Only the search pages are in the rollout: the same card on the home page or in a sheet elsewhere stays as it is. */
export const isSearchPath = (pathname: string) => pathname === '/s' || pathname.startsWith('/s/');

let hideGen = 0;
/** The generation of a hide whose failsafe has not run yet (0: none pending). */
let pendingHide = 0;
/**
 * The searches whose new cards were not drawn in time: each of them, and only it, keeps today's card. Owner 2026-11-12
 * («اگر باگی هست اینجا باید رفع بشه کامل»): one slow search used to mark the whole document (`CARD_TIMEOUT_ATTR`), so
 * every later search of the visit fell back to today's card. The attribute stays, for the measurement only.
 */
const heldKeys = new Set<string>();
/** The search on screen was held (its new cards were not drawn in time): for the measurement, per search. */
export const isHeldSearch = () =>
  typeof window !== 'undefined' && heldKeys.has(searchKeyOf(window.location.pathname, window.location.search));
/**
 * Hides a design arm's list (JS side: a search reached inside the app, a new search, Back) and starts its failsafe.
 * Only the latest hide's timer acts. The pre-paint script hides the first search of a page load with its own timer.
 */
const hideUntilDrawn = (root: HTMLElement, key: string) => {
  const gen = ++hideGen;
  pendingHide = gen;
  (window as unknown as Record<string, number>)[GEN_KEY] = gen;
  root.removeAttribute(CARD_READY_ATTR);
  window.setTimeout(() => {
    if (pendingHide === gen) pendingHide = 0;
    if (gen !== hideGen || root.hasAttribute(CARD_READY_ATTR)) return;
    if (!document.querySelector(CARD_IN_LIST)) return void root.setAttribute(CARD_READY_ATTR, '');
    heldKeys.add(key);
    root.setAttribute(CARD_TIMEOUT_ATTR, '');
    const hook = (window as unknown as Record<string, (() => void) | undefined>)[HELD_HOOK];
    try {
      hook?.();
    } catch {
      // the backstop below still shows the list
    }
    if (hook) window.setTimeout(() => root.setAttribute(CARD_READY_ATTR, ''), CARD_HELD_BACKSTOP_MS);
    else root.setAttribute(CARD_READY_ATTR, '');
  }, CARD_READY_TIMEOUT_MS);
};
let lastCardKey: string | undefined;

/**
 * This view's arm. The arm is decided once per document: a page load takes what the pre-paint script decided (it marks
 * <html> as soon as it runs, so «no attribute» only means a search reached inside the app: decided now, and the list
 * is hidden the same way until its cards are drawn). Within the document the arm never changes, so «more results»,
 * Back and the next search never turn a card on screen into another; the window's end applies to a new search only.
 * `held`: the failsafe fired before this search's new cards were drawn ⇒ this search (only) keeps today's card.
 * Client only.
 */
export const readCardView = (
  env: () => {
    isApp: boolean;
    doctorDevice: boolean;
    preview: boolean;
    phone: boolean;
    terminalId?: string | null;
    armCookie?: unknown;
    /** the user the site loaded (`useUserInfoStore`) and `dcard_gb` (the arm GrowthBook gave that user on an earlier page load) */
    userId?: string | number | null;
    gbCookie?: unknown;
    /** `dcard_ring`: the ring GrowthBook gave that user with the arm */
    ringCookie?: unknown;
    /**
     * The ring the browser's own GrowthBook gives that user (same rules, same seed, same attributes as the server), for a
     * visitor whose `dcard_gb` was written before the ring split began (no `dcard_ring` yet); null when it has no rules.
     */
    gbRing?: (userId: string | number) => CardRing | null;
    /**
     * The arm the browser's own GrowthBook gives that user now (same rules, seed and attributes as the server), `'out'`
     * when the live rules give them no arm, null when there is no answer (not loaded, no rules, an error). Asked for a visitor `dcard_gb` already holds (it wins
     * over the cookie, so a changed split reaches a search inside the app at once), and for a first search inside the app
     * of a visitor the server would arm (logged in, phone, `userDoctor === false`, no preview): that visitor's first arm.
     */
    gbArm?: (userId: string | number) => CardArm | 'out' | null;
    /** a phone browser by its user agent and not an old app web view: the server's own test for a GrowthBook arm */
    phoneUa?: boolean;
    /**
     * The user the site loaded is known NOT to be a doctor (`hasDoctorIdentity`, the server's own test on the same
     * `/v1/auth/me` answer). Only an explicit `false` lets the browser give a first arm (below); unknown ⇒ never.
     */
    userDoctor?: boolean;
    /** the browser's own GrowthBook is loaded and still has rules for the rollout (a stop = production off = no rules) */
    gbLive?: boolean;
    /** whole-platform mode in the browser's own copy of the rules (`globalCardOfRules`), or null */
    globalArm?: GlobalCard | null;
    /** a real desktop (`DESKTOP_CARD_QUERY`, no «Mobi»): the desktop split (`DESK_SPLIT_ON`) */
    desktop?: boolean;
    /** `dcard_desk`: this browser's desktop bucket, if it has one */
    deskCookie?: unknown;
  },
  fromCard = false,
): CardView => {
  if (typeof document === 'undefined') return NONE;
  if (!isSearchPath(window.location.pathname)) return NONE;
  const root = document.documentElement;
  if (docArm === undefined) {
    const attr = root.getAttribute(CARD_ARM_ATTR);
    if (attr === null) {
      // a search reached inside the app (the page load was another page): drawn here, in the browser, from the start
      const e = env();
      const cookie = parseArmCookie(e.armCookie);
      const qa = cookie?.qa ? cookie.arm : null;
      const now = Date.now();
      // the arm GrowthBook gave this user on an earlier page load of the visit (`dcard_gb`): the same arm here
      const gbKept = qa ? null : gbCookieArm(e.gbCookie, e.userId);
      if (e.gbCookie && (e.doctorDevice || e.preview)) dropGbCookie();
      const gbOk = !!gbKept && e.gbLive === true && !e.doctorDevice && !e.preview && !!e.phoneUa;
      // the live rules win over the cookie (a split changed since it was written): another arm, or out of the rollout
      // (the cookie is dropped, as a search page the server draws outside an arm does); no live answer ⇒ the cookie
      const gbLiveArm = gbOk && e.userId !== undefined && e.userId !== null ? e.gbArm?.(e.userId) ?? null : null;
      if (gbLiveArm === 'out') dropGbCookie();
      // A first arm in the browser (owner 2026-11-16: «اگر کار درسته برو بالا دیگه»). Measured 2026-11-16: about half of
      // the logged-in non-doctor visitors who searched never got an arm, because their page load was another page (the
      // home page, a profile, the app's home) and they searched inside the app: the server decides only on a search page
      // it draws, and the browser only kept an arm it had been given. The same visitor the server would put in an arm
      // (logged in, a phone by its user agent, not a doctor, no preview) now takes the arm the browser's own copy of the
      // live rules gives that user: the same rules, seed and attributes as the server (`armInBrowser`, parity tested),
      // so the same arm the server gives them on their next search page load. Never for an unknown user or doctor.
      // Known limits (independent review 2026-11-16): a later search page the server draws without an arm (its user
      // lookup slow or failing) drops dcard_gb, so that page load shows today's card and a later search inside the app
      // arms them again — always into the same arm (the hash is fixed). Measure: users with a browser-given arm and an
      // unarmed server `/s/` page the same day. And in the few seconds after a split is published, a browser still on
      // its saved copy of the rules may give the old split's arm for that page load; the next page load corrects it.
      const freshOk =
        !qa &&
        // the server arms on these hosts only (`gbCardArm`): never a browser arm the server would not give
        CARD_EXP_HOSTS.includes(window.location.hostname) &&
        !gbKept &&
        e.gbLive === true &&
        e.userDoctor === false &&
        !e.doctorDevice &&
        !e.preview &&
        !!e.phoneUa &&
        e.userId !== undefined &&
        e.userId !== null &&
        String(e.userId) !== '';
      const gbFreshArm = freshOk ? e.gbArm?.(e.userId as string | number) ?? null : null;
      const gbArm = gbOk && gbLiveArm !== 'out' ? (isArm(gbLiveArm) ? gbLiveArm : gbKept) : isArm(gbFreshArm) ? gbFreshArm : null;
      // whole-platform mode, a logged-out visitor's search inside the app: the design of the mode (the server drew their
      // page load with both cards; a later search is drawn here, hidden until drawn like any design arm). The same
      // visitors the pre-paint script shows the design to: a phone on the mobile layout, no preview — doctors and doctor
      // devices included (owner 2026-11-21), and a logged-in visitor GrowthBook gave no arm (a doctor) too.
      const g = e.globalArm;
      const anonGlobalArm =
        !qa &&
        !gbArm &&
        !!g &&
        (g.arm === 'design1' || g.arm === 'design2') &&
        CARD_EXP_HOSTS.includes(window.location.hostname) &&
        e.phone &&
        !e.preview
          ? g.arm
          : null;
      // the desktop split (owner 2026-11-23), for a desktop whose page load was not a search: the same cookie, so the same
      // arm as its next search page load (never a doctor device, the app or a preview)
      const deskArm =
        DESK_SPLIT_ON &&
        !qa &&
        !gbArm &&
        !anonGlobalArm &&
        !!g &&
        (g.arm === 'design1' || g.arm === 'design2') &&
        CARD_EXP_HOSTS.includes(window.location.hostname) &&
        e.desktop === true &&
        !e.phone &&
        !e.preview &&
        !e.doctorDevice &&
        !e.isApp
          ? deskArmOf(ensureDeskBucket(e.deskCookie), g.arm)
          : null;
      const arm = qa ?? gbArm ?? anonGlobalArm ?? deskArm ?? cardArmFor({ ...e, now, host: window.location.hostname });
      if (g && (gbArm || anonGlobalArm || deskArm)) root.setAttribute(CARD_GLOBAL_ATTR, '');
      if (qa) root.setAttribute(CARD_QA_ATTR, '');
      else if (gbArm) {
        docGbPrint = idPrint(e.userId);
        if (gbArm !== gbKept) {
          writeGbCookie(gbArm, docGbPrint);
          // moved to control: no ring kept (a later move back must take the live ring, never this old one)
          if (gbArm === 'control') dropRingCookie();
        }
        root.setAttribute(CARD_SSR_GB_ATTR, '');
        root.setAttribute(CARD_GB_STICKY_ATTR, '');
        // the ring GrowthBook gives this user now (the browser's own copy of the live rules) wins over `dcard_ring`, which
        // only stands in when those rules are not loaded: a ring changed in GrowthBook (owner 2026-11-14: all blue) reaches
        // a search inside the app too, not only the next page load the server draws
        const design = gbArm === 'design1' || gbArm === 'design2';
        const live = design && e.userId !== undefined && e.userId !== null ? e.gbRing?.(e.userId) ?? null : null;
        const kept = design ? gbCookieRing(e.ringCookie, e.userId) : null;
        const ring = live ?? kept;
        if (live && live !== kept) writeRingCookie(live, docGbPrint);
        if (ring) {
          docRing = ring;
          root.setAttribute(CARD_RING_ATTR, ring);
        }
      } else if (deskArm) {
        root.setAttribute(CARD_DESK_ATTR, deskArm === 'control' ? 'control' : 'design');
        if (deskArm !== 'control' && g?.ring) {
          docRing = g.ring;
          root.setAttribute(CARD_RING_ATTR, g.ring);
        }
      } else if (anonGlobalArm) {
        // no cookie: the mode lives in GrowthBook, every search reads it again
        if (g?.ring) {
          docRing = g.ring;
          root.setAttribute(CARD_RING_ATTR, g.ring);
        }
      } else writeArmCookie(arm ?? cardArmFor({ ...e, now, host: window.location.hostname, seed: true }), e.armCookie, now);
      root.setAttribute(CARD_ARM_ATTR, arm ?? '');
      // a design arm's list is hidden by the first card that asks (below), not here: the page may ask long before
      // its results arrive, and a slow search must not make the visitor «held»
      if (arm !== 'design1' && arm !== 'design2') root.setAttribute(CARD_READY_ATTR, '');
      // and if no card ever asks (a list with no card in it), the list is shown anyway: never hidden for good
      // (or a card asked for a search outside the arm): whatever happened, a list no hide is waiting on is shown
      else window.setTimeout(() => !pendingHide && root.setAttribute(CARD_READY_ATTR, ''), 2 * CARD_READY_TIMEOUT_MS);
      docArm = arm;
      jsDecided = true;
    } else {
      docArm = isArm(attr) ? attr : null;
      const ring = root.getAttribute(CARD_RING_ATTR);
      docRing = (docArm === 'design1' || docArm === 'design2') && isCardRing(ring) ? ring : null;
      if (docArm && root.hasAttribute(CARD_SSR_GB_ATTR) && !root.hasAttribute(CARD_QA_ATTR)) {
        const p = document.querySelector(`[${CARD_SSR_PRINT_ATTR}]`)?.getAttribute(CARD_SSR_PRINT_ATTR) ?? '';
        docGbPrint = /^[0-9a-z]+$/.test(p) ? p : null;
      }
    }
  }
  const key = searchKeyOf(window.location.pathname, window.location.search);
  // the page load's own search, drawn by the server in the arm: stays in the arm, whatever (window's end, a doctor
  // found, a leak, a later search held) — the cards on screen never switch
  noteSsrKey();
  let on = frozen.get(key);
  if (on === undefined) {
    // a doctor found since the page load (logged in on this device) gets no arm for a new search; the one on screen stays.
    // A leaked page (the server drew an arm this browser is not in) gets no arm for any later search either.
    on =
      key === ssrKey ||
      (!!docArm &&
        !root.hasAttribute(CARD_LEAK_ATTR) &&
        (root.hasAttribute(CARD_QA_ATTR) ||
          // a GrowthBook arm (drawn by the server, or kept from dcard_gb): the whole page load stays in it, like every
          // other page load the server drew (owner 2026-11-11: «یهو صفحش عوض نشه نره رو قدیمی»)
          (root.hasAttribute(CARD_SSR_GB_ATTR)
            ? (root.hasAttribute(CARD_GLOBAL_ATTR) || !env().doctorDevice) && !env().preview && sameGbUser(env().userId)
            : Date.now() < cardExpWindow().end && (root.hasAttribute(CARD_GLOBAL_ATTR) || !env().doctorDevice))));
    frozen.set(key, on);
    // a new search drawn in a GrowthBook arm: the visit is still going, so `dcard_gb` runs `CARD_GB_KEEP_MS` from now (not
    // 15 minutes from the last page the server drew). Measured 2026-11-11/12: most searches after an armed one that lost the arm were a
    // page load that was not a search (the app's home, a profile, the panel) more than 15 minutes after the last search
    // page load, while the visitor had been searching in the arm inside the app all along.
    if (on && key !== ssrKey) keepGbArm(env);
  }
  // only the search that was slow keeps today's card; the next search is drawn in the arm again
  const held = key !== ssrKey && heldKeys.has(key);
  // a page load the server did not draw in the arm: today's card for the whole page load (reported as an entry)
  const entry = root.hasAttribute(CARD_ENTRY_ATTR);
  if (fromCard && on && !entry && (docArm === 'design1' || docArm === 'design2') && !held && key !== lastCardKey) {
    // a card of a search not drawn just before (the first one inside the app, a new search, Back): its list is hidden
    // until its cards are drawn. The search of the page load itself was drawn by the server: nothing to hide.
    if (key !== ssrKey) hideUntilDrawn(root, key);
  }
  // a design arm's document drawing a search outside the arm (window over, a doctor found): its list hides nothing
  if (fromCard && !on && !pendingHide && !root.hasAttribute(CARD_READY_ATTR) && (docArm === 'design1' || docArm === 'design2')) {
    root.setAttribute(CARD_READY_ATTR, '');
  }
  if (fromCard) lastCardKey = key;
  return on ? viewOf(docArm ?? null, held, entry) : NONE;
};
export const NONE: CardView = Object.freeze({ arm: null, held: false, entry: false });

/**
 * The user the site itself loaded for this browser (the search page passes it on every render, before its cards read
 * their arm); null while loading or logged out. The login cookie is HttpOnly on www, so this is how the browser knows who.
 */
let cardUser: string | null = null;
/** whether that user is a doctor (`hasDoctorIdentity`); null while unknown (loading, logged out) */
let cardUserDoctor: boolean | null = null;
export const noteCardUser = (id: unknown, doctor?: boolean) => {
  if (typeof window === 'undefined') return; // the server never reads it: no state shared between requests
  cardUser = id === undefined || id === null || String(id) === '' ? null : String(id);
  cardUserDoctor = cardUser === null || typeof doctor !== 'boolean' ? null : doctor;
};
export const cardUserId = () => cardUser;
export const cardUserIsDoctor = () => cardUserDoctor;

/**
 * A new search of a page load in a GrowthBook arm stays in it only for the user that arm was given to: another account
 * logged in on that page load (no reload) is never shown, nor counted in, someone else's arm (independent review
 * 2026-11-16). Unknown (the user store between answers) keeps the arm: nothing on screen switches for a blink.
 */
const sameGbUser = (userId: string | number | null | undefined) => {
  if (!docGbPrint || userId === undefined || userId === null || String(userId) === '') return true;
  return idPrint(userId) === docGbPrint;
};

/** Refreshes `dcard_gb` for this document's GrowthBook arm, only for the very user it was given to (never QA, a leak, a doctor). */
const keepGbArm = (env: () => { userId?: string | number | null; doctorDevice: boolean; preview: boolean; gbLive?: boolean }) => {
  try {
    const root = document.documentElement;
    if (!docGbPrint || !isArm(docArm) || !root.hasAttribute(CARD_SSR_GB_ATTR)) return;
    const ttl = gbKeepSeconds(Date.now());
    // only an existing, identical dcard_gb is refreshed: one removed (a stop, another tab's search page outside the arm)
    // or run out is never brought back by a page left open
    const current = new RegExp(`(?:^|; )${CARD_GB_COOKIE}=([^;]*)`).exec(document.cookie)?.[1];
    if (current !== `${docArm}.${docGbPrint}`) return;
    if (root.hasAttribute(CARD_QA_ATTR) || root.hasAttribute(CARD_LEAK_ATTR)) return;
    const e = env();
    if (e.gbLive !== true) return; // the browser's GrowthBook has no rules any more (a stop) or is not loaded
    if (e.doctorDevice || e.preview || e.userId === undefined || e.userId === null || String(e.userId) === '') return;
    if (idPrint(e.userId) !== docGbPrint) return; // another user logged in on this page load: never theirs
    const secure = window.location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${CARD_GB_COOKIE}=${docArm}.${docGbPrint}; path=/; max-age=${ttl}; samesite=lax${secure}`;
    // the ring kept with it, only the very same one (never brought back once removed)
    const ringNow = new RegExp(`(?:^|; )${CARD_RING_COOKIE}=([^;]*)`).exec(document.cookie)?.[1];
    if (docRing && ringNow === `${docRing}.${docGbPrint}`)
      document.cookie = `${CARD_RING_COOKIE}=${docRing}.${docGbPrint}; path=/; max-age=${ttl}; samesite=lax${secure}`;
  } catch {
    // never breaks the page
  }
};

/** Rewrites `dcard_gb` to the arm the live rules give this user (a split changed since the cookie was written). */
const writeGbCookie = (arm: CardArm, print: string | null) => {
  try {
    if (!print) return;
    const secure = window.location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${CARD_GB_COOKIE}=${arm}.${print}; path=/; max-age=${gbKeepSeconds()}; samesite=lax${secure}`;
  } catch {
    // never breaks the page
  }
};

/** Rewrites `dcard_ring` to the ring the live rules give (same lifetime as `dcard_gb`). */
const writeRingCookie = (ring: CardRing, print: string | null) => {
  try {
    const ttl = gbKeepSeconds(Date.now());
    if (!print) return;
    const secure = window.location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${CARD_RING_COOKIE}=${ring}.${print}; path=/; max-age=${ttl}; samesite=lax${secure}`;
  } catch {
    // never breaks the page
  }
};

/** Removes `dcard_ring` alone (the arm moved to control). */
const dropRingCookie = () => {
  try {
    const secure = window.location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${CARD_RING_COOKIE}=; path=/; max-age=0; samesite=lax${secure}`;
  } catch {
    // never breaks the page
  }
};

/** Removes `dcard_gb` (the only write the browser makes outside the pre-paint script: a doctor device or a preview). */
export const dropGbCookie = () => {
  try {
    const secure = window.location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${CARD_GB_COOKIE}=; path=/; max-age=0; samesite=lax${secure}`;
    document.cookie = `${CARD_RING_COOKIE}=; path=/; max-age=0; samesite=lax${secure}`;
  } catch {
    // never breaks the page
  }
};

/**
 * Keeps the `dcard_arm` cookie in step with the browser's arm (a search reached inside the app; the pre-paint script
 * does the same on a page load): written until the window's end, removed when the browser is out (a QA cookie is left).
 */
export const writeArmCookie = (arm: CardArm | null, current: unknown, now: number) => {
  try {
    const cur = String(current ?? '');
    if (cur.startsWith('qa_')) return;
    const secure = window.location.protocol === 'https:' ? '; secure' : '';
    if (!arm) {
      if (cur) document.cookie = `${CARD_ARM_COOKIE}=; path=/; max-age=0; samesite=lax${secure}`;
      return;
    }
    if (cur === arm) return;
    const ttl = Math.ceil((cardExpWindow().end - now) / 1000);
    if (ttl > 0) document.cookie = `${CARD_ARM_COOKIE}=${arm}; path=/; max-age=${ttl}; samesite=lax${secure}`;
  } catch {
    // never breaks the page
  }
};

export const readCardArm = (env: Parameters<typeof readCardView>[0]): CardArm | null => readCardView(env).arm;

/** tests only: the failsafe gave up on the search on screen (as `hideUntilDrawn` does after 4 s) */
export const __holdCurrentSearch = () => {
  heldKeys.add(searchKeyOf(window.location.pathname, window.location.search));
  document.documentElement.setAttribute(CARD_TIMEOUT_ATTR, '');
};

/** tests only */
export const __resetCardArm = () => {
  frozen.clear();
  docArm = undefined;
  jsDecided = false;
  ssrKey = undefined;
  docGbPrint = null;
  docRing = null;
  lastCardKey = undefined;
  heldKeys.clear();
  hideGen++;
  pendingHide = 0;
  delete (window as unknown as Record<string, unknown>)[GEN_KEY];
};

/** The first search read on a page the server drew in an arm is that page's own search (read during hydration). */
const noteSsrKey = () => {
  if (ssrKey === undefined && !jsDecided && document.documentElement.hasAttribute(CARD_SSR_ATTR)) {
    ssrKey = searchKeyOf(window.location.pathname, window.location.search);
  }
};
/**
 * The search on screen is the one the server drew in the arm (not a later search drawn in the browser). On the server:
 * true (it is drawing that search). Safe to call first during hydration: it records the page's own search itself.
 */
export const isServerDrawnSearch = () => {
  if (typeof window === 'undefined') return true;
  if (!isSearchPath(window.location.pathname)) return false;
  noteSsrKey();
  return ssrKey !== undefined && searchKeyOf(window.location.pathname, window.location.search) === ssrKey;
};

export const isQaView = () => typeof document !== 'undefined' && document.documentElement.hasAttribute(CARD_QA_ATTR);

/** On a box that will become a new card (its code or risman still loading): the list is not shown while one exists. */
export const CARD_PENDING_ATTR = 'data-dcard-pending';

/**
 * A pending box the visitor would see if the list were shown now: on screen (or within `CARD_READY_BELOW_PX` under it).
 * A box with no size (layout unknown, e.g. not laid out yet) counts as seen: wait for it, as before.
 */
export const CARD_READY_BELOW_PX = 120;
const pendingInSight = (el: Element) => {
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return true;
  const vh = window.innerHeight || document.documentElement.clientHeight || 0;
  if (!vh) return true;
  return r.bottom > 0 && r.top < vh + CARD_READY_BELOW_PX;
};
/**
 * The hidden list of a design arm is shown once every card the visitor can SEE is drawn. Measured 2026-11-15/16 (Splunk
 * `card_exp_ready`, searches inside the app): waiting for all ~20 cards held the list ~480 ms at the median, 1.7 s at
 * p90 and 4 s (then today's card) for ~2% of searches, because a list mounted inside the app draws one card per frame
 * (`useProgressiveMount`) and a card risman may change waits for risman. Today's card showed in 87 ms. Boxes below the
 * screen are drawn the same way, out of sight, before the visitor scrolls to them; none of them ever shows today's card
 * first, so no card changes design on screen (owner 2026-11-10: «صفحه بین طراحی هامون نپره»). Owner 2026-11-16:
 * «ادغام ها و اصلاح هارو بزن بفرست».
 */
export const markCardsReady = () => {
  if (typeof document === 'undefined') return;
  const pending = document.querySelectorAll(`[${CARD_PENDING_ATTR}]`);
  for (let i = 0; i < pending.length; i++) if (pendingInSight(pending[i])) return;
  document.documentElement.setAttribute(CARD_READY_ATTR, '');
};

/**
 * The ring of the search on screen: the document's ring while this view is in a design arm (held and entry views draw
 * today's card, so they only report the assigned ring, like the arm); else null.
 */
export const cardRingOf = (view: CardView): CardRing | null =>
  view.arm === 'design1' || view.arm === 'design2' ? docRing : null;

/** The clinic page's share of the rollout (centerCardChoice); off since 2026-11-20 (Mohammad). */
export const CENTER_CARD_ROLLOUT_ON = false;

/** A clinic page (`/center/<slug>`): its doctors list draws the same ProductCard as search. */
export const isCenterPath = (pathname: string) => pathname.startsWith('/center/');

/**
 * The card a clinic page's doctors list draws (owner 2026-11-17: «آره بسازش، فقط مواظب باش چیزی خراب نشه»). Only the arm
 * the visitor already holds from search, never a new one: the arm GrowthBook gave this user on a search (`dcard_gb`, bound
 * to the user), confirmed by the browser's own copy of the live rules (a stop or a changed split wins; no rules loaded ⇒
 * the cookie), or a QA look (`dcard_arm=qa_<arm>` / `?dcard_qa=1|2|c`). The same visitors as search: a logged-in phone,
 * known not to be a doctor, no doctor device, no preview. Read-only: writes no cookie, sets no attribute, sends nothing.
 * Anything unknown ⇒ null (today's card). The clinic page is cached by the CDN for everyone, so only the browser decides.
 */
export const centerCardChoice = (e: {
  pathname: string;
  search: string;
  doctorDevice: boolean;
  preview: boolean;
  armCookie?: unknown;
  userId?: string | number | null;
  userDoctor?: boolean;
  gbCookie?: unknown;
  ringCookie?: unknown;
  gbRing?: (userId: string | number) => CardRing | null;
  gbArm?: (userId: string | number) => CardArm | 'out' | null;
  phoneUa?: boolean;
  gbLive?: boolean;
  /** whole-platform mode (`globalCardOfRules` on the browser's rules) and a phone on the mobile layout */
  globalArm?: GlobalCard | null;
  phone?: boolean;
  /** tests only: the clinic page's rollout switch (default CENTER_CARD_ROLLOUT_ON) */
  rolloutOn?: boolean;
}): { arm: CardArm; ring: CardRing | null; qa: boolean } | null => {
  if (!isCenterPath(e.pathname)) return null;
  const q = /[?&]dcard_qa=([^&#]*)/.exec(e.search);
  const qaParam = q ? ARM_OF_QA[q[1]] ?? null : null;
  const cookie = parseArmCookie(e.armCookie);
  const qa = qaParam ?? (cookie?.qa ? cookie.arm : null);
  if (qa) {
    const r = /[?&]dcard_qa_ring=([^&#]*)/.exec(e.search);
    return { arm: qa, ring: qa !== 'control' && r && isCardRing(r[1]) ? r[1] : null, qa: true };
  }
  // Mohammad 2026-11-20: «فعلا رول اوت رو روی صفحه مراکز بیار پایین فقط، بقیه بجز صفحه مراکز» — the clinic page draws today's
  // card for every visitor (search keeps its rollout); only a QA look above still shows a design. Turn back on: true.
  if (!(e.rolloutOn ?? CENTER_CARD_ROLLOUT_ON)) return null;
  // whole-platform mode (owner 2026-11-19: the clinic page is part of the pack): every phone visitor on the mobile layout
  // who is not a doctor — logged out, or logged in and known not to be a doctor — sees the mode's card
  const g = e.globalArm;
  if (g && !e.doctorDevice && !e.preview && e.phone) {
    const anon = e.userId === undefined || e.userId === null || String(e.userId) === '';
    if (anon || e.userDoctor === false) return { arm: g.arm, ring: g.arm === 'control' ? null : g.ring, qa: false };
    return null;
  }
  if (e.doctorDevice || e.preview || !e.phoneUa || e.gbLive !== true || e.userDoctor !== false) return null;
  if (e.userId === undefined || e.userId === null || String(e.userId) === '') return null;
  const kept = gbCookieArm(e.gbCookie, e.userId);
  if (!kept) return null; // never a first arm on a clinic page
  const live = e.gbArm?.(e.userId) ?? null;
  if (live === 'out') return null;
  const arm = isArm(live) ? live : kept;
  const design = arm === 'design1' || arm === 'design2';
  const ring = design ? e.gbRing?.(e.userId) ?? gbCookieRing(e.ringCookie, e.userId) : null;
  return { arm, ring, qa: false };
};
