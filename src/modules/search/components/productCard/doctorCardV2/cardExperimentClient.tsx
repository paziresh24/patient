import { splunkInstance } from '@/common/services/splunk';
import { isNativeWebView } from '@/common/utils/isNativeWebView';
import { isPWA } from '@/common/utils/isPwa';
import { getCookie } from 'cookies-next';
import { GrowthBook } from '@growthbook/growthbook-react';
import React, { createContext, useCallback, useContext, useSyncExternalStore } from 'react';
import {
  CARD_ARM_COOKIE,
  CARD_ARM_CSS,
  CARD_ENTRY_ATTR,
  CARD_LEAK_ATTR,
  CARD_READY_ATTR,
  CARD_SSR_ATTR,
  CARD_SSR_QA_ATTR,
  CARD_SSR_GB_ATTR,
  CARD_SSR_AT_ATTR,
  CARD_GB_COOKIE,
  CARD_GB_STICKY_ATTR,
  CARD_SSR_PRINT_ATTR,
  CARD_RING_COOKIE,
  CARD_RING_FEATURE,
  CARD_SSR_RING_ATTR,
  isCardRing,
  cardRingOf,
  type CardRing,
  type CardView,
  type CardArm,
  DOCTOR_DEVICE_KEY,
  HELD_HOOK,
  MOBILE_QUERY,
  isPhoneUserAgent,
  PREVIEW_STORAGE_KEYS,
  cardArmScript,
  CARD_DUAL_ATTR,
  CARD_DUAL_CSS,
  CARD_DUAL_BOX_ATTR,
  CARD_GLOBAL_ATTR,
  CARD_SSR_DUAL_ATTR,
  CARD_SSR_GLOBAL_ATTR,
  globalCardOfRules,
  hiddenDualBox,
  parseGlobalCardValue,
  type GlobalCard,
  cardBucket,
  cardExpWindow,
  NONE,
  isQaView,
  isServerDrawnSearch,
  isSearchPath,
  centerCardChoice,
  noteCardUser,
  markCardsReady,
  readCardView,
  viewOf,
  writeArmCookie,
  cardUserId,
  cardUserIsDoctor,
  searchKeyOf,
  isHeldSearch,
  CARD_DESK_ATTR,
  CARD_DESK_COOKIE,
  DESKTOP_CARD_QUERY,
  deskBucketOf,
} from './experiment';
import { DESKTOP_GRID_CSS, DESKTOP_GRID_STYLE_ID } from './desktopGrid';
import type { RismanDoctor } from './gate';
import { CARD_ROLLOUT_FEATURE, CARD_ROLLOUT_IN_CODE, isAppWebViewUserAgent } from './gbArm';
import type { DoctorPresence } from '@/modules/search/hooks/useDoctorPresence';

/**
 * What the server decided for this page load (`getServerSideProps` of /s/*, only for a page drawn in an arm): the arm,
 * and the two answers the card would otherwise wait for in the browser — risman per search card (`null` = not external,
 * as after a slow answer) and the factor-modal list from GrowthBook. The browser draws with the very same answers, so
 * nothing on the page changes after hydration. Absent (null) for everyone else.
 */
export interface CardSsr {
  arm: CardArm;
  qa: boolean;
  risman: Record<string, RismanDoctor | null>;
  factorModalSlugs: string[];
  /** «تلفنی» per doctor (plain slug), read by the server; false when it could not be known */
  phoneCall: Record<string, boolean>;
  /** presence per doctor (plain slug), read by the server; null = none / no answer («نامشخص») */
  presence: Record<string, DoctorPresence | null>;
  /** drawn in the arm GrowthBook gave this logged-in visitor on the server (no cookie) */
  gb?: true;
  /** that visitor's user id (only on a GrowthBook arm: the page is cached for this login cookie only) */
  uid?: string;
  /** a print of that user id (`idPrint`): the browser keeps the arm for the visit in `dcard_gb`, bound to this user */
  gbPrint?: string;
  /** GrowthBook's record of the assignment, the server's user-lookup time and when the server drew the page (a CDN copy is older) */
  gbInfo?: { experiment: string | null; variation: number | null; hash: number | null; meMs: number; drawnAt: number };
  /** when the server drew the page (ms): the new card's first «اولین نوبت: تا … دیگر» uses it, so hydration matches */
  drawnAt?: number;
  /** design arms only: the avatar ring + tick colour (`search:doctor-card-ring`, or `?dcard_qa_ring=` on a QA look); absent = today's card */
  ring?: CardRing;
  /** whole-platform mode, a logged-out copy: both cards are drawn, the pre-paint script shows one (experiment.ts `CARD_DUAL_ATTR`) */
  dual?: true;
  /** drawn in whole-platform mode (logged in or out) */
  global?: true;
}
export const CardSsrContext = createContext<CardSsr | null>(null);
export const useCardSsr = () => useContext(CardSsrContext);

/** What the browser knows about this visitor, for a page reached inside the app (the pre-paint script read the same). */
export const cardArmEnv = () => {
  let doctorDevice = false;
  let preview = false;
  try {
    doctorDevice = window.localStorage.getItem(DOCTOR_DEVICE_KEY) === '1';
    preview = PREVIEW_STORAGE_KEYS.some(k => !!window.localStorage.getItem(k));
  } catch {
    // storage blocked: not a doctor device, no preview
  }
  if (/(?:^|; )visit_price_preview=on/.test(document.cookie)) preview = true;
  if (/[?&](?:doctor_card_v2|doctor_card_live|visit_price_preview)=/.test(window.location.search)) preview = true;
  let isApp = true; // unknown ⇒ treated as the app ⇒ left out
  try {
    isApp = isPWA() || isNativeWebView();
  } catch {
    // an old browser without matchMedia: leave it out
  }
  let phone = false; // unknown ⇒ not a phone ⇒ left out
  try {
    phone = isPhoneUserAgent(window.navigator.userAgent) && window.matchMedia(MOBILE_QUERY).matches;
  } catch {
    // an old browser without matchMedia: leave it out
  }
  const armCookie = getCookie(CARD_ARM_COOKIE);
  let desktop = false; // unknown ⇒ not a desktop ⇒ left out
  try {
    desktop = !isPhoneUserAgent(window.navigator.userAgent) && window.matchMedia(DESKTOP_CARD_QUERY).matches;
  } catch {
    // an old browser without matchMedia: leave it out
  }
  let phoneUa = false;
  try {
    phoneUa = isPhoneUserAgent(window.navigator.userAgent) && !isAppWebViewUserAgent(window.navigator.userAgent);
  } catch {
    // unknown ⇒ not a phone
  }
  // a doctor found during the visit, or a preview opened: out of the arm from the next page load on (cookie removed)
  if ((doctorDevice || preview) && armCookie) writeArmCookie(null, armCookie, Date.now());
  return {
    terminalId: (getCookie('terminal_id') as string | undefined) ?? null,
    isApp,
    doctorDevice,
    preview,
    phone,
    armCookie,
    userId: cardUserId(),
    userDoctor: cardUserIsDoctor() ?? undefined,
    gbCookie: getCookie(CARD_GB_COOKIE) ?? null,
    ringCookie: getCookie(CARD_RING_COOKIE) ?? null,
    gbRing: (userId: string | number) => ringInBrowser(userId),
    gbArm: (userId: string | number) => armInBrowser(userId),
    phoneUa,
    gbLive: rolloutLiveInBrowser(),
    globalArm: globalArmInBrowser(),
    desktop,
    deskCookie: getCookie(CARD_DESK_COOKIE) ?? null,
  };
};

/** Whole-platform mode in the browser's own copy of the rollout rules (experiment.ts `globalCardOfRules`); else null. */
export const globalArmInBrowser = (given?: BrowserGb | null): GlobalCard | null => {
  try {
    // the rollout rule from the code (CODE_CARD_GB), unless a test passes its own
    const gb: BrowserGb | undefined = given === undefined ? CODE_CARD_GB : given ?? undefined;
    if (!gb?.ready) return null;
    return globalCardOfRules(gb.getFeatures?.()?.[CARD_ROLLOUT_FEATURE]?.rules);
  } catch {
    return null;
  }
};

/**
 * The browser's own GrowthBook is loaded and the rollout feature still has rules. A stop is «production off»: the
 * payload then has no rules, so `dcard_gb` is no longer honoured on the next page load (Mohammad 2026-11-12: the cookie
 * lasts to the end of the phase, a stop must still reach everyone). Unknown or not loaded ⇒ false.
 */
type BrowserGb = { ready?: boolean; getFeatures?: () => Record<string, { rules?: unknown[] } | undefined> };
/**
 * The rollout rule the browser reads (`CARD_ROLLOUT_IN_CODE`, the same as the server's): no longer the app's GrowthBook, so
 * nothing waits for it to load and turning the rule off in GrowthBook changes nothing.
 */
const CODE_CARD_GB: BrowserGb = { ready: true, getFeatures: () => ({ [CARD_ROLLOUT_FEATURE]: CARD_ROLLOUT_IN_CODE }) };
export const rolloutLiveInBrowser = (given?: BrowserGb | null): boolean => {
  try {
    // the rollout rule from the code (CODE_CARD_GB), unless a test passes its own
    const gb: BrowserGb | undefined = given === undefined ? CODE_CARD_GB : given ?? undefined;
    if (!gb?.ready) return false;
    const rules = gb.getFeatures?.()?.['search:doctor-card-rollout']?.rules;
    return Array.isArray(rules) && rules.length > 0;
  } catch {
    return false;
  }
};

/**
 * The ring GrowthBook gives this user, evaluated in the browser on a private instance with the browser's own copy of the
 * ring feature and the very attributes the server sets (`gbCardArm`): the same hash, the same seed, so the same answer
 * as the server. Used only for a search reached inside the app whose arm came from `dcard_gb` without a `dcard_ring`
 * (written before the ring split began). Feature not loaded or without rules ⇒ null (today's card). Never throws.
 */
export const ringInBrowser = (userId: string | number, given?: BrowserGb | null): CardRing | null => {
  try {
    // the rollout rule from the code (CODE_CARD_GB), unless a test passes its own
    const gb: BrowserGb | undefined = given === undefined ? CODE_CARD_GB : given ?? undefined;
    if (!gb?.ready) return null;
    // whole-platform mode carries its own ring (`global:<arm>:<ring>`), as on the server (`gbCardArm`)
    const globalRing = globalCardOfRules(gb.getFeatures?.()?.[CARD_ROLLOUT_FEATURE]?.rules)?.ring;
    if (globalRing) return globalRing;
    const feature = gb.getFeatures?.()?.[CARD_RING_FEATURE];
    if (!feature || !Array.isArray(feature.rules) || feature.rules.length === 0) return null;
    const id = String(userId);
    if (!id) return null;
    const own = new GrowthBook({
      features: { [CARD_RING_FEATURE]: feature } as never,
      attributes: { id, user_id: Number.isFinite(Number(id)) ? Number(id) : id, logged_in: true, is_doctor: false, device: 'mobile' },
    });
    const value = own.getFeatureValue<unknown>(CARD_RING_FEATURE, 'off');
    own.destroy();
    return isCardRing(value) ? value : null;
  } catch {
    return null;
  }
};

/**
 * The arm GrowthBook gives this user now, evaluated in the browser like `ringInBrowser` (the browser's own copy of the
 * rollout feature, the very attributes the server sets in `gbCardArm`): the same answer as the server. Used only for a
 * search reached inside the app by a visitor `dcard_gb` already holds, so a changed split reaches them at once instead of
 * at their next page load. `'out'` = the live rules put this user in no arm (they win over the cookie too); null = no
 * answer (not loaded, no rules, an error): the cookie stands. Never throws.
 *
 * Known limit (independent review 2026-11-16, unchanged by this function): the browser may start a page load from its
 * saved copy of the rules (SDK 0.28 allows a stale cache and refreshes it in the background), so a stop made between two
 * visits reaches a visitor whose first search is inside the app one page load later. Bounded: the fresh copy is saved and
 * the next page load reads it.
 */
export type LiveArm = CardArm | 'out';
/** The attributes the server and the browser set identically for the rollout (`gbCardArm`, `armInBrowser`). */
const SHARED_ATTRS = new Set(['user_id', 'id', 'logged_in', 'is_doctor', 'device']);
/** A rule the browser can answer exactly like the server: shared attributes only, hashed on the user, no prerequisites. */
export const ruleOnShared = (rule: unknown): boolean => {
  if (!rule || typeof rule !== 'object') return false;
  const r = rule as Record<string, unknown>;
  if (r.hashAttribute !== undefined && r.hashAttribute !== 'id' && r.hashAttribute !== 'user_id') return false;
  if (r.fallbackAttribute !== undefined || r.parentConditions !== undefined || r.filters !== undefined) return false;
  return conditionOnShared(r.condition);
};
export const conditionOnShared = (condition: unknown): boolean => {
  if (condition === undefined || condition === null) return true;
  if (typeof condition !== 'object' || Array.isArray(condition)) return false;
  return Object.entries(condition as Record<string, unknown>).every(([k, v]) => {
    if (k === '$and' || k === '$or' || k === '$nor') return Array.isArray(v) && v.every(conditionOnShared);
    if (k === '$not') return conditionOnShared(v);
    return SHARED_ATTRS.has(k) && !JSON.stringify(v ?? null).includes('$inGroup');
  });
};
export const armInBrowser = (userId: string | number, given?: BrowserGb | null): LiveArm | null => {
  let own: GrowthBook | null = null;
  try {
    const gb: BrowserGb | undefined = given === undefined ? CODE_CARD_GB : given ?? undefined;
    if (!gb?.ready) return null;
    const feature = gb.getFeatures?.()?.[CARD_ROLLOUT_FEATURE];
    if (!feature || !Array.isArray(feature.rules) || feature.rules.length === 0) return null;
    const id = String(userId);
    if (!id) return null;
    // parity with the server holds only for conditions on the attributes both set the same way: a rule on anything else
    // (the url, a saved group, a new attribute) ⇒ no answer, never a guess (independent review 2026-11-16)
    if (!feature.rules.every(ruleOnShared)) return null;
    // the server's attributes exactly (`gbCardArm` + the page's `url`)
    const url = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}${window.location.search}` : undefined;
    own = new GrowthBook({
      features: { [CARD_ROLLOUT_FEATURE]: feature } as never,
      attributes: { ...(url && { url }), id, user_id: Number.isFinite(Number(id)) ? Number(id) : id, logged_in: true, is_doctor: false, device: 'mobile' },
    });
    const raw = own.getFeatureValue<unknown>(CARD_ROLLOUT_FEATURE, 'off');
    // whole-platform mode: `global:<arm>[:<ring>]`, the same mapping as the server (`gbCardArm`)
    const value = parseGlobalCardValue(raw)?.arm ?? raw;
    return value === 'control' || value === 'design1' || value === 'design2' ? value : 'out';
  } catch {
    return null;
  } finally {
    try {
      own?.destroy();
    } catch {
      // nothing to clean
    }
  }
};

/** Never throws: the measurement must not be able to break the page (any failure ⇒ not in an arm). */
export const currentCardView = (fromCard = false): CardView => {
  try {
    return readCardView(cardArmEnv, fromCard);
  } catch {
    return NONE;
  }
};
export const currentCardArm = (): CardArm | null => currentCardView().arm;

/** The ring colour of the search on screen (design arms only); null = today's card. Never throws. */
export const currentCardRing = (): CardRing | null => {
  try {
    return cardRingOf(currentCardView());
  } catch {
    return null;
  }
};
/** `doctor_card_ring` on the search events: written only beside a design arm's `doctor_card_arm`. */
export const cardRingTag = (): CardRing | null => (cardArmTag() ? currentCardRing() : null);

/**
 * The arm as written on the search events (`doctor_card_arm`): always the assigned arm (`qa_<arm>` for a QA look, so no
 * report counts it), the same on a view and on its clicks. Whether that view was held (today's card after the
 * failsafe) is on `card_exp_view` / `card_exp_ready` (`held`, `timed_out`), joined by query_id or terminal; the analysis
 * compares assigned arms (intention to treat), never only the views that drew the design.
 */
export const cardArmTag = (): string | null => {
  const { arm, entry } = currentCardView();
  if (!arm) return null;
  // an entry page load (today's card: the server did not draw it in the arm) and a leaked page (the server drew an arm
  // this browser is not in) are never counted as the arm
  const leak = typeof document !== 'undefined' && document.documentElement.hasAttribute(CARD_LEAK_ATTR);
  // the desktop split (owner 2026-11-23): `desk_design2` / `desk_control`, never mixed with the phones' values
  const desk = typeof document !== 'undefined' && document.documentElement.hasAttribute(CARD_DESK_ATTR);
  return `${desk ? 'desk_' : ''}${isQaView() ? 'qa_' : ''}${leak ? 'leak_' : ''}${entry ? 'entry_' : ''}${arm}`;
};

const listeners = new Set<() => void>();
/**
 * The failsafe (`hideUntilDrawn`) calls window[HELD_HOOK] when a search's new cards were not drawn in time: every card
 * re-reads its view and draws today's card for that search (only) under the still-hidden list. Installed only on a search page
 * of a visitor in a design arm, so nobody else's page gets a listener.
 */
/** One `card_exp_held` per held search (a later slow search of the same visit is its own hold). */
const heldSent = new Set<string>();
const onHeld = () => {
  try {
    const { arm } = currentCardView();
    const heldKey = searchKeyOf(window.location.pathname, window.location.search);
    if (arm && !heldSent.has(heldKey)) {
      heldSent.add(heldKey);
      // the moment a page load (or a search) gave up on the new card: the view event may already have said held: false
      send('card_exp_held', { arm, pathname: window.location.pathname, viewport_width: window.innerWidth, query_id: lastQueryId });
      (window as unknown as { clarity?: (...a: unknown[]) => void }).clarity?.('set', 'doctor_card_arm', `${isQaView() ? 'qa_' : ''}${arm}_held`);
    }
  } catch {
    // measurement never breaks the page
  }
  listeners.forEach(l => l());
};
const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  try {
    if (currentCardView().arm) (window as unknown as Record<string, () => void>)[HELD_HOOK] = onHeld;
  } catch {
    // measurement never breaks the page
  }
  return () => {
    listeners.delete(onChange);
  };
};
const cardSnapshot = () => currentCardView(true);
const ringSnapshot = () => cardRingOf(currentCardView(true));
/**
 * The ring colour the card draws with: on the server and while hydrating the server's (`CardSsr.ring`, design arms
 * only), right after the pre-paint script's, which took the very same value from the marker: nothing redraws.
 */
export const useCardRing = (): CardRing | null => {
  const ssr = useCardSsr();
  const serverRing = useCallback(() => (ssr && ssr.arm !== 'control' ? ssr.ring ?? null : null), [ssr]);
  const ring = useSyncExternalStore(subscribe, ringSnapshot, serverRing);
  // like useCardView: a kept-alive search page re-rendering while another page is shown keeps the ring it was drawn with
  const drawn = React.useRef<CardRing | null>(null);
  const onSearch = typeof window === 'undefined' || isSearchPath(window.location.pathname);
  if (onSearch) drawn.current = ring;
  return onSearch ? ring : drawn.current;
};
/**
 * On the server and while hydrating: the arm the server drew this page in (`CardSsrContext`), else nobody; this page
 * view's arm right after (the pre-paint script took the server's arm, so the two agree and nothing redraws).
 */
export const useCardView = (): CardView => {
  const ssr = useCardSsr();
  const serverView = useCallback(() => (ssr ? viewOf(ssr.arm, false, false) : NONE), [ssr]);
  const view = useSyncExternalStore(subscribe, cardSnapshot, serverView);
  // a kept-alive search page re-rendering while another page is shown (/dr/...) keeps the view it was drawn with;
  // a card never drawn on a search page (home page) stays outside (NONE)
  const drawn = React.useRef(NONE);
  const onSearch = typeof window === 'undefined' || isSearchPath(window.location.pathname);
  if (onSearch) drawn.current = view;
  return onSearch ? view : drawn.current;
};

const useIsoLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;
/** Drawn with a card the visitor will keep (new or today's): the hidden list can be shown, in the same frame. */
export const CardsReadyMark = () => {
  useIsoLayoutEffect(() => markCardsReady()); // every commit: a new search re-hides the list under a mounted card
  return null;
};

/** The pre-paint decision: an inline script plus the CSS that keeps a design arm's list hidden until its cards are drawn. */
export const CardExperimentPrePaint = () => {
  const ssr = useCardSsr();
  // the page load's own server facts (one per document; a later search inside the app keeps them)
  if (typeof window !== 'undefined' && ssr?.gb && gbInfo === null && ssr.gbInfo) gbInfo = { ...ssr.gbInfo, uid: ssr.uid ?? null };
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CARD_ARM_CSS }} />
      {/* the new card's desktop list (width, edges), in the server HTML so the first paint is already right; the card's layout
          effect (`ensureDesktopGrid`) finds it by id and adds nothing */}
      <style id={DESKTOP_GRID_STYLE_ID} dangerouslySetInnerHTML={{ __html: DESKTOP_GRID_CSS }} />
      {/* a two-card page only (whole-platform mode, logged out): which of the two boxes is shown */}
      {ssr?.dual ? <style dangerouslySetInnerHTML={{ __html: CARD_DUAL_CSS }} /> : null}
      {/* before the script: it reads the arm the server drew this page in */}
      {ssr ? (
        <span
          {...{
            [CARD_SSR_ATTR]: ssr.arm,
            ...(ssr.qa && { [CARD_SSR_QA_ATTR]: '' }),
            ...(ssr.gb && { [CARD_SSR_GB_ATTR]: '' }),
            ...(ssr.dual && { [CARD_SSR_DUAL_ATTR]: '' }),
            ...(ssr.global && { [CARD_SSR_GLOBAL_ATTR]: '' }),
            ...(ssr.ring && ssr.arm !== 'control' && { [CARD_SSR_RING_ATTR]: ssr.ring }),
            // when and for whom the server drew it: a page drawn in the last 15 minutes keeps the arm (dcard_gb) to the end of the phase
            ...(ssr.gb && ssr.gbPrint && ssr.gbInfo?.drawnAt && { [CARD_SSR_AT_ATTR]: String(ssr.gbInfo.drawnAt), [CARD_SSR_PRINT_ATTR]: ssr.gbPrint }),
          }}
        />
      ) : null}
      <script dangerouslySetInnerHTML={{ __html: cardArmScript() }} />
    </>
  );
};

const send = (type: string, event: Record<string, unknown>) => {
  try {
    splunkInstance('search').sendEvent({ group: 'search_card_experiment', type, event: { experiment: 'doctor_card_v2_live', qa: isQaView(), ...event } });
  } catch {
    // never let measurement break the page
  }
};

const countCards = () => {
  // a two-card page (whole-platform mode, logged out): only the box the visitor sees counts
  const hidden = hiddenDualBox();
  const seen = (el: Element) => !hidden || !el.closest(`[${CARD_DUAL_BOX_ATTR}="${hidden}"]`);
  const all = Array.from(document.querySelectorAll('[data-doctor-slug]')).filter(seen).length;
  const v2 = Array.from(document.querySelectorAll('[data-doctor-card-v2]')).filter(seen).length;
  return { v2_cards: v2, current_cards: Math.max(0, all - v2) };
};

/**
 * How fast this page load reached the visitor, the same for every arm (control included), so the arms compare on speed
 * too: time to first byte, first paint, largest paint (the cards on a search page) and how the page was opened. Read
 * from the browser's own records; any missing value is null. Never throws.
 */
let lcpSeen: number | null = null;
let lcpWatching = false;
const watchLcp = () => {
  if (lcpWatching) return;
  lcpWatching = true;
  try {
    new PerformanceObserver(list => {
      const last = list.getEntries().pop();
      if (last) lcpSeen = Math.round(last.startTime);
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {
    // an old browser: no LCP
  }
};
export const pageTimings = () => {
  try {
    watchLcp();
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    return {
      ttfb_ms: nav ? Math.round(nav.responseStart) : null,
      fcp_ms: fcp ? Math.round(fcp.startTime) : null,
      lcp_ms: lcpSeen,
      nav_type: nav?.type ?? null,
      server_drawn: isServerDrawnSearch(),
    };
  } catch {
    return {};
  }
};

/**
 * Once per search view of a visitor in an arm, when its list is shown: how long the visitor waited (ms since the page
 * started loading), how many new cards and today's cards were on the page then, and whether the failsafe showed it.
 * Lets the numbers say whether a design arm waited longer or fell back, per page view.
 */
let stopReadyWatch: (() => void) | null = null;
let lastQueryId: unknown = null;
const trackCardArmReady = (arm: CardArm, query_id: unknown) => {
  try {
    // a new search view: the previous one's watch (if its list was never shown) never reports this one's reveal
    stopReadyWatch?.();
    stopReadyWatch = null;
    lastQueryId = query_id ?? null;
    const root = document.documentElement;
    const viewAt = performance.now();
    let sent = false;
    const fire = () => {
      if (sent) return;
      sent = true;
      send('card_exp_ready', {
        arm,
        query_id: query_id ?? null,
        ms_since_load: Math.round(performance.now()),
        // a search made inside the app: the wait from this search's view, not from the page load
        ms_since_view: Math.round(performance.now() - viewAt),
        timed_out: isHeldSearch(),
        pathname: window.location.pathname,
        ...countCards(),
        ...pageTimings(),
      });
    };
    // control hides nothing; a design arm's list may still be hidden here (it waits for its cards)
    if (arm === 'control' || root.hasAttribute(CARD_READY_ATTR)) return void requestAnimationFrame(fire);
    const mo = new MutationObserver(() => {
      if (!root.hasAttribute(CARD_READY_ATTR)) return;
      mo.disconnect();
      requestAnimationFrame(fire);
    });
    mo.observe(root, { attributes: true, attributeFilter: [CARD_READY_ATTR] });
    // never left watching: the failsafe shows every list within seconds
    const timer = window.setTimeout(() => mo.disconnect(), 15000);
    stopReadyWatch = () => {
      sent = true;
      mo.disconnect();
      window.clearTimeout(timer);
    };
  } catch {
    // measurement never breaks the page
  }
};

/** A GrowthBook arm's server facts (from the page load's props, kept by `CardExperimentPrePaint`); null otherwise. */
let gbInfo: (NonNullable<CardSsr['gbInfo']> & { uid: string | null }) | null = null;
const isAppNow = () => {
  try {
    return isPWA() || isNativeWebView();
  } catch {
    return null;
  }
};
/** Once per search page view of a visitor in an arm: which arm, and what the page held. Also tags the Clarity session. */
export const trackCardArmView = (arm: CardArm, event: Record<string, unknown>) => {
  try {
    const terminalId = (getCookie('terminal_id') as string | undefined) ?? '';
    const { start, end } = cardExpWindow();
    let doctorDevice = false;
    try {
      doctorDevice = window.localStorage.getItem(DOCTOR_DEVICE_KEY) === '1';
    } catch {
      // storage blocked
    }
    watchLcp();
    send('card_exp_view', {
      arm,
      bucket: terminalId ? cardBucket(terminalId) : null,
      window_start: Number.isFinite(start) ? start : null,
      window_end: Number.isFinite(end) ? end : null,
      viewport_width: typeof window !== 'undefined' ? window.innerWidth : null,
      viewport_height: typeof window !== 'undefined' ? window.innerHeight : null,
      ua: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 300) : null,
      logged_in: !!getCookie('token'),
      doctor_device: doctorDevice,
      // drawn by the server in the arm (no wait, no switch) / an entry page load (today's card) / the server drew an arm
      // this browser is not in (the CDN served someone else's copy): the leak is what to watch for
      ssr: isServerDrawnSearch(),
      entry: document.documentElement.hasAttribute(CARD_ENTRY_ATTR),
      leak: document.documentElement.getAttribute(CARD_LEAK_ATTR),
      // who decided the arm: GrowthBook on the server (logged-in phone), or the QA link
      assigned_by: document.documentElement.hasAttribute(CARD_SSR_GB_ATTR) ? 'growthbook' : isQaView() ? 'qa' : document.documentElement.hasAttribute(CARD_DESK_ATTR) ? 'desk' : document.documentElement.hasAttribute(CARD_GLOBAL_ATTR) ? 'global' : 'terminal',
      // the desktop split: which device the arm was given on, and this browser's bucket (0–99, `dcard_desk`)
      device: document.documentElement.hasAttribute(CARD_DESK_ATTR) ? 'desktop' : 'mobile',
      desk_bucket: document.documentElement.hasAttribute(CARD_DESK_ATTR) ? deskBucketOf(getCookie(CARD_DESK_COOKIE)) : null,
      // whole-platform mode (the hourly test) and, for a logged-out page load, the two-card copy
      global: document.documentElement.hasAttribute(CARD_GLOBAL_ATTR),
      dual: document.documentElement.getAttribute(CARD_DUAL_ATTR),
      gb_user_id: gbInfo?.uid ?? null,
      // the arm kept from dcard_gb: a search reached inside the app on a page load that was not a search (profile, factor,
      // Back from the bank)
      gb_sticky: document.documentElement.hasAttribute(CARD_GB_STICKY_ATTR),
      gb_experiment: gbInfo?.experiment ?? null,
      gb_variation: gbInfo?.variation ?? null,
      gb_hash: gbInfo?.hash ?? null,
      gb_me_ms: gbInfo?.meMs ?? null,
      // when the server drew this page: a page served from the CDN copy is older than this view
      gb_drawn_at: gbInfo?.drawnAt ?? null,
      // the Android app / an installed PWA (shares Chrome's login, so the same arm): tagged, not excluded
      is_app: isAppNow(),
      ...(currentCardRing() && { ring: currentCardRing() }),
      ...event,
    });
    trackCardArmReady(arm, event.query_id);
    const clarity = (window as unknown as { clarity?: (...a: unknown[]) => void }).clarity;
    const tag = cardArmTag() ?? arm;
    clarity?.('set', 'doctor_card_arm', tag);
    clarity?.('event', `doctor_card_${arm}`);
    // keep the recording of every session in the rollout (Clarity samples sessions otherwise)
    clarity?.('upgrade', 'doctor_card_rollout');
  } catch {
    // measurement never breaks the page
  }
};

let errorsSent = 0;
/** A card that failed to draw, or a script error on a page of a visitor in an arm (at most 10 per page load). */
export const trackCardArmError = (arm: CardArm | null, event: Record<string, unknown>) => {
  if (!arm || errorsSent >= 10) return;
  errorsSent++;
  send('card_exp_error', { arm, ...event });
  try {
    (window as unknown as { clarity?: (...a: unknown[]) => void }).clarity?.('event', 'doctor_card_error');
  } catch {
    // Clarity not loaded
  }
};

/** A new card that throws while drawing falls back to today's card for that doctor, and the error is sent. */
export class CardErrorBoundary extends React.Component<
  { arm: CardArm | null; slug?: string; fallback: () => React.ReactElement; children: React.ReactNode; center?: CenterCard | null },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    // a clinic page's card: its own event, never counted as a search arm's error
    if (this.props.center) {
      trackCenterCard('clinic_card_error', this.props.center, { where: 'card_render', slug: this.props.slug, message: String((error as Error)?.message ?? error).slice(0, 300) });
      return;
    }
    trackCardArmError(this.props.arm, { where: 'card_render', slug: this.props.slug, message: String((error as Error)?.message ?? error).slice(0, 300) });
  }
  render() {
    return this.state.failed ? this.props.fallback() : this.props.children;
  }
}


/**
 * Clinic page (`/center/<slug>`, owner 2026-11-17): the arm its doctors list draws, decided once in the browser by the list
 * (`centerCardChoice`: only an arm the visitor already holds from search). null = today's card. Search pages never read it.
 */
export type CenterCard = { arm: CardArm; ring: CardRing | null; qa: boolean };
export const CenterCardContext = createContext<CenterCard | null>(null);
export const useCenterCard = () => useContext(CenterCardContext);
/** Never throws: any failure ⇒ today's card. */
export const decideCenterCard = (): CenterCard | null => {
  try {
    if (typeof window === 'undefined') return null;
    // the user the site loaded (`/v1/auth/me`), as the search page passes it (noteCardUser); required lazily so a module
    // that imports this one never loads the login store on its own. Not loaded yet ⇒ unknown ⇒ today's card.
    try {
      // eslint-disable-next-line global-require
      const info = require('@/modules/login/store/userInfo').useUserInfoStore.getState().info;
      // eslint-disable-next-line global-require
      const { hasDoctorIdentity } = require('@/common/utils/doctorIdentity');
      noteCardUser(info?.id, info?.id ? hasDoctorIdentity(info) : undefined);
    } catch {
      // store not available: whatever the search page noted stands
    }
    const e = cardArmEnv();
    return centerCardChoice({ ...e, pathname: window.location.pathname, search: window.location.search });
  } catch {
    return null;
  }
};
/**
 * The clinic page's own events, apart from search's (`card_exp_*`, `search_*`): no search report counts them.
 * `clinic_card_view` once per list drawn in an arm; `clinic_card_error` for a new card that fell back to today's card.
 */
export const trackCenterCard = (type: 'clinic_card_view' | 'clinic_card_error', card: CenterCard, event: Record<string, unknown>) => {
  try {
    splunkInstance('search').sendEvent({
      group: 'search_card_experiment',
      type,
      event: { experiment: 'doctor_card_v2_live', page: 'center', arm: card.arm, ring: card.ring, qa: card.qa, pathname: window.location.pathname, ...event },
    });
  } catch {
    // measurement never breaks the page
  }
};
