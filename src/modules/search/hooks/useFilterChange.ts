import haptic from '@/common/utils/haptics';
import merge from 'lodash/merge';
import { useSearchRouter } from './useSearchRouter';
import { useEffect, useMemo } from 'react';
import { useSearch } from './useSearch';
import { useSearchRouting } from './useSearchRouting';
import { areaResetHref } from '../functions/areaPages';
import { useFilterSheetPreview } from './useFilterSheetPreview';
import { applyOptimistic, getOptimistic, setOptimistic, settleOptimistic, useOptimisticFilters } from './optimisticFilters';

export const useFilterChange = () => {
  const {
    query: { params, ...queries },
    ...router
  } = useSearchRouter();
  const { selectedFilters, filters: backendFilters } = useSearch();
  const { changeRoute } = useSearchRouting();
  // personal preview only (?filter_sheet_navid=1): taps show at once, repeated taps are ignored, the URL stays clean
  const preview = useFilterSheetPreview();
  const optimistic = useOptimisticFilters();

  const realFilters = useMemo(() => merge(queries, selectedFilters), [router.asPath, selectedFilters]);
  const filters = useMemo(() => (preview ? applyOptimistic(realFilters, optimistic) : realFilters), [preview, realFilters, optimistic]);

  useEffect(() => {
    if (preview) settleOptimistic(realFilters);
  }, [preview, realFilters]);

  // DR-43: the neighbourhood is a PATH filter: choosing one is a link (its item's href), leaving it is the group's reset_href
  // (the parent listing with the same query) — not a query key to delete.
  const goTo = (href: string) => {
    haptic('selection');
    router.push(href, undefined, { shallow: true, scroll: true });
  };

  // `area` is merged into `filters` from selected_filters (so the radio shows it checked) but lives in the path, never in the query
  const withoutArea = (q: Record<string, any>) => {
    const { area: _area, ...rest } = q;
    return rest;
  };

  // preview only: `merge` above copies the path's city/specialty into the query; they already are in the path, so keep them out of the URL
  const withoutPathCopies = (q: Record<string, any>) => {
    const slug = params as string[] | undefined;
    const { city, category, ...rest } = q;
    return {
      ...rest,
      ...(city !== undefined && !(Array.isArray(slug) && slug[0] === city) && { city }),
      ...(category !== undefined && !(Array.isArray(slug) && slug[1] === category) && { category }),
    };
  };

  // preview only: let the tap's own result (chip, check, ×) paint first; the heavy part — new URL, new list — starts a moment later
  const later = (fn: () => void) => (preview ? void setTimeout(fn, 40) : fn());

  const removeFilter = (name: string) => {
    if (name === 'area') {
      const reset = areaResetHref(backendFilters);
      if (reset) return goTo(reset);
    }
    if (preview && name !== 'area') {
      // already removed on screen: a second tap must not send a second request
      if (getOptimistic()[name] === null) return;
      setOptimistic(name, null);
    }
    haptic('selection');
    delete queries[name];
    delete queries.page;
    // no reset_href from the API: leaving the area still means dropping the path segment — naming the specialty makes
    // changeRoute build /s/<city>/<specialty>/ (it keeps the area only while city and specialty are untouched)
    const slug = params as string[] | undefined;
    const leaveArea = name === 'area' && Array.isArray(slug) && slug.length === 3 && !!slug[1];
    // (`filters` merged selected_filters — city/category/area, all path parts — into `queries`; none belongs in the new query)
    const { city: _city, category: _category, ...rest } = withoutArea(queries);
    const route = {
      ...(leaveArea && { params: { category: slug[1] } }),
      query: leaveArea ? rest : preview ? withoutPathCopies(withoutArea(queries)) : withoutArea(queries),
      previousQueries: false,
    };
    later(() => changeRoute(route));
  };

  const handleChange = (name: string, value: string | boolean | string[]) => {
    const remove = typeof value === 'boolean' && !value;
    if (preview && name !== 'area' && name !== 'category' && !Array.isArray(value)) {
      const next = remove ? null : String(value);
      // already showing this choice: a repeated tap changes nothing and sends nothing
      if (name in getOptimistic() && getOptimistic()[name] === next) return;
      setOptimistic(name, next);
    }
    haptic('selection');
    delete queries.page;
    let newQueries;
    if (remove) {
      delete queries[name];
      newQueries = {
        ...queries,
      };
    } else {
      newQueries = {
        ...queries,
        [name]: value,
      };
    }
    const route = {
      query: preview ? withoutPathCopies(withoutArea(newQueries)) : withoutArea(newQueries),
      previousQueries: false,
    };
    later(() => changeRoute(route));
  };

  /** Several choices in ONE route change (the «اعمال همه» of the previous choices): one request, one history entry. */
  const applyMany = (entries: { name: string; value: string }[]) => {
    if (!entries.length) return;
    haptic('selection');
    delete queries.page;
    const newQueries: Record<string, any> = { ...queries };
    entries.forEach(({ name, value }) => {
      if (preview) setOptimistic(name, value);
      newQueries[name] = value;
    });
    const route = {
      query: preview ? withoutPathCopies(withoutArea(newQueries)) : withoutArea(newQueries),
      previousQueries: false,
    };
    later(() => changeRoute(route));
  };

  return { handleChange, applyMany, filters, removeFilter, goTo };
};
