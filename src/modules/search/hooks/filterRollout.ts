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
    });
  } catch {
    // never let measurement break the page
  }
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
