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

/** This page view's arm, for events sent outside React (null = not in the rollout: nothing is sent). */
let current: FilterArmInfo | null = null;
export const setCurrentFilterArm = (info: FilterArmInfo | null) => {
  current = info && isFilterArm(info.arm) ? info : null;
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
