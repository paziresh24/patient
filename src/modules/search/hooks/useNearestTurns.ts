import { useSearch as useSearchRequest } from '@/common/apis/services/search/search';
import { useMemo } from 'react';
import { freeturnItems } from '../components/filters/sort';
import { useSearchStore } from '../store/search';
import { useSearchRouter } from './useSearchRouter';

/** The API's «نزدیک‌ترین نوبت» order: only doctors with a free turn, soonest first. */
export const NEAREST_SORT = 'clinic_first_freeturn';
/** How many of them are shown under the «امروز نوبتی نیست» message; the rest are one tap away. */
export const NEAREST_LIMIT = 10;

/** The «زمان نوبت» choice in the address when it narrows the list (`today`, `tomorrow`, …); undefined for none / «هر زمان». */
export const turnFilterOf = (query: Record<string, unknown>): keyof typeof freeturnItems | undefined => {
  const value = query.freeturn;
  // own keys only: `?freeturn=constructor` is not a choice
  if (typeof value !== 'string' || value === 'all' || !Object.prototype.hasOwnProperty.call(freeturnItems, value)) return undefined;
  return value as keyof typeof freeturnItems;
};

/** The same search without the «زمان نوبت» filter (and without a page), ordered by the nearest free turn. */
export const nearestTurnsQuery = (query: Record<string, unknown>) => {
  const { freeturn: _freeturn, page: _page, sortBy: _sortBy, ...rest } = query;
  return { ...rest, sortBy: NEAREST_SORT };
};

/** What the visitor is told — in the words of the filter they chose. */
export const turnEmptyTitle = (freeturn: keyof typeof freeturnItems) =>
  freeturn === 'today' ? 'برای امروز نوبت خالی پیدا نشد' : `برای «${freeturnItems[freeturn]}» نوبت خالی پیدا نشد`;

/**
 * Filter rollout run 9 (48 h, 2026-11-16…18): «زمان نوبت» was the one filter that walked visitors into an empty page — 57 of its
 * 492 searches in the new look (11.6%), «امروز» and «تا فردا» nearly all of them, mostly small cities where doctors exist but
 * none has a turn that soon. Instead of the generic «نتیجه‌ای پیدا نشد», the page says so and shows who has the nearest turn.
 * This is a second, separate request: the page's own search (and its `search_view` event with result_count 0) is untouched.
 */
export const useNearestTurns = ({ enabled }: { enabled: boolean }) => {
  const {
    query: { params, ...query },
  } = useSearchRouter();
  const geoLocation = useSearchStore(state => state.geoLocation);
  const request = useSearchRequest(
    { route: (params as string[])?.join('/') ?? '', query: { ...nearestTurnsQuery(query), ...(geoLocation && { ...geoLocation }) } },
    { enabled, keepPreviousData: false },
  );
  const data = enabled ? request.data : undefined;
  const all: any[] = useMemo(() => data?.search?.result ?? [], [data]);
  return {
    isLoading: enabled && request.isLoading,
    data,
    result: useMemo(() => all.slice(0, NEAREST_LIMIT), [all]),
    total: (data?.search?.total as number | undefined) ?? all.length,
  };
};
