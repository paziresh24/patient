import { createContext, useContext } from 'react';
import { splunkInstance } from '@/common/services/splunk';

/**
 * Filter redesign rollout (owner 2026-11-12: «۲ درصد کاربرها … با GrowthBook … اگر دیر لود شد یا مشکلی بود قطعش کن»).
 *
 * The arm is decided on the SERVER for a logged-in visitor only (`filterRolloutServer.ts`), because the CDN keeps a copy of a
 * search page per login cookie and shares the copy of a visitor without one. The page gets `filterArm` in its props only when
 * the visitor is in an arm, so everyone else's page — and everyone else's events — stay exactly as today.
 *
 * - `new`: the redesigned filters (the same UI as the `?filter_sheet_navid=1` preview), drawn by the server, so no flash.
 * - `control`: today's filters, measured the same way: the comparison group.
 */
export const FILTER_ROLLOUT_FEATURE = 'search:filter-redesign-rollout';
export type FilterArm = 'new' | 'control';
export type FilterArmInfo = { arm: FilterArm; device: 'mobile' | 'desktop' };

export const isFilterArm = (v: unknown): v is FilterArm => v === 'new' || v === 'control';

export const FilterArmContext = createContext<FilterArmInfo | null>(null);
export const useFilterArm = () => useContext(FilterArmContext);

const validArm = (v: unknown): FilterArmInfo | null => {
  const info = v as FilterArmInfo | null | undefined;
  return info && isFilterArm(info.arm) && (info.device === 'mobile' || info.device === 'desktop') ? { arm: info.arm, device: info.device } : null;
};

/**
 * The arm for this page: the server's when it sent one, else (browser only) the one kept from earlier in this visit.
 * A navigation inside the app does not ask the server (`withCSR`: the page gets `{}`), so without this a visitor in the `new`
 * arm would fall back to today's filters on the next search page. Kept in memory only, until the page is reloaded; on the
 * server nothing is kept (one process serves everyone).
 */
let kept: FilterArmInfo | null = null;
export const keepFilterArm = (fromProps: unknown): FilterArmInfo | null => {
  const fromServer = validArm(fromProps);
  if (typeof window === 'undefined') return fromServer;
  if (fromServer) kept = fromServer;
  return kept;
};
/**
 * The rollout is on for EVERYONE it matches (owner 2026-11-20: «برای همه روشن کن … فقط برای کاربرهای گوشی»): every rule forces
 * `new` with no split (no `coverage` under 1). Then the server is no longer the only one who decides: a phone browser the server
 * did not draw in an arm — a search reached by a navigation inside the app (no server props), a page the CDN kept, a visitor who
 * is not logged in, a login lookup that was too slow — takes the new filters itself after hydration. Never while the rollout is
 * a split (new / control): a comparison stays as the server drew it.
 */
export const isFilterRolloutForAll = (features: Record<string, { rules?: unknown[] } | undefined> | undefined | null): boolean => {
  const rules = features?.[FILTER_ROLLOUT_FEATURE]?.rules;
  if (!Array.isArray(rules) || rules.length === 0) return false;
  return rules.every(r => {
    const rule = r as { force?: unknown; coverage?: unknown; variations?: unknown } | null;
    if (!rule || rule.force !== 'new' || rule.variations !== undefined) return false;
    return rule.coverage === undefined || rule.coverage === null || Number(rule.coverage) >= 1;
  });
};

/** The arm a phone browser takes itself when the rollout is on for everyone (see isFilterRolloutForAll). */
export const ALL_PHONES_ARM: FilterArmInfo = { arm: 'new', device: 'mobile' };

/**
 * Switched off in GrowthBook (owner 2026-11-12: «نمیخوام کش بشه و برای کاربر بمونه»): the CDN keeps a logged-in visitor's
 * search page ~15 minutes whatever the site says (measured: `Cache-Control: private, no-store` and still `x-cache: HIT`), and
 * the browser keeps the arm for the visit. So the browser checks GrowthBook itself (live, `autoRefresh`): once the feature
 * has no rule, the arm is dropped for this visit and today's filters come back at once, also on a page from the CDN.
 * `features` = the browser GrowthBook's features once loaded; undefined = not loaded yet (nothing is decided on that).
 */
export const isFilterRolloutStopped = (features: Record<string, { rules?: unknown[] } | undefined> | undefined | null): boolean => {
  if (!features || Object.keys(features).length === 0) return false;
  const rules = features[FILTER_ROLLOUT_FEATURE]?.rules;
  return !Array.isArray(rules) || rules.length === 0;
};
export const stopFilterArm = (): null => {
  kept = null;
  current = null;
  return null;
};

/** tests only */
export const __resetKeptFilterArm = () => {
  kept = null;
};

/** This page view's arm, for events sent outside React (null = not in the rollout: nothing is sent). Browser only. */
let current: FilterArmInfo | null = null;
export const setCurrentFilterArm = (info: FilterArmInfo | null) => {
  if (typeof window === 'undefined') return;
  current = validArm(info);
};
export const filterArmTag = (): FilterArm | null => current?.arm ?? null;

export const FILTER_EVENT_GROUP = 'search_filter_rollout';

/** One measurement event of the rollout. Only for a visitor in an arm; never throws (measurement never breaks the page). */
export const trackFilter = (type: string, fields: Record<string, unknown> = {}) => {
  if (!current || typeof window === 'undefined') return;
  try {
    splunkInstance('search').sendEvent({
      group: FILTER_EVENT_GROUP,
      type,
      event: { filter_arm: current.arm, device: current.device, path: window.location.pathname, ...fields },
      keepalive: true,
    });
  } catch {
    // never let measurement break the page
  }
  if (USER_FILTER_TYPES.has(type)) noteUserFilter(String(fields.name ?? fields.names ?? fields.kind ?? type));
  if (HAND_TYPES.has(type)) lastHandAt = Date.now();
};

/** A tap on a filter control (a chip, a choice, a ×, «حذف همه»): `filter_applied` says how long after one it happened. */
const HAND_TYPES = new Set(['filter_chip_click', 'filter_apply', 'filter_apply_many', 'filter_goto', 'filter_remove', 'filter_clear_all']);
let lastHandAt = 0;

/**
 * Where a choice was made (owner 2026-11-15: «روی تک‌تک کلیدهای فیلتر event … ببینم کدام‌ها اولویت دارند»), read from the
 * `?sheets=` stack of the open sheets: `chip_sheet` = a top chip's own small sheet (new look «filter-5», today's «filter-3/4»),
 * `full_sheet` = the whole filter list («filter-1»), `category` = the specialty list («filter-2»), `row` = straight on the row.
 */
export const filterSurface = (): 'chip_sheet' | 'full_sheet' | 'category' | 'row' => {
  try {
    const stack = (new URLSearchParams(window.location.search).get('sheets') ?? '').split(',').filter(Boolean);
    const has = (n: string) => stack.some(t => t === `filter-${n}` || t.startsWith(`filter-${n}-`));
    if (has('5') || has('3') || has('4')) return 'chip_sheet';
    if (has('2')) return 'category';
    if (has('1')) return 'full_sheet';
  } catch {
    // no URL: the row
  }
  return 'row';
};

/**
 * The filters a search page really has, from its address: the specialty and the neighbourhood are path parts
 * (`/s/<city>/<specialty>/<area>/`), everything else a query key. This is what «اعمال شد» means — not the tap.
 */
export const activeFilterMap = (asPath: string): Record<string, string> => {
  const [path, query = ''] = String(asPath ?? '').split('#')[0].split('?');
  const parts = path.split('/').filter(Boolean); // s, city, specialty, area
  const map: Record<string, string> = {};
  if (parts[0] === 's') {
    if (parts[2]) map.category = safeDecode(parts[2]);
    if (parts[3]) map.area = safeDecode(parts[3]);
  }
  new URLSearchParams(query).forEach((value, key) => {
    if (NOT_FILTERS.has(key) || key.startsWith('utm_') || key === 'sheets' || key === 'city' || key === 'nc' || !value) return;
    map[key] = value;
  });
  return map;
};
const safeDecode = (v: string) => {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
};

/** What changed between two addresses of the search page: filters that came on (or changed value) and filters that went off. */
export const appliedFilterChanges = (before: Record<string, string>, now: Record<string, string>) => ({
  applied: Object.keys(now)
    .filter(name => before[name] !== now[name])
    .map(name => ({ name, value: now[name] })),
  removed: Object.keys(before).filter(name => !(name in now)),
});

/**
 * Sends `filter_applied` / `filter_unapplied` for one change of the search page's address: the filter is really on the page now
 * (rollout run 7: `filter_apply` is sent on the tap, and a tap whose choice was lost still counted). `ms_since_tap` = how long
 * after the visitor's last tap on a filter control (-1 = none in this page view, e.g. browser Back or a link).
 */
export const trackAppliedFilters = (beforePath: string, nowPath: string) => {
  if (!current || typeof window === 'undefined') return;
  const now = activeFilterMap(nowPath);
  const { applied, removed } = appliedFilterChanges(activeFilterMap(beforePath), now);
  if (!applied.length && !removed.length) return;
  const common = { ms_since_tap: lastHandAt ? Date.now() - lastHandAt : -1, active_filters: Object.keys(now).join(',').slice(0, 80), active_count: Object.keys(now).length };
  applied.forEach(({ name, value }) => trackFilter('filter_applied', { name, value: eventValue(value), ...common }));
  removed.forEach(name => trackFilter('filter_unapplied', { name, ...common }));
};

/**
 * «با کمک فیلتر» (owner 2026-11-14): a result click or booking counts as helped by the filter only when THIS visitor changed a
 * filter by hand earlier in the visit (apply / apply many / a filter link) — not a page that merely arrived with a filter in its URL.
 * Kept in memory and in sessionStorage (the profile and booking pages are other pages of the same tab), so a booking can be
 * matched to the click that led to it by the doctor's slug.
 */
const USER_FILTER_TYPES = new Set(['filter_apply', 'filter_apply_many', 'filter_goto']);
const ATTR_KEY = 'p24_filter_attr';
type UserFilter = { names: string[]; at: number };
let userFilter: UserFilter | null = null;
const readUserFilter = (): UserFilter | null => {
  if (userFilter) return userFilter;
  try {
    const raw = window.sessionStorage.getItem(ATTR_KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (v && Array.isArray(v.names) && typeof v.at === 'number') userFilter = { names: v.names, at: v.at };
  } catch {
    // storage blocked: memory only
  }
  return userFilter;
};
export const noteUserFilter = (name: string) => {
  if (typeof window === 'undefined') return;
  const prev = readUserFilter();
  const names = Array.from(new Set([...(prev?.names ?? []), ...name.split(',').filter(Boolean)])).slice(-8);
  userFilter = { names, at: Date.now() };
  try {
    window.sessionStorage.setItem(ATTR_KEY, JSON.stringify({ ...userFilter, arm: current?.arm }));
  } catch {
    // ignore
  }
};

/** The query keys of the current URL that are filters (the active filters a click happened under). */
const NOT_FILTERS = new Set(['text', 'page', 'lat', 'lon', 'ref', 'utm_source', 'utm_medium', 'utm_campaign', 'filter_sheet_navid']);
const activeFilters = () => {
  try {
    return Array.from(new URLSearchParams(window.location.search).keys())
      .filter(k => !NOT_FILTERS.has(k) && !k.startsWith('utm_'))
      .join(',')
      .slice(0, 60);
  } catch {
    return '';
  }
};

/**
 * A tap on a doctor in the results (CTR) and on its booking button (CTA), each tagged with whether the visitor had used a
 * filter by hand before it. `kind`: `cta` = a button that starts a booking / consult, `profile` = the name, photo or card.
 */
const CTA_WORDS = /نوبت|رزرو|مشاوره|گفتگو|گفت‌وگو|تماس|ویزیت/;
let lastTapAt = 0;
export const trackResultTap = (target: EventTarget | null) => {
  if (!current || typeof window === 'undefined' || !(target instanceof Element)) return;
  const link = target.closest('a[href*="/dr/"], a[href*="/center/"]') as HTMLAnchorElement | null;
  const button = target.closest('button, a') as HTMLElement | null;
  if (!link && !button?.closest('[data-doctor-card], article, li')) return;
  const href = link?.getAttribute('href') ?? '';
  const slug = (href.match(/\/(?:dr|center)\/([^/?#]+)/) ?? [])[1] ?? '';
  const text = (button?.textContent ?? '').trim().slice(0, 30);
  if (!slug && !CTA_WORDS.test(text)) return;
  const uf = readUserFilter();
  lastTapAt = Date.now();
  trackFilter('result_tap', {
    kind: button && button !== link && CTA_WORDS.test(text) ? 'cta' : CTA_WORDS.test(text) ? 'cta' : 'profile',
    slug: slug.slice(0, 60),
    cta_text: text,
    after_filter: !!uf,
    user_filters: uf?.names.join(',') ?? '',
    secs_since_filter: uf ? Math.round((Date.now() - uf.at) / 1000) : -1,
    active_filters: activeFilters(),
  });
};

/**
 * The same tap seen from the result card's own click handler (`eventTrigger`, the one behind `search_click_position`).
 * A tap on the card body has no `/dr/` link in the DOM, so the document listener above misses it; this fills that gap.
 * The capture listener runs first, so a tap it already counted (within 1.5 s) is not sent twice.
 */
export const trackCardTap = (url: string, elementName?: string, elementContent?: string) => {
  if (!current || typeof window === 'undefined') return;
  const sinceTap = Date.now() - lastTapAt;
  if (sinceTap >= 0 && sinceTap < 1500) return; // a clock set back never hides a tap
  lastTapAt = Date.now();
  const slug = (String(url ?? '').match(/\/(?:dr|center)\/([^/?#]+)/) ?? [])[1] ?? '';
  const text = String(elementContent ?? '').replace('risman_', '').trim().slice(0, 30);
  const uf = readUserFilter();
  trackFilter('result_tap', {
    kind: elementName === 'action-button' && CTA_WORDS.test(text) ? 'cta' : 'profile',
    slug: decodeURIComponent(slug).slice(0, 60),
    cta_text: text,
    source: 'card',
    after_filter: !!uf,
    user_filters: uf?.names.join(',') ?? '',
    secs_since_filter: uf ? Math.round((Date.now() - uf.at) / 1000) : -1,
    active_filters: activeFilters(),
  });
};

/** How long after the page started the filter row was on screen (once per page load). */
let visibleSent = false;
export const reportFilterVisible = (ui: 'new' | 'old') => {
  if (!current || visibleSent || typeof window === 'undefined') return;
  visibleSent = true;
  requestAnimationFrame(() =>
    trackFilter('filter_visible', { ui, ms: Math.round(now()), active_filters: activeFilters(), after_filter: !!readUserFilter() }),
  );
};

/**
 * How long a filter control takes to show after its tap («دیر لود شد»): the tap marks the time, the first paint of what it
 * opened reports it. A mark older than 15 s (or none) is not reported, so a sheet that was already mounted never counts.
 */
let openedAt: { which: string; at: number } | null = null;
const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
export const markFilterOpen = (which: string) => {
  if (!current) return;
  openedAt = { which, at: now() };
};
export const reportFilterReady = (shown: string) => {
  if (!current || !openedAt) return;
  const ms = Math.round(now() - openedAt.at);
  const which = openedAt.which;
  openedAt = null;
  if (ms < 0 || ms > 15_000) return;
  trackFilter('filter_ready', { which, shown, ms });
};

/** A value safe and short enough for an event field. */
export const eventValue = (v: unknown) => (Array.isArray(v) ? v.join(',') : String(v ?? '')).slice(0, 60);
