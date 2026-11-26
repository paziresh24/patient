import { splunkInstance } from '@/common/services/splunk';
import { isNativeWebView } from '@/common/utils/isNativeWebView';
import { isPWA } from '@/common/utils/isPwa';
import { getCookie } from 'cookies-next';
import { GrowthBook } from '@growthbook/growthbook-react';
import React, { createContext, useCallback, useContext, useSyncExternalStore } from 'react';
import {
  CARD_ARM_COOKIE,
  CARD_ARM_CSS,
  CARD_READY_ATTR,
  CARD_SSR_ATTR,
  CARD_GB_COOKIE,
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
  globalCardOfRules,
  parseGlobalCardValue,
  type GlobalCard,
  NONE,
  isServerDrawnSearch,
  isSearchPath,
  centerCardChoice,
  noteCardUser,
  markCardsReady,
  readCardView,
  viewOf,
  cardUserId,
  cardUserIsDoctor,
  searchKeyOf,
  isHeldSearch,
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
  /** when the server drew the page (ms): the new card's first «اولین نوبت: تا … دیگر» uses it, so hydration matches */
  drawnAt?: number;
  /** the avatar ring + tick colour of the design (blue); absent = today's card */
  ring?: CardRing;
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
  let phoneUa = false;
  try {
    phoneUa = isPhoneUserAgent(window.navigator.userAgent) && !isAppWebViewUserAgent(window.navigator.userAgent);
  } catch {
    // unknown ⇒ not a phone
  }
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
 * ring feature and the very attributes the server sets (the former server `gbCardArm`): the same hash, the same seed, so the same answer
 * as the server. Used only for a search reached inside the app whose arm came from `dcard_gb` without a `dcard_ring`
 * (written before the ring split began). Feature not loaded or without rules ⇒ null (today's card). Never throws.
 */
export const ringInBrowser = (userId: string | number, given?: BrowserGb | null): CardRing | null => {
  try {
    // the rollout rule from the code (CODE_CARD_GB), unless a test passes its own
    const gb: BrowserGb | undefined = given === undefined ? CODE_CARD_GB : given ?? undefined;
    if (!gb?.ready) return null;
    // whole-platform mode carries its own ring (`global:<arm>:<ring>`), as on the server (the former server `gbCardArm`)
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
 * rollout feature, the very attributes the former server `gbCardArm` set): the same answer as the server. Used only for a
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
/** The attributes the server and the browser set identically for the rollout (the former server `gbCardArm`, `armInBrowser`). */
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
    // the server's attributes exactly (the former server `gbCardArm` + the page's `url`)
    const url = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}${window.location.search}` : undefined;
    own = new GrowthBook({
      features: { [CARD_ROLLOUT_FEATURE]: feature } as never,
      attributes: { ...(url && { url }), id, user_id: Number.isFinite(Number(id)) ? Number(id) : id, logged_in: true, is_doctor: false, device: 'mobile' },
    });
    const raw = own.getFeatureValue<unknown>(CARD_ROLLOUT_FEATURE, 'off');
    // whole-platform mode: `global:<arm>[:<ring>]`, the same mapping as the server (the former server `gbCardArm`)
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
export const cardArmTag = (): string | null => currentCardView().arm;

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
      send('card_exp_held', { arm, pathname: window.location.pathname, viewport_width: window.innerWidth });
      (window as unknown as { clarity?: (...a: unknown[]) => void }).clarity?.('set', 'doctor_card_arm', `${arm}_held`);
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

/**
 * Before the results in a search page's HTML (full rollout 2026-11-24): the CSS that keeps a list hidden while a search
 * reached inside the app draws its cards, the new card's desktop list CSS, the server's marker (the arm and ring it drew
 * the page in; none on another host or a preview link) and the inline script that copies it onto <html>.
 */
export const CardExperimentPrePaint = () => {
  const ssr = useCardSsr();
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CARD_ARM_CSS }} />
      {/* the new card's desktop list (width, edges), in the server HTML so the first paint is already right; the card's layout
          effect (`ensureDesktopGrid`) finds it by id and adds nothing */}
      <style id={DESKTOP_GRID_STYLE_ID} dangerouslySetInnerHTML={{ __html: DESKTOP_GRID_CSS }} />
      {/* before the script: it reads the arm the server drew this page in */}
      {ssr ? <span {...{ [CARD_SSR_ATTR]: ssr.arm, ...(ssr.ring && ssr.arm !== 'control' && { [CARD_SSR_RING_ATTR]: ssr.ring }) }} /> : null}
      <script dangerouslySetInnerHTML={{ __html: cardArmScript() }} />
    </>
  );
};

const send = (type: string, event: Record<string, unknown>) => {
  try {
    splunkInstance('search').sendEvent({ group: 'search_card_experiment', type, event: { experiment: 'doctor_card_v2_live', qa: false, ...event } });
  } catch {
    // never let measurement break the page
  }
};

/**
 * The Clarity tags `card_exp_view` used to set (removed with the measured rollout, 2026-11-24): once per search page view
 * on which the card is drawn, the session is tagged with the card and kept recorded (`upgrade`: Clarity samples sessions
 * otherwise, and dropping the call would silently drop recordings of the search pages). Never throws.
 */
let lastClarityKey = '';
export const tagCardSession = (key: string) => {
  try {
    if (!key || key === lastClarityKey) return;
    const arm = currentCardArm();
    if (!arm) return;
    lastClarityKey = key;
    const clarity = (window as unknown as { clarity?: (...a: unknown[]) => void }).clarity;
    clarity?.('set', 'doctor_card_arm', cardArmTag() ?? arm);
    clarity?.('event', `doctor_card_${arm}`);
    clarity?.('upgrade', 'doctor_card_rollout');
  } catch {
    // measurement never breaks the page
  }
};
/** tests only */
export const __resetCardSessionTag = () => {
  lastClarityKey = '';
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
