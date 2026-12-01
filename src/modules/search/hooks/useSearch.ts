import { PREVIEW_SORT, previewOrderItems, resolvePersonAge, setVfServerPricesFromSearch, sortByInPersonPrice, useClientFlag, useVfRankToken, useViewerIns } from '@/modules/visitPricePreview/visitPricePreview';
import { buildProfileCacheKey, useVfRollout } from '@/modules/visitPricePreview/vfRollout';
import { sortLabels } from './sortLabels';
import { useGetBaseInfo } from '@/common/apis/services/config/baseInfo';
import { useSearch as useSearchRequest } from '@/common/apis/services/search/search';
import { Center } from '@/common/types/doctorParams';
import { useSearchRouter } from './useSearchRouter';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchStore } from '../store/search';
import { useFilterSheetPreview } from './useFilterSheetPreview';
import { withRememberedSwitches } from './rememberedSwitches';
import { isInPersonView, toInPersonResults } from '../functions/inPersonView';
import { AreaInfo, isAreaInfo } from '../functions/areaPages';

type Filter = {
  items: {
    count?: number;
    title: string;
    value: string;
    /** DR-43: the neighbourhood group's items are page paths (plain `<a href>`), not query values. */
    href?: string;
  }[];
  name: string;
  title: string;
  type: 'radio' | 'switch' | 'slider_with_count';
  /** preview only: a switch the API left out of this answer (no doctor matches it now); shown greyed, cannot be chosen */
  disabled?: boolean;
  /** DR-43: only on the neighbourhood group of an area page — the parent listing with the same query. */
  reset_href?: string;
};

export type Category = {
  title: string;
  sub_categories?: Category[];
  value: string;
  url: string;
  count?: number;
};

type Search = {
  pagination: {
    limit: number;
    page: number;
  };
  result: Result[];
  total: number;
  is_landing: boolean;
  query_id: string;
  semantic_search?: any;
};

export type Result = {
  _id: string;
  id: string;
  position: number;
  count: string;
  badges: Badge[];
  display_address: string;
  display_expertise: string;
  experience: number;
  image: string;
  prefix: string;
  is_bulk: boolean;
  rates_count: number;
  satisfaction: number;
  title: string;
  type: 'doctor' | 'center';
  url: string;
  view: string;
  price: string;
  server_id: number;
  centers: Center[];
  actions: {
    title: string;
    top_title: string;
    outline: boolean;
    url: string;
  }[];
};

export type Badge = {
  icon: `${'star' | 'smile' | 'clock'}-icon`;
  title: string;
  type: 'info' | 'success';
  description?: string;
};

// DR-07 (ghane docs/dev-requests/dr-07-online-visit-suggestion-to-backend.md §13): backend-computed
// sibling key next to `search` — absent entirely when there is no suggestion (Q-1/Q-3/M-5). `banner`
// and `card` are shaped exactly like `search.result[]` items (SearchV1Resource::shapePromotedOnlineVisit).
/**
 * One list: the search's own query (its route and parameters) without `page`, the open-sheet marker and empty values.
 * Page 2 of a search («نمایش نتایج بیشتر») is the same list as its page 1. Built from the query, not the address: the app
 * home's embedded search has no `?` in its address, and «نمایش نتایج بیشتر» drops a parameter that was empty on page 1.
 */
export const searchListKey = (query: Record<string, unknown>): string =>
  Object.entries(query)
    .filter(([key, value]) => key !== 'page' && key !== 'sheets' && value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && value.length === 0))
    .map(([key, value]) => `${key}=${Array.isArray(value) ? value.join('/') : String(value)}`)
    .sort()
    .join('&');

export type PromotedOnlineVisit = {
  banner: Result;
  card?: Result;
  display_index: number;
  is_promoted: boolean;
};

type SeoInfo = {
  title: string;
  heading: string;
  description: string;
  seo_box: string;
  canonical_link: string;
  jsonld: {}[];
  breadcrumbs: {
    text: string;
    href: string;
  }[];
};

type Footers = {
  title: string;
  items: {
    name: string;
    url: string;
  }[];
}[];

// `enabled: false`: no client request at all (the page is showing the server-side error state).
export const useSearch = ({ enabled = true }: { enabled?: boolean } = {}) => {
  const {
    query: { params, ...query },
    asPath,
  } = useSearchRouter();
  const geoLocation = useSearchStore(state => state.geoLocation);
  // visit-price preview (opt-in only): «ارزان‌ترین ویزیت حضوری» is sorted here on the page; the search API
  // never sees this sort value (it gets its default order).
  const pricePreviewOn = useClientFlag();
  const vfRankToken = useVfRankToken();
  const vfRollout = useVfRollout(params, query as Record<string, any>);
  const vfServerActive = Boolean(vfRankToken) || vfRollout.arm === 'treatment';
  const viewerIns = useViewerIns();
  const previewSort = !vfServerActive && (query as Record<string, unknown>).sortBy === PREVIEW_SORT;
  const { sortBy: _previewSortBy, ...queryWithoutPreviewSort } = query as Record<string, unknown>;
  const apiQuery = previewSort ? queryWithoutPreviewSort : query;
  const vfBasicParam = viewerIns?.base === 'mosalah' ? 'armed_forces' : viewerIns?.base ?? 'none';
  const vfSuppParam = viewerIns?.supp ?? 'none';
  const vfAgeNum = resolvePersonAge(viewerIns);
  const vfAgeParam = String(vfAgeNum);

  const baseInfo = useGetBaseInfo({ table: ['city', 'province'] });
  const searchRequest = useSearchRequest(
    {
      route: (params as string[])?.join('/') ?? '',
      query: {
        ...apiQuery,
        ...(vfRankToken
          ? {
              vf_rank: vfRankToken,
              ins_basic: vfBasicParam,
              ins_supp: vfSuppParam,
              age: vfAgeParam,
            }
          : vfRollout.arm === 'treatment'
            ? {
                vf_exp: '1',
                ins_basic: vfBasicParam,
                ins_supp: vfSuppParam,
                age: vfAgeParam,
                ps: buildProfileCacheKey(vfBasicParam, vfSuppParam, vfAgeNum),
              }
            : {}),
        ...(geoLocation && {
          ...geoLocation,
        }),
      },
    },
    { enabled },
  );

  const {
    search = { result: [], is_landing: false, pagination: { limit: 20, page: 1 }, total: 0, query_id: '' },
    filters = [],
    categories = [],
    order_items: orderItems = {},
    selected_filters: selectedFilters = {},
    seo_info: seoInfo = undefined,
    footers = undefined,
    promoted_online_visit: promotedOnlineVisit = undefined,
    area: rawArea = undefined,
    area_related: areaRelated = undefined,
  }: {
    search: Search | undefined;
    filters: Filter[];
    categories: Category[];
    order_items: Record<string, string | string[]>;
    selected_filters: Record<string, string | string[]>;
    seo_info: SeoInfo | undefined;
    footers: Footers | undefined;
    promoted_online_visit?: PromotedOnlineVisit;
    area?: AreaInfo;
    area_related?: unknown;
  } = useMemo(() => {
    return searchRequest.data ?? {};
  }, [searchRequest.data]);

  // DR-07 §13 condition 2: derived synchronously from the same `searchRequest.data` object that
  // `search` above comes from (plain useMemo, no useState/useEffect of its own) — so it lands in the
  // exact same render as `search`/`result` and never lags a tick behind them. `banner`/`card` are
  // mapped onto the old `.search.result[0]`/`.search.result[1]` positions so the untouched Plasmic
  // markup (which still reads `searchConsultResponse.search.result[...]`) keeps rendering byte-identical
  // output. `is_promoted` is stamped onto the card item itself so the generic result-card repeater can
  // branch its click analytics off `currentItem.is_promoted` without any new prop plumbing.
  // «نوبت حضوری» filter: search-service already leaves out the promoted card and the online-visit
  // button; the front-end only clears the price line it builds itself (functions/inPersonView.ts).
  const inPersonView = isInPersonView(query.turn_type);

  // The promoted online visit (the card on top of the list and its banner) comes with page 1 only. «نمایش نتایج بیشتر»
  // appends page 2 to the same list, and dropping the card then pulled the whole list and the SEO box under it ~250px up
  // under the visitor (RUM `shift_node` 2026-11-24: the largest layout-shift source on /s/*, 1–5s after the tap). The same
  // search at a later page keeps page 1's card.
  const listKey = searchListKey({ params, ...query });
  const pageOne = useRef<{ key: string; promoted: PromotedOnlineVisit | undefined } | null>(null);
  const shownPage = Number(search?.pagination?.page ?? 1);
  if (shownPage <= 1 && searchRequest.data && !searchRequest.isPreviousData) {
    // page 1 of this search, its own data (not the previous search's, kept while loading)
    if (pageOne.current?.key !== listKey || pageOne.current.promoted !== promotedOnlineVisit) pageOne.current = { key: listKey, promoted: promotedOnlineVisit };
  }
  const shownPromoted =
    shownPage > 1 && !promotedOnlineVisit && pageOne.current?.key === listKey ? pageOne.current.promoted : promotedOnlineVisit;

  const searchConsultResponseData = useMemo(() => {
    if (!shownPromoted) return {};
    const items = [
      shownPromoted.banner,
      shownPromoted.card ? { ...shownPromoted.card, is_promoted: shownPromoted.is_promoted } : undefined,
    ].filter(Boolean);
    return {
      search: { result: items },
      display_index: shownPromoted.display_index,
    };
  }, [shownPromoted]);

  const [result, setResult] = useState(search?.result ?? []);
  const [isLoading, setIsLoading] = useState(searchRequest.isLoading);

  // A new URL means new results are coming. This used to be an effect only, so the first commit for the
  // new path still rendered the PREVIOUS list (a whole extra render of every card — about half of the
  // page's render work on a mid-range phone, docs/performance.md §۳.۱۴) and only then flipped to
  // "loading + empty". Adjusting state while rendering (React's documented pattern) makes that first
  // commit already show loading + empty. The commits after it — and so every effect that depends on
  // `result`/`isLoading` — are the same as before, so analytics events do not change.
  const [seenPath, setSeenPath] = useState(asPath);
  if (seenPath !== asPath) {
    setSeenPath(asPath);
    setIsLoading(true);
    if (!query.page) setResult([]);
  }

  useEffect(() => {
    setIsLoading(true);
    if (!query.page) {
      // Already emptied while rendering; keep the identity so this does not schedule another render.
      setResult(prev => (prev.length === 0 ? prev : []));
    }
  }, [asPath]);

  // Also re-run on asPath: a URL change always starts loading (above), but a URL whose query is
  // already cached (keep-alive search shown again at `/s/?` vs `/s`, Back to a cached search) hands
  // back the *same* data object — keyed on [search] alone, loading never ended.
  // A page > 1 is appended only once per data object, so a re-run can't duplicate it.
  const appliedSearch = useRef<Search | null>(null);
  useEffect(() => {
    if (!searchRequest.isSuccess || searchRequest.isPreviousData) return;
    setIsLoading(false);
    const alreadyApplied = appliedSearch.current === search;
    appliedSearch.current = search;
    if (search?.result.length === 0) {
      return setResult([]);
    }
    if (search?.pagination?.page > 1) {
      if (!alreadyApplied) setResult(prev => [...prev, ...search.result]);
    } else {
      setResult([...search.result]);
    }
  }, [search, asPath, searchRequest.isSuccess, searchRequest.isPreviousData]);

  const isLanding = useMemo(
    () => (!isLoading ? search.is_landing : params?.length === 1 && query.text === undefined),
    [params, query, search.is_landing, isLoading],
  );

  const selectedCategory = useMemo(() => categories?.find(item => item.value === selectedFilters?.category), [selectedFilters]);

  const selectedSubCategory = useMemo(
    () =>
      selectedCategory?.sub_categories?.find(
        item => item.value === `exp-${(selectedFilters?.sub_category as string)?.replace('exp-', '')}`,
      ) ?? undefined,
    [selectedFilters],
  );

  const searchCity = useMemo(
    () => baseInfo.data?.data?.result?.city?.find((item: any) => item.en_slug === selectedFilters.city),
    [baseInfo.data, selectedFilters.city],
  );

  // DR-43: only a well-formed `area` makes this an area page; anything else is the page of today.
  const area = isAreaInfo(rawArea) ? rawArea : undefined;

  const isConsult = useMemo(() => query.turn_type === 'consult', [query.turn_type]);

  const baseShownResult = useMemo(() => {
    if (vfServerActive) setVfServerPricesFromSearch(result);
    return inPersonView ? toInPersonResults(result) : result;
  }, [result, inPersonView, vfServerActive]);
  const shownResult = useMemo(
    () => (!vfServerActive && pricePreviewOn && previewSort ? sortByInPersonPrice(baseShownResult, viewerIns) : baseShownResult),
    [baseShownResult, vfServerActive, pricePreviewOn, previewSort, viewerIns],
  );
  const shownOrderItems = useMemo(
    () => (vfServerActive ? sortLabels(orderItems) : previewOrderItems(sortLabels(orderItems), pricePreviewOn)),
    [orderItems, vfServerActive, pricePreviewOn],
  );

  // preview only (?filter_sheet_navid=1): after a city / specialty change the old answer stays on screen until the new one arrives
  // (keepPreviousData) — its neighbourhoods belong to the OLD city, so they are not shown meanwhile.
  // Only then: for a filter chosen in the SAME city and specialty the neighbourhoods are still right, and dropping «محله» for the
  // second the answer takes made the chips row shrink and slide away from the chip that was just chosen (owner 2026-11-16).
  const filterSheetPreview = useFilterSheetPreview();
  const place = ((params as string[]) ?? []).slice(0, 2).join('/');
  const answeredPlace = useRef(place);
  useEffect(() => {
    if (!searchRequest.isPreviousData) answeredPlace.current = place;
  }, [searchRequest.isPreviousData, place]);
  const shownFilters = useMemo(() => {
    if (!filterSheetPreview) return filters;
    const stale = searchRequest.isPreviousData;
    // a switch the API dropped because nothing matches it right now keeps its place, greyed (see rememberedSwitches.ts)
    const key = `${selectedFilters?.city ?? ''}|${selectedFilters?.category ?? ''}|${selectedFilters?.sub_category ?? ''}`;
    const list = withRememberedSwitches(key, filters, !stale);
    return stale && answeredPlace.current !== place ? list.filter(f => f.name !== 'area') : list;
  }, [filterSheetPreview, searchRequest.isPreviousData, filters, selectedFilters, place]);

  return {
    isLanding,
    isLoading,
    result: shownResult,
    isSuccess: searchRequest.isSuccess,
    isError: searchRequest.isError,
    error: searchRequest.error,
    refetch: searchRequest.refetch,
    total: search?.total,
    pagination: search?.pagination,
    filters: shownFilters,
    categories,
    selectedFilters,
    orderItems: shownOrderItems,
    footers,
    seoInfo,
    area,
    areaRelated,
    selectedCategory,
    selectedSubCategory,
    searchCity,
    isConsult,
    isInPersonView: inPersonView,
    search,
    responseData: searchRequest?.data ?? {},
    searchConsultResponseData,
  };
};
