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
/** A phone browser: every phone browser puts «Mobi» in its user agent (iPhone, Android phones); desktops and tablets do not. */
export const isPhoneUserAgent = (ua: unknown) => /Mobi/i.test(String(ua ?? ''));

export const CARD_EXP_HOSTS = ['www.paziresh24.com'];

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
export const PREVIEW_STORAGE_KEYS = ['doctor_card_live', 'doctor_card_v2', 'visit_price_preview'];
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
}: {
  terminalId?: string | null;
  now: number;
  host?: string | null;
  isApp: boolean;
  doctorDevice: boolean;
  preview: boolean;
  /** a phone on the mobile layout (see `isPhoneUserAgent`, `MOBILE_QUERY`); anything else is never in an arm */
  phone: boolean;
}): CardArm | null => {
  const { start, end } = cardExpWindow();
  if (!(now >= start && now < end)) return null;
  if (!terminalId || isApp || doctorDevice || preview || !phone) return null;
  if (!CARD_EXP_HOSTS.includes(String(host ?? ''))) return null;
  return armOfBucket(cardBucket(String(terminalId)));
};

/** The arm the card draws: design 1 = side by side (`icon`), design 2 = stacked (`stack`); control keeps today's card. */
export const variantOfArm = (arm: CardArm | null): 'icon' | 'stack' | null =>
  arm === 'design1' ? 'icon' : arm === 'design2' ? 'stack' : null;

/**
 * The inline script that runs before the first paint (same decision as `cardArmFor`, kept in sync by a test). For a
 * design arm it hides the result list until the new cards are drawn (`data-dcard-ready`), so the visitor never sees
 * today's card turn into the new one; a timer reveals the list anyway after 4s, whatever happens.
 */
export const cardArmScript = (): string => {
  const { start, end } = cardExpWindow();
  const hosts = JSON.stringify(CARD_EXP_HOSTS);
  const keys = JSON.stringify(PREVIEW_STORAGE_KEYS);
  return `(function(){try{var d=document.documentElement;if(d.hasAttribute('${CARD_ARM_ATTR}'))return;d.setAttribute('${CARD_ARM_ATTR}','');var R=function(){if(d.hasAttribute('${CARD_READY_ATTR}')||window.${GEN_KEY})return;var L=document.querySelector(${JSON.stringify(CARD_IN_LIST)});if(!L){d.setAttribute('${CARD_READY_ATTR}','');return;}d.setAttribute('${CARD_TIMEOUT_ATTR}','');var S=function(){d.setAttribute('${CARD_READY_ATTR}','');};if(window.${HELD_HOOK}){try{window.${HELD_HOOK}();}catch(e){}setTimeout(S,${CARD_HELD_BACKSTOP_MS});}else S();};var q=location.search.match(/[?&]${CARD_QA_COOKIE}=([^&#]*)/);if(q){document.cookie=q[1]==='0'?'${CARD_QA_COOKIE}=; path=/; max-age=0; samesite=lax':'${CARD_QA_COOKIE}='+encodeURIComponent(q[1])+'; path=/; max-age=86400; samesite=lax';}var c=document.cookie.match(/(?:^|; )${CARD_QA_COOKIE}=([^;]*)/),qa=c?({'1':'design1','2':'design2','c':'control'})[c[1]]:'';if(qa){d.setAttribute('${CARD_ARM_ATTR}',qa);d.setAttribute('${CARD_QA_ATTR}','');if(qa!=='control')setTimeout(R,${CARD_READY_TIMEOUT_MS});return;}var n=Date.now();if(!(n>=${start}&&n<${end}))return;if(${hosts}.indexOf(location.hostname)<0)return;var m=document.cookie.match(/(?:^|; )terminal_id=([^;]*)/);var t=m?decodeURIComponent(m[1]):'';if(!t)return;var s=window.localStorage;if(s.getItem('${DOCTOR_DEVICE_KEY}')==='1')return;if(!/Mobi/i.test(navigator.userAgent)||!window.matchMedia('${MOBILE_QUERY}').matches)return;var k=${keys};for(var i=0;i<k.length;i++){if(s.getItem(k[i]))return;}if(/(?:^|; )visit_price_preview=on/.test(document.cookie))return;if(/[?&](?:doctor_card_v2|doctor_card_live|visit_price_preview)=/.test(location.search))return;var r=document.referrer,u=navigator.userAgent.toLowerCase();if(window.matchMedia('(display-mode: standalone)').matches||r.indexOf('android-app://')>=0||r.indexOf('ios-app://')>=0)return;if((u.indexOf('android')>=0&&u.indexOf('wv')>=0)||(u.indexOf('iphone')>=0&&u.indexOf('safari')<0))return;var h=0x811c9dc5,x='${SALT}'+t;for(var j=0;j<x.length;j++){h^=x.charCodeAt(j);h=Math.imul(h,0x01000193);}h=h>>>0;h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;var b=(h>>>0)%1000,p=${CARD_EXP_PER_MILLE};var a=b<p?'control':b<2*p?'design1':b<3*p?'design2':'';if(!a)return;d.setAttribute('${CARD_ARM_ATTR}',a);if(a!=='control')setTimeout(R,${CARD_READY_TIMEOUT_MS});}catch(e){}})();`;
};

/** Hides only the result list, only for a design arm, only until the new cards are drawn. */
const HIDDEN_LISTS = ['PlasmicSearchResults_resultCardsVerticalStack2', 'PlasmicSearchResults_topSuggestedCardVerticalStack'];
/** A doctor card (or its placeholder) inside a hidden list: without one, nothing was held back and nobody is «held». */
export const CARD_IN_LIST = HIDDEN_LISTS.map(l => `[class*="${l}"] [data-doctor-slug],[class*="${l}"] [data-card-placeholder]`).join(',');
export const CARD_ARM_CSS = `${['design1', 'design2']
  .flatMap(arm => HIDDEN_LISTS.map(list => `html[${CARD_ARM_ATTR}=${arm}]:not([${CARD_READY_ATTR}]) [class*="${list}"]`))
  .join(',')}{visibility:hidden}`;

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
/** Per search: shown in the arm or not (frozen, so the window's end never changes cards on screen). */
const frozen = new Map<string, boolean>();
const views = new Map<string, { arm: CardArm | null; held: boolean }>();
const viewOf = (arm: CardArm | null, held: boolean) => {
  if (!arm) return NONE;
  const k = `${arm}:${held}`;
  let v = views.get(k);
  if (!v) views.set(k, (v = Object.freeze({ arm, held })));
  return v; // same object while nothing changed: useSyncExternalStore renders again only on a real change
};

/** Only the search pages are in the rollout: the same card on the home page or in a sheet elsewhere stays as it is. */
export const isSearchPath = (pathname: string) => pathname === '/s' || pathname.startsWith('/s/');

let hideGen = 0;
/** The generation of a hide whose failsafe has not run yet (0: none pending). */
let pendingHide = 0;
/**
 * Hides a design arm's list (JS side: a search reached inside the app, a new search, Back) and starts its failsafe.
 * Only the latest hide's timer acts. The pre-paint script hides the first search of a page load with its own timer.
 */
const hideUntilDrawn = (root: HTMLElement) => {
  const gen = ++hideGen;
  pendingHide = gen;
  (window as unknown as Record<string, number>)[GEN_KEY] = gen;
  root.removeAttribute(CARD_READY_ATTR);
  window.setTimeout(() => {
    if (pendingHide === gen) pendingHide = 0;
    if (gen !== hideGen || root.hasAttribute(CARD_READY_ATTR)) return;
    if (!document.querySelector(CARD_IN_LIST)) return void root.setAttribute(CARD_READY_ATTR, '');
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
 * `held`: the failsafe fired before the new cards were drawn ⇒ the document keeps today's card (reported as held).
 * Client only.
 */
export const readCardView = (
  env: () => { isApp: boolean; doctorDevice: boolean; preview: boolean; phone: boolean; terminalId?: string | null; qa?: unknown },
  fromCard = false,
): { arm: CardArm | null; held: boolean } => {
  if (typeof document === 'undefined') return NONE;
  if (!isSearchPath(window.location.pathname)) return NONE;
  const root = document.documentElement;
  if (docArm === undefined) {
    const attr = root.getAttribute(CARD_ARM_ATTR);
    if (attr === null) {
      const e = env();
      const qa = qaArmOf(e.qa);
      const arm = qa ?? cardArmFor({ ...e, now: Date.now(), host: window.location.hostname });
      if (qa) root.setAttribute(CARD_QA_ATTR, '');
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
    }
  }
  const key = searchKeyOf(window.location.pathname, window.location.search);
  let on = frozen.get(key);
  if (on === undefined) {
    // a doctor found since the page load (logged in on this device) gets no arm for a new search; the one on screen stays
    on = !!docArm && (root.hasAttribute(CARD_QA_ATTR) || (Date.now() < cardExpWindow().end && !env().doctorDevice));
    frozen.set(key, on);
  }
  const held = root.hasAttribute(CARD_TIMEOUT_ATTR);
  if (fromCard && on && (docArm === 'design1' || docArm === 'design2') && !held && key !== lastCardKey) {
    // a card of a search not drawn just before (the first one inside the app, a new search, Back): its list is hidden
    // until its cards are drawn. The first search of a page load was hidden by the pre-paint script already.
    const prePainted = lastCardKey === undefined && !jsDecided && root.getAttribute(CARD_ARM_ATTR) !== null && !root.hasAttribute(CARD_READY_ATTR);
    if (!prePainted) hideUntilDrawn(root);
  }
  // a design arm's document drawing a search outside the arm (window over, a doctor found): its list hides nothing
  if (fromCard && !on && !pendingHide && !root.hasAttribute(CARD_READY_ATTR) && (docArm === 'design1' || docArm === 'design2')) {
    root.setAttribute(CARD_READY_ATTR, '');
  }
  if (fromCard) lastCardKey = key;
  return on ? viewOf(docArm ?? null, held) : NONE;
};
export const NONE: { arm: CardArm | null; held: boolean } = Object.freeze({ arm: null, held: false });

export const readCardArm = (env: Parameters<typeof readCardView>[0]): CardArm | null => readCardView(env).arm;

/** tests only */
export const __resetCardArm = () => {
  frozen.clear();
  docArm = undefined;
  jsDecided = false;
  lastCardKey = undefined;
  hideGen++;
  pendingHide = 0;
  delete (window as unknown as Record<string, unknown>)[GEN_KEY];
};

export const isQaView = () => typeof document !== 'undefined' && document.documentElement.hasAttribute(CARD_QA_ATTR);

/** On a box that will become a new card (its code or risman still loading): the list is not shown while one exists. */
export const CARD_PENDING_ATTR = 'data-dcard-pending';

/**
 * Shows a design arm's hidden list, but only once no card on the page is still waiting to become a new card: a list
 * revealed early would show empty boxes that then fill (a jump). Called from layout effects, so the DOM is committed.
 */
export const markCardsReady = () => {
  if (typeof document === 'undefined') return;
  if (document.querySelector(`[${CARD_PENDING_ATTR}]`)) return;
  document.documentElement.setAttribute(CARD_READY_ATTR, '');
};
