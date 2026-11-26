/**
 * The search card «زیرِ هم» (design 2), fully rolled out (owner 2026-11-24): every /s/* page of www shows it to every
 * visitor, decided from the host and the URL only (`ssrCardArm`), drawn by the server and hydrated as is. The names
 * below («arm», `data-dcard-*`) come from the measured rollout of 2026-11-09…11-24 (history: Mohammadi brain,
 * `knowledge/paziresh24/projects/search-doctor-card*.md`); what is left of it here:
 * - the server's marker and the inline pre-paint script (`cardArmScript`) that copies it onto <html>;
 * - for a search reached inside the app (no server marker): the list stays hidden until its new cards are drawn, and a
 *   search whose cards were not drawn within `CARD_READY_TIMEOUT_MS` keeps today's card (`held`, reported);
 * - the clinic page's own choice (`centerCardChoice`, off: `CENTER_CARD_ROLLOUT_ON`) with the cookie helpers it reads;
 * - the cookie names the filter rollout still reads (`CARD_ARM_COOKIE`, `CARD_GB_COOKIE`, `parseArmCookie`).
 * Another host (a center's own site), /center/* and a preview link keep today's card.
 */

export type CardArm = 'control' | 'design1' | 'design2';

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

/** The rollout's old arm cookie (`<arm>` or `qa_<arm>`): no longer written; read only by the clinic page and the filter rollout. */
export const CARD_ARM_COOKIE = 'dcard_arm';
/** On the hidden marker the server draws before the pre-paint script: the arm it drew the cards in. */
export const CARD_SSR_ATTR = 'data-dcard-ssr';
/** The rollout's old per-user arm cookie (`<arm>.<print of the user id>`): no longer written; read only by the clinic page and the filter rollout. */
export const CARD_GB_COOKIE = 'dcard_gb';
/** The avatar ring + verified tick colour of the design: blue since 2026-11-14 (`FIXED_CARD_RING`). */
export type CardRing = 'blue' | 'grey';
export const CARD_RING_FEATURE = 'search:doctor-card-ring';
export const CARD_RING_COOKIE = 'dcard_ring';
/** On the arm marker: the ring the server drew this page with. */
export const CARD_SSR_RING_ATTR = 'data-dcard-ssr-ring';
/** On <html>: this page load's ring (set by the pre-paint script from the marker, or by `readCardView` inside the app). */
export const CARD_RING_ATTR = 'data-dcard-ring';
export const isCardRing = (v: unknown): v is CardRing => v === 'blue' || v === 'grey';
/** `dcard_ring` -> the ring, only for the same user; anything else -> null. */
export const gbCookieRing = (raw: unknown, userId: unknown): CardRing | null => {
  const id = userId === undefined || userId === null ? '' : String(userId);
  const m = /^(blue|grey)\.([0-9a-z]+)$/.exec(String(raw ?? ''));
  if (!m || !id) return null;
  return m[2] === idPrint(id) ? (m[1] as CardRing) : null;
};

/** A rule value `global:<arm>[:<ring>]` (the last rollout rule, `CARD_ROLLOUT_IN_CODE`): read only by the clinic page's choice. */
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
 * Full rollout (owner 2026-11-24: «همه … فقط طرحِ جدید را از روی کد ببینند»): every /s/* page of www is drawn in «زیرِ هم» with
 * the blue ring, for every visitor — phone, tablet, desktop, logged in or out, doctor, the app. Decided from the host and
 * the URL only, so the one CDN copy of the page is right for everyone (no user lookup, no cookie, no GrowthBook, no
 * two-card copy). A preview link in the URL keeps today's card; another host (a center's own site) and the clinic
 * pages keep today's card.
 */
export const FIXED_CARD_ARM: CardArm = 'design2';
export const FIXED_CARD_RING: CardRing = 'blue';
/** Preview links in the URL (part of the CDN key): the page keeps today's card. */
export const PREVIEW_QUERY_KEYS = ['doctor_card_live', 'doctor_card_v2', 'visit_price_preview'];

/** The arm the server draws this page in, or null (today's page). */
export const ssrCardArm = ({ host, query }: { host?: string | null; query?: Record<string, unknown> }): { arm: CardArm; qa: false } | null => {
  if (!CARD_EXP_HOSTS.includes(String(host ?? ''))) return null;
  if (query && PREVIEW_QUERY_KEYS.some(k => k in query)) return null;
  return { arm: FIXED_CARD_ARM, qa: false };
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
/** A browser that opened one of the owner's own preview links (or Mr. Ghane's) keeps that preview, outside the arms. */
// `doctor_card_live` is not kept any more (only its URL param counts): a stale stored value must not take a browser out of the arms
export const PREVIEW_STORAGE_KEYS = ['doctor_card_v2', 'visit_price_preview'];
export const DOCTOR_DEVICE_KEY = 'doctor-home-device';

/** The arm the card draws: design 1 = side by side (`icon`), design 2 = stacked (`stack`); control keeps today's card. */
export const variantOfArm = (arm: CardArm | null): 'stack' | null =>
  // «کنار هم» (design 1) was removed 2026-11-22 (owner: «کنار هم بره»): an arm that still names it (a QA look `?dcard_qa=1`,
  // an old cookie) draws «زیرِ هم», never today's card and never an empty box
  arm === 'design1' || arm === 'design2' ? 'stack' : null;

/**
 * The inline script that runs before the first paint of a search page load (full rollout 2026-11-24). It hides nothing
 * (the server drew the page) and decides nothing: it copies the server's marker (`data-dcard-ssr`: the arm and its ring)
 * onto <html>, marks the list ready, and removes the rollout's old cookies once. No marker (another host, a preview
 * link): `data-dcard-arm=""` ⇒ today's card for this page load.
 */
export const cardArmScript = (): string => {
  const secure = `(location.protocol==='https:'?'; secure':'')`;
  return `(function(){var d=document.documentElement;try{if(d.hasAttribute('${CARD_ARM_ATTR}'))return;d.setAttribute('${CARD_ARM_ATTR}','');var O=${JSON.stringify(
    OLD_CARD_COOKIES,
  )};for(var i=0;i<O.length;i++){if(new RegExp('(?:^|; )'+O[i]+'=').test(document.cookie))document.cookie=O[i]+'=; path=/; max-age=0; samesite=lax'+${secure};}var M=document.querySelector('[${CARD_SSR_ATTR}]');if(M){var a=M.getAttribute('${CARD_SSR_ATTR}');if(a==='design1'||a==='design2'||a==='control'){var rg=M.getAttribute('${CARD_SSR_RING_ATTR}');if((rg==='blue'||rg==='grey')&&a!=='control')d.setAttribute('${CARD_RING_ATTR}',rg);d.setAttribute('${CARD_SSR_ATTR}',a);d.setAttribute('${CARD_ARM_ATTR}',a);}}d.setAttribute('${CARD_READY_ATTR}','');}catch(e){try{d.setAttribute('${CARD_READY_ATTR}','');}catch(f){}}})();`;
};
/** The rollout's own cookies, no longer read or written (full rollout 2026-11-24): removed once by the pre-paint script. */
export const OLD_CARD_COOKIES = ['dcard_arm', 'dcard_gb', 'dcard_ring', 'dcard_desk'];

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
    /** a preview opened in this browser (storage, cookie or the URL): today's card for a search drawn here */
    preview: boolean;
  },
  fromCard = false,
): CardView => {
  if (typeof document === 'undefined') return NONE;
  if (!isSearchPath(window.location.pathname)) return NONE;
  const root = document.documentElement;
  if (docArm === undefined) {
    const attr = root.getAttribute(CARD_ARM_ATTR);
    if (attr === null) {
      // a search reached inside the app (the page load was another page): the fixed card (owner 2026-11-24, full rollout)
      // on www, for every visitor — never on another host, never under a preview
      const arm = CARD_EXP_HOSTS.includes(window.location.hostname) && !env().preview ? FIXED_CARD_ARM : null;
      if (arm) {
        docRing = FIXED_CARD_RING;
        root.setAttribute(CARD_RING_ATTR, FIXED_CARD_RING);
      }
      root.setAttribute(CARD_ARM_ATTR, arm ?? '');
      // a design arm's list is hidden by the first card that asks (below), not here: the page may ask long before
      // its results arrive, and a slow search must not make the visitor «held»
      if (!arm) root.setAttribute(CARD_READY_ATTR, '');
      // and if no card ever asks (a list with no card in it), the list is shown anyway: never hidden for good
      else window.setTimeout(() => !pendingHide && root.setAttribute(CARD_READY_ATTR, ''), 2 * CARD_READY_TIMEOUT_MS);
      docArm = arm;
      jsDecided = true;
    } else {
      // a preview opened in this browser (other people's previews: visit_price_preview, doctor_card_v2 …) keeps today's
      // card as on main, for the page load and every later search. The server cannot know (the HTML is one copy for
      // everyone, never keyed on a cookie), so such a browser redraws once after hydration; nobody else redraws.
      docArm = isArm(attr) && !env().preview ? attr : null;
      const ring = root.getAttribute(CARD_RING_ATTR);
      docRing = (docArm === 'design1' || docArm === 'design2') && isCardRing(ring) ? ring : null;
    }
  }
  const key = searchKeyOf(window.location.pathname, window.location.search);
  // the page load's own search, drawn by the server: stays as drawn, whatever happens later
  noteSsrKey();
  let on = frozen.get(key);
  if (on === undefined) {
    on = key === ssrKey || !!docArm;
    frozen.set(key, on);
  }
  // only the search that was slow keeps today's card; the next search is drawn in the design again
  const held = key !== ssrKey && heldKeys.has(key);
  if (fromCard && on && (docArm === 'design1' || docArm === 'design2') && !held && key !== lastCardKey) {
    // a card of a search not drawn just before (the first one inside the app, a new search, Back): its list is hidden
    // until its cards are drawn. The search of the page load itself was drawn by the server: nothing to hide.
    if (key !== ssrKey) hideUntilDrawn(root, key);
  }
  if (fromCard && !on && !pendingHide && !root.hasAttribute(CARD_READY_ATTR) && (docArm === 'design1' || docArm === 'design2')) {
    root.setAttribute(CARD_READY_ATTR, '');
  }
  if (fromCard) lastCardKey = key;
  return on ? viewOf(docArm ?? null, held, false) : NONE;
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
