import { PREVIEW_SORT } from '@/modules/visitPricePreview/visitPricePreview';
import {
  CardExperimentPrePaint,
  CardSsrContext,
  cardArmTag,
  cardRingTag,
  currentCardArm,
  currentCardView,
  trackCardArmError,
  trackCardArmView,
} from '@/modules/search/components/productCard/doctorCardV2/cardExperimentClient';
import {
  CARD_EXP_HOSTS,
  cardFixed,
  FACTOR_MODAL_SLUGS,
  isPhoneUserAgent,
  noteCardUser,
  searchKeyOf,
} from '@/modules/search/components/productCard/doctorCardV2/experiment';
import { cardSsrFor } from '@/modules/search/components/productCard/doctorCardV2/ssr';
import { gbAnonGlobal, gbCardArm, isAppWebViewUserAgent } from '@/modules/search/components/productCard/doctorCardV2/gbArm';
import {
  FILTER_ROLLOUT_FEATURE,
  ALL_PHONES_ARM,
  FilterArmContext,
  filterArmTag,
  isFilterRolloutForAll,
  isFilterRolloutStopped,
  keepFilterArm,
  setCurrentFilterArm,
  stopFilterArm,
  trackFilter,
  trackResultTap,
  type FilterArmInfo,
} from '@/modules/search/hooks/filterRollout';
import { gbFilterArm } from '@/modules/search/hooks/filterRolloutServer';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { useStat } from '@/common/apis/services/search/stat';
import { search as searchApi } from '@/common/apis/services/search/search';
import Skeleton from '@/common/components/atom/skeleton/skeleton';
import Text from '@/common/components/atom/text';
import { LayoutWithHeaderAndFooter } from '@/common/components/layouts/layoutWithHeaderAndFooter';
import Seo from '@/common/components/layouts/seo';
import { withCSR } from '@/common/hoc/withCsr';
import { isAppHydrated } from '@/common/hooks/useProgressiveMount';
import { withServerUtils } from '@/common/hoc/withServerUtils';
import useCustomize, { ThemeConfig } from '@/common/hooks/useCustomize';
import useResponsive from '@/common/hooks/useResponsive';
import { splunkInstance } from '@/common/services/splunk';

import { removeHtmlTagInString } from '@/common/utils/removeHtmlTagInString';
import { hasDoctorIdentity } from '@/common/utils/doctorIdentity';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import MobileToolbar from '@/modules/search/components/filters/mobileToolbar';
import MobileRowFilter from '@/modules/search/components/filters/rowFilter';
import UnknownCity from '@/modules/search/components/unknownCity';
import { useSearch } from '@/modules/search/hooks/useSearch';
import { useSearchRouting } from '@/modules/search/hooks/useSearchRouting';
import { useSearchStore } from '@/modules/search/store/search';
import Filter from '@/modules/search/view/filter';
import { Result } from '@/modules/search/view/result';
import SearchSeoBox from '@/modules/search/view/seoBox';
import AreaLinks from '@/modules/search/view/areaLinks';
import AreaNotFound from '@/modules/search/view/areaNotFound';
import { areaRobots, listingPageJsonLds } from '@/modules/search/functions/areaPages';
import { areaNotFoundFor } from '@/modules/search/functions/areaNotFound';
import { listingCanonicalUrl } from '@/modules/search/functions/listingCanonical';
import Suggestion from '@/modules/search/view/suggestion';
import { preloadSearchBox } from '@/modules/search/view/suggestion/suggestion';
import { loadResultsCode } from '@/modules/search/functions/resultsCode';
import { useShowPlasmicSuggestion } from '@/modules/search/hooks/useShowPlasmicSuggestion';
import buildListingSeoExperiment from '@/modules/search/functions/buildListingSeoExperiment';
import { useFeatureValue, useFeatureIsOn, GrowthBook } from '@growthbook/growthbook-react';
import { addCommas } from '@persian-tools/persian-tools';
import { QueryClient, dehydrate } from '@tanstack/react-query';
import axios from 'axios';
import { GetServerSideProps, GetServerSidePropsContext, NextApiRequest } from 'next';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { ReactElement, useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { growthbook } from '../_app';
import { Fragment } from '@/common/fragment';
import { useFilterChange } from '@/modules/search/hooks/useFilterChange';
import classNames from '@/common/utils/classNames';
import getConfig from 'next/config';
import { allIranRedirect, emptyTextSegmentRedirect } from '@/modules/search/functions/allIranRedirect';
const Sort = dynamic(() => import('@/modules/search/components/filters/sort'), {
  loading: () => <Skeleton w="100%" h="3rem" />,
  ssr: false,
});
const { publicRuntimeConfig, serverRuntimeConfig } = getConfig();
import SearchGlobalContextsProvider from '../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider';
import { isResultClick, markSearchResultClick } from '@/modules/chat/yara/symptomInvite';
// Yara is offered only under symptom searches (owner 2026-09-27); client-only.
const YaraSymptomInvite = dynamic(() => import('@/modules/chat/yara/yaraSymptomInvite'), { ssr: false });
// DR-56 v0: browser-only on purpose — the CDN shares the HTML of /s/*, so the arm cannot be in it.
import { LandingV0Slot, listHiddenByLanding } from '@/modules/search/components/landingV0/landingSlot';
import { isNationalTemplate, landingTemplate as landingTemplateOf } from '@/modules/search/components/landingV0/landingVariant';
const LandingV0Top = dynamic<{}>(() => import('@/modules/search/components/landingV0/landingV0').then(m => m.LandingV0Top), { ssr: false });
const LandingV0Bottom = dynamic<{ beforeSeo?: boolean }>(() => import('@/modules/search/components/landingV0/landingV0').then(m => m.LandingV0Bottom), { ssr: false });
import { useSearchAutoRetry } from '@/modules/search/hooks/useSearchAutoRetry';
import {
  applySearchUnavailableStatus,
  isSearchFailed,
  searchErrorProps,
  searchFailureOf,
  shouldAutoRetry,
} from '@/modules/search/functions/searchUnavailableStatus';
import {
  buildSsrLoginCookieHeaders,
  isSsrLoginCookieForwardingEnabled,
  searchForSsr,
} from '@/modules/search/functions/ssrLoginCookies';
import { getServerSideGrowthBookContext } from '@/common/helper/getServerSideGrowthBookContext';
import Loading from '@/common/components/atom/loading';
import { ProfileNavigationPreview } from '@/modules/profile/components/ProfileNavigationPreview';
import { useBookingDwellPrefetch } from '@/modules/profile/hooks/useBookingDwellPrefetch';
import useLockScroll from '@/common/hooks/useLockScroll';
import { useSlowNavigationOverlay } from '@/common/hooks/useSlowNavigationOverlay';
import { useKeepAliveShown } from '@/common/hooks/useKeepAliveShown';
import Button from '@/common/components/atom/button';
import { getHost, HeaderBag } from '@/common/utils/getHost';

// Start loading the lazy parts of the first render as soon as this page's code runs (on a client
// navigation: before its first render), so the search box and the results list render in their
// first commit instead of a painted frame later. Same chunks this page renders anyway.
// docs/performance.md §۳.۲۱
if (typeof window !== 'undefined') {
  preloadSearchBox().catch(() => {});
  loadResultsCode();
}

const Search = ({ host, fragmentComponents, isMainSite, error, listingSeoRoutes, cardSsr, filterArm }: any) => {
  // filter rollout (hooks/filterRollout.ts): the arm the server drew this page in, null for everyone else (nothing changes for them)
  // (kept for the visit: a navigation inside the app gets no server props — hooks/filterRollout.ts keepFilterArm)
  // …and dropped at once when the rollout is switched off in GrowthBook, also on a page the CDN kept (isFilterRolloutStopped).
  // Decided only after hydration, so the first paint always matches the server's HTML.
  useFeatureIsOn(FILTER_ROLLOUT_FEATURE); // re-render when the browser's GrowthBook features change (autoRefresh)
  // A page reached by a navigation inside the app has no server HTML to match: decide in its very first render, so a
  // logged-in phone visitor never sees today's filters swap for the new ones (that swap was a layout shift, 20 Nov).
  const [filterGbChecked, setFilterGbChecked] = useState(() => typeof window !== 'undefined' && isAppHydrated());
  useEffect(() => setFilterGbChecked(true), []);
  const filterRolloutStopped = filterGbChecked && growthbook.ready && isFilterRolloutStopped(growthbook.getFeatures?.() as any);
  // on for everyone (100%): a phone browser (logged in or not) the server did not draw takes the new filters itself
  // (hooks/filterRollout.ts; owner 2026-11-20: «فقط کاربرهای لاگین‌شده و ۱۰۰ درصد»)
  const filterUser = useUserInfoStore(state => state.info);
  const filterForAllPhones =
    filterGbChecked &&
    // every phone visitor, logged in or not (owner 2026-11-21: «هرکه لاگین هست و هرکه لاگین نیست»); a known doctor stays out
    !(filterUser?.id && hasDoctorIdentity(filterUser)) &&
    !!growthbook.ready &&
    isFilterRolloutForAll(growthbook.getFeatures?.() as any) &&
    CARD_EXP_HOSTS.includes(window.location.host) &&
    isPhoneUserAgent(navigator.userAgent) &&
    !isAppWebViewUserAgent(navigator.userAgent);
  // a visitor in a card arm keeps their filter arm (owner 2026-11-16: the two rollouts run together, see getServerSideProps)
  const filterArmInfo: FilterArmInfo | null = useMemo(
    () =>
      filterRolloutStopped
        ? stopFilterArm()
        : keepFilterArm(filterArm?.arm ? filterArm : filterForAllPhones ? ALL_PHONES_ARM : null),
    [filterRolloutStopped, filterForAllPhones, filterArm?.arm, filterArm?.device],
  );
  setCurrentFilterArm(filterArmInfo);
  const filterGbReady = filterGbChecked && !!growthbook.ready;
  useEffect(() => {
    // counted once the browser's GrowthBook has confirmed the rollout is still on (a page the CDN kept after a stop is not)
    if (!filterArmInfo || !filterGbReady) return;
    // the card arm of this visitor, when the browser knows it by now (else join on search_card_experiment by terminal_id)
    let cardArm: string | null = null;
    try {
      cardArm = cardArmTag();
    } catch {
      cardArm = null;
    }
    trackFilter('filter_exposure', { ...(cardArm && { doctor_card_arm: cardArm }), arm_source: filterArm?.arm ? 'server' : 'browser' });
    // page errors of a visitor in an arm (at most 3 per page view): a broken page in one arm shows up within minutes
    let sent = 0;
    const onError = (e: ErrorEvent) => {
      if (sent >= 3) return;
      sent += 1;
      trackFilter('page_error', { message: String(e?.message ?? '').slice(0, 160), source: String(e?.filename ?? '').slice(-80) });
    };
    window.addEventListener('error', onError);
    // CTR / CTA of the results, tagged «after a filter or not» (capture: runs before the card navigates away)
    const onTap = (e: MouseEvent) => trackResultTap(e.target);
    document.addEventListener('click', onTap, true);
    return () => {
      window.removeEventListener('error', onError);
      document.removeEventListener('click', onTap, true);
    };
  }, [filterArmInfo?.arm, filterGbReady]);
  const { isMobile } = useResponsive();
  const userInfo = useUserInfoStore(state => state.info);
  const userPending = useUserInfoStore(state => state.pending);
  // the card rollout keeps a GrowthBook arm for the visit bound to this user (doctorCardV2/experiment.ts, dcard_gb)
  noteCardUser(userInfo?.id, userInfo?.id ? hasDoctorIdentity(userInfo) : undefined);
  const shouldUseSearchViewEventRoutesList = useFeatureValue<{ routes: Array<string | null> }>('search:use-front-end-search-view-event', {
    routes: [],
  });
  // City × specialty SEO experiment: only routes listed in this flag are treated (empty = off everywhere).
  const listingSeoExperiment = useFeatureValue<{ routes: Array<string | null> }>('search:listing-seo-experiment', { routes: [] });

  const {
    asPath,
    query: { params, lat, lon, ...queries },
  } = useRouter();
  const yaraSearchText = typeof queries.text === 'string' ? queries.text.trim() : '';

  const { handleChange, filters } = useFilterChange();
  const {
    isLanding,
    isLoading,
    total,
    seoInfo,
    selectedFilters,
    result,
    search,
    orderItems,
    selectedCategory,
    isConsult,
    isInPersonView,
    responseData,
    area,
  } = useSearch({ enabled: !error });
  // DR-56: the landings of the new-landing arm, the city ones and, since v1.9, all Iran (`/s/` is a list in the API).
  // From this page's own search state: a second useSearch() here would ask again with the error state's search off.
  const landingTemplate = landingTemplateOf({
    params,
    query: { ...queries, ...(lat !== undefined && { lat }), ...(lon !== undefined && { lon }) },
    isLanding,
  });
  const generalLanding = landingTemplate === 'general_ir';
  const setUserSearchValue = useSearchStore(state => state.setUserSearchValue);
  const setGeoLocation = useSearchStore(state => state.setGeoLocation);
  const geoLocation = useSearchStore(state => state.geoLocation);
  const city = useSearchStore(state => state.city);
  const { changeRoute } = useSearchRouting();
  // A pause on a doctor's card starts that profile's booking card requests (docs/performance.md §۳.۱۸).
  const resultsRowRef = useRef<HTMLDivElement>(null);
  // Measured card rollout (doctorCardV2/experiment.ts): one `card_exp_view` per search shown to a visitor in an arm,
  // and that visitor's script errors on this page, so a broken page in one arm shows up in the numbers.
  const lastCardArmView = useRef('');
  useEffect(() => {
    if (isLoading) return;
    const { arm, held } = currentCardView();
    if (!arm) return;
    // one per search: more results (`?page=N`) and an opened sheet (`?sheets=`) are the same view
    // keyed on the search, not query_id: «more results» (?page=N) gets a new query_id but is the same view
    const key = searchKeyOf(window.location.pathname, window.location.search);
    if (lastCardArmView.current === key) return;
    lastCardArmView.current = key;
    trackCardArmView(arm, {
      held,
      query_id: search?.query_id ?? null,
      result_count: result?.length ?? 0,
      pathname: window.location.pathname,
      turn_type: typeof queries?.turn_type === 'string' ? queries.turn_type : null,
      user_type: hasDoctorIdentity(userInfo) ? 'doctor' : 'normal-user',
      user_id: userInfo?.id ?? null,
      landing_hides_list: listHiddenByLanding(resultsRowRef.current, isNationalTemplate(landingTemplate)),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, search?.query_id, asPath]);
  useEffect(() => {
    const arm = currentCardArm();
    if (!arm) return;
    const onError = (e: ErrorEvent) => trackCardArmError(arm, { where: 'window_error', message: String(e.message ?? '').slice(0, 300), source: String(e.filename ?? '').slice(0, 200) });
    const onRejection = (e: PromiseRejectionEvent) =>
      trackCardArmError(arm, { where: 'unhandled_rejection', message: String((e.reason as Error)?.message ?? e.reason ?? '').slice(0, 300) });
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);
  useBookingDwellPrefetch(resultsRowRef, isMobile && !error, asPath);
  const stat = useStat();
  const customize = useCustomize(state => state.customize);
  const showDesktopFiltersRow = useFeatureIsOn('search::desktop-filters-row');
  const showPlasmicSort = useFeatureIsOn('search_plasmic_sort');
  const showPlasmicConsultBanner = useFeatureIsOn('search_plasmic_consult_banner');
  const showPlasmicResult = useFeatureIsOn('search_plasmic_result');
  const showPlasmicSuggestion = useShowPlasmicSuggestion();


  useEffect(() => {
    if (typeof queries?.text === 'string') setUserSearchValue(queries.text);
    else setUserSearchValue('');
    if (lat && lon) setGeoLocation({ lat: +lat, lon: +lon });
  }, [queries?.text, lat, lon]);

  useEffect(() => {
    if ((params as string[])?.length === 1 && (params as string[])?.[0] === 'ir') {
      changeRoute({ params: { city: '' }, replace: true });
    }

    // an area page keeps its own URL: the city redirect below would rebuild it as the city page
    if (!isLoading && !area && !selectedFilters.city && city.en_slug !== 'ir') {
      changeRoute({ params: { city: city?.en_slug }, query: { lat: null, lon: null }, replace: true });
    }
  }, [params, city, isLoading, area]);

  // ctr-false-drop-after-dr07 (ghane docs/bug-tickets): on SSR-hydrated loads this effect fires
  // twice for ONE search — commit 641616a0 changed useSearch's initial isLoading to
  // `searchRequest.isLoading` (false when the query is hydrated), so the mount flush passes the
  // guard and emits once with the initial `result`, then useSearch's own [asPath]/[search] effects
  // replace `result`'s identity ([] → [...search.result]) and re-fire the effect for a second,
  // byte-identical emission with the SAME query_id. It is race-conditional on `growthbook.ready`
  // being true at mount, which is why live traffic inflated ~11-17% (not +100%) and a 2-load
  // browser probe saw single emissions. Dedupe on (query_id + result_count): a genuinely new
  // search always has a fresh query_id, and pagination grows result.length, so both still emit.
  const lastSearchViewEmitKey = useRef<string | null>(null);

  // search_view / search_card_view / stat — must behave exactly as before keep-alive
  // (owner rule: analytics events never change). The body is unchanged; it is a named
  // function only so it can also run when the kept page is shown again (see below).
  const emitSearchView = () => {
    if (growthbook.ready && !userPending && !isLoading) {
      // Check if this is a listing page (e.g., /s/city/doctor/)
      const isListingPage = (params as string[])?.length === 2 && (params as string[])?.[1] === 'doctor';

      if (
        shouldUseSearchViewEventRoutesList.routes?.some(route => !!route && asPath.includes(route)) ||
        shouldUseSearchViewEventRoutesList.routes?.includes('*')
      ) {
        const emitKey = `${search.query_id}:${result.length}`;
        if (lastSearchViewEmitKey.current === emitKey) return;
        lastSearchViewEmitKey.current = emitKey;
        if (!fragmentComponents?.showPlasmicResult || showPlasmicResult) {
          splunkInstance('search').sendEvent({
            group: 'search_metrics',
            type: 'search_view',
            event: {
              filters: selectedFilters,
              result_count: result.length,
              location: city.en_slug,
              ...(geoLocation ?? null),
              city_id: city.id,
              query_id: search.query_id,
              user_id: userInfo?.id ?? null,
              user_type: hasDoctorIdentity(userInfo) ? 'doctor' : 'normal-user',
              ...(cardArmTag() && { doctor_card_arm: cardArmTag() }),
              ...(cardRingTag() && { doctor_card_ring: cardRingTag() }),
              ...(filterArmTag() && { filter_arm: filterArmTag() }),
              ...(!!search?.semantic_search && { semantic_search: search?.semantic_search }),
              ...(responseData?.query_attributes && { query_attributes: responseData.query_attributes }),
              ...(responseData?.personalization && { personalization: responseData.personalization }),
              url: {
                href: window.location.href,
                qurey: { ...queries },
                pathname: window.location.pathname,
                host: window.location.host,
              },
            },
          });
        }

        // Only send search_card_view event if it's NOT a listing page, and not for the old list the new landing
        // (DR-56 v0/preview arm) hides: its cards are not on screen (landingSlot `listHiddenByLanding`)
        if (!isListingPage && !listHiddenByLanding(resultsRowRef.current, isNationalTemplate(landingTemplate))) {
          splunkInstance('search').sendBatchEvent({
            group: 'search_metrics',
            type: 'search_card_view',
            events: result.map(item => ({
              card_data: {
                action: item.actions?.map?.((item: any) =>
                  JSON.stringify({ outline: item.outline, title: item.title, top_title: removeHtmlTagInString(item.top_title) }),
                ),
                _id: item._id,
                position: item.position,
                server_id: item.server_id,
                title: item.title,
                type: item.type,
                url: item.url,
                rates_count: item.rates_count,
                satisfaction: item.satisfaction,
              },
              ...(cardArmTag() && { doctor_card_arm: cardArmTag() }),
              ...(cardRingTag() && { doctor_card_ring: cardRingTag() }),
              filters: selectedFilters,
              result_count: result.length,
              location: city.en_slug,
              ...(geoLocation ?? null),
              city_id: city.id,
              query_id: search.query_id,
              user_id: userInfo?.id ?? null,
              user_type: hasDoctorIdentity(userInfo) ? 'doctor' : 'normal-user',
              url: {
                href: window.location.href,
                qurey: { ...queries },
                pathname: window.location.pathname,
                host: window.location.host,
              },
            })),
          });
        }

        return;
      }
      stat.mutate({
        route: asPath,
        filters: selectedFilters,
        result: result,
        ...(!isLanding && { centerTypeFilterPresence: 1 }),
      });
    }
  };

  useEffect(() => {
    emitSearchView();
    // Same trigger as before; emitSearchView reads this render's values like the old inline body.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, userPending, isLoading, growthbook.ready]);

  // Keep-alive: Back no longer remounts this page, but before keep-alive every Back remounted
  // it — resetting the dedupe ref and emitting search_view / search_card_view / stat again.
  // Reproduce exactly that. docs/performance.md §۳.۵
  useKeepAliveShown(() => {
    lastSearchViewEmitKey.current = null;
    emitSearchView();
  });

  const handleNextPage = useCallback(() => {
    const currentPage = (queries?.page as string) ? (queries?.page as string) : 1;
    changeRoute({
      query: {
        page: +currentPage + 1,
      },
      scroll: false,
    });
  }, [queries?.page, changeRoute]);

  const memoizedFilters = useMemo(() => filters, [filters.sortBy, filters.freeturn]);

  const handleChangeMemoized = useCallback(
    (key: string, value: any) => {
      handleChange(key, value);
    },
    [handleChange],
  );

  const experimentSeo = useMemo(
    () =>
      buildListingSeoExperiment({
        asPath,
        // SSR reads the list from getServerSideProps: the client GrowthBook singleton is not loaded
        // on the server, so the hook alone only changed the head after hydration (invisible to crawlers).
        // an area page is never part of the DR-41 experiment (its own title, canonical and robots come from DR-43)
        routes: area ? [] : listingSeoRoutes ?? listingSeoExperiment?.routes ?? [],
        crumbs: (seoInfo as any)?.jsonld,
        total,
        result: result as any,
      }),
    [asPath, area, listingSeoRoutes, listingSeoExperiment, seoInfo, total, result],
  );

  // DR-43: an area page also carries the ItemList of its first doctors (valid Physician items, the card's own rating).
  const pageJsonLds = useMemo(
    () => listingPageJsonLds({ jsonld: (seoInfo as any)?.jsonld, area, asPath, total, result }),
    [area, asPath, seoInfo, total, result],
  );

  // One automatic full reload for a failed search (see the hook); the Retry button stays for the rest.
  useSearchAutoRetry(!!error?.autoRetry);

  if (error) {
    return (
      <div className="flex flex-col justify-center items-center min-h-[60vh] space-y-4 p-5">
        <Text fontSize="lg" fontWeight="bold" className="text-center">
          {error.message || 'خطا در دریافت نتایج جستجو'}
        </Text>
        <Button onClick={() => window.location.reload()}>تلاش مجدد</Button>
      </div>
    );
  }

  return (
    // a page the server drew in a card-rollout arm only (doctorCardV2/ssr.ts); null for everyone else
    <CardSsrContext.Provider value={cardSsr ?? null}>
      <FilterArmContext.Provider value={filterArmInfo}>
      <Fragment name="LocationSelectionScript" />
      {experimentSeo ? (
        <Seo
          {...seoInfo}
          title={experimentSeo.title}
          description={experimentSeo.description}
          canonicalUrl={listingCanonicalUrl({ asPath, apiCanonical: seoInfo?.canonical_link })}
          jsonlds={experimentSeo.jsonlds}
          host={host}
        />
      ) : (
        <Seo
          {...seoInfo}
          canonicalUrl={listingCanonicalUrl({ asPath, area, apiCanonical: seoInfo?.canonical_link })}
          robots={areaRobots(area, asPath)}
          jsonlds={pageJsonLds}
          host={host}
        />
      )}
      <div className={`flex flex-col items-center justify-center bg-white ${isMobile ? 'sticky top-0 z-20' : ''}`}>
        {/* Remount only when the text or the city changes — the box reads its text as a default value at mount.
            Keyed on the whole path it was rebuilt (a full Plasmic mount, ~0.8s at CPU x4) on every filter,
            category and page change (docs/performance.md §۳.۱۴). */}
        <Suggestion
          showPlasmicSuggestion={showPlasmicSuggestion}
          key={`${typeof queries.text === 'string' ? queries.text : ''}|${city?.id}`}
          overlay
        />
        {/* All Iran in the new-landing arm: the landing is the page, the list's filter bar is hidden with the list. */}
        <div className="contents" data-dr56-hide={generalLanding && !isLoading ? '' : undefined}>
          {showDesktopFiltersRow ? <MobileToolbar /> : <MobileRowFilter />}
        </div>
      </div>
      <div className="container flex flex-col px-3 pt-2 pb-3 md:!pt-5 mx-auto space-y-2 md:p-0 md:space-y-3">
        {/* before the results in the HTML: decides the card arm before the first paint (no flash of today's card) */}
        <div hidden>
          <CardExperimentPrePaint />
        </div>
        {landingTemplate && (
          <LandingV0Slot>
            <LandingV0Top />
          </LandingV0Slot>
        )}
        {/* A click on a card, button or link in the results — either renderer —
            means the patient is acting on plain search, so the Yara offer must not
            appear. Captured on the row itself (a wrapper would break `space-s-5`);
            the filter column opts out with `data-yara-ignore`. */}
        {/* On a city landing this row is the old full-width specialty list (+ the consult banner); the DR-56 arm
            shows its own specialty box instead, so the pre-paint CSS of LandingV0Slot hides it there only. */}
        <div
          ref={resultsRowRef}
          data-dr56-hide={landingTemplate && !isLoading ? '' : undefined}
          className={classNames('flex flex-col md:space-y-0 md:flex-row md:space-s-5')}
          onClickCapture={e => {
            if (isResultClick(e.target)) markSearchResultClick(yaraSearchText);
          }}
        >
          {!isLanding && <Filter isLoading={isLoading} />}
          {fragmentComponents?.showPlasmicResult || showPlasmicResult ? (
            <SearchGlobalContextsProvider>
              <Fragment
                name="ResultView"
                props={{
                  isLanding: isLanding,
                  //banner
                  categoryValue: selectedCategory?.value,
                  categoryTitle: selectedCategory?.title,
                  isHideConsultBanner: isConsult || isInPersonView,
                  // sort
                  orderItems: orderItems,
                  selectedSort: memoizedFilters['sortBy'],
                  selectedTurn: memoizedFilters['freeturn'],
                  isLoadingResult: isLoading,
                  onChangeFreeTurn: (value: any) => handleChange('freeturn', value),
                  onChangeSort: (value: any) => handleChange('sortBy', value),
                  totalResult2: addCommas(total),
                  // result
                  searchResultResponse: {
                    ...responseData,
                    search: {
                      ...search,
                      result,
                    },
                  },
                  nextPageTrigger: handleNextPage,
                  imageSrcPrefix: publicRuntimeConfig.CDN_BASE_URL,
                  location: {
                    city_name: city?.en_slug,
                    city_id: city?.id,
                    ...geoLocation,
                  },
                  paginationLoadingStatus: isLoading,
                }}
              />
            </SearchGlobalContextsProvider>
          ) : (
            <div className="flex flex-col w-full">
              {!isLanding && !isMobile && (
                <div className="items-center justify-between hidden mb-3 md:flex">
                  {fragmentComponents?.showPlasmicSort || showPlasmicSort ? (
                    <Fragment
                      name="Sort"
                      props={{
                        orderItems: orderItems,
                        selectedSort: memoizedFilters['sortBy'],
                        selectedTurn: memoizedFilters['freeturn'],
                        total: addCommas(total),
                        isLoading: isLoading,
                        onChangeFreeTurn: (value: any) => handleChange('freeturn', value),
                        onChangeSort: (value: any) => handleChange('sortBy', value),
                      }}
                    />
                  ) : (
                    <>
                      <Sort />
                      {isLoading ? (
                        <Skeleton w="5rem" h="1rem" rounded="full" />
                      ) : (
                        <Text fontSize="sm" fontWeight="semiBold">
                          {addCommas(total)} نتیجه
                        </Text>
                      )}
                    </>
                  )}
                </div>
              )}
              {customize.showConsultServices && (showPlasmicConsultBanner || fragmentComponents?.showPlasmicConsultBanner) && (
                <div className="mb-3 md:hidden">
                  <Fragment
                    name="ConsultBanner"
                    props={{
                      categoryValue: selectedCategory?.value,
                      categoryTitle: selectedCategory?.title,
                      isHide: isConsult || isInPersonView,
                    }}
                  />
                </div>
              )}
              {/* The non-Plasmic consult banner is rendered by Result (same place in the DOM) so it can
                  appear together with the list instead of reshaping above the loading skeleton
                  (docs/performance.md §۳.۲۱). It is server-rendered (DR-08 §۱۸), no reserved min-height. */}
              <Result
                showConsultBanner={customize.showConsultServices && !(showPlasmicConsultBanner || fragmentComponents?.showPlasmicConsultBanner)}
              />
            </div>
          )}
        </div>
        {/* DR-56, Mohammad's design only: the doctor sign-up box above «درباره …», which then sits right over «درباره پذیرش۲۴»
            (owner 2026-11-17). Client-only like the box below: the server HTML is the same for everyone. */}
        {landingTemplate && <LandingV0Bottom beforeSeo />}
        <div>
          <SearchSeoBox />
        </div>
        <AreaLinks />
        {landingTemplate && <LandingV0Bottom />}
      </div>
      <UnknownCity />
      {yaraSearchText && <YaraSymptomInvite text={yaraSearchText} />}
      <ProfileNavigationOverlay />
      <ProfileNavigationPreview />
      </FilterArmContext.Provider>
    </CardSsrContext.Provider>
  );
};

/**
 * Full-screen loader while leaving search for a doctor/center page — only when the navigation
 * is slow (useSlowNavigationOverlay); fast ones show just the top progress bar. On mobile a tap on
 * a doctor shows ProfileNavigationPreview instead (the profile's own first frame), so there the
 * loader is desktop-only for /dr. Owns its own state on
 * purpose: this state used to live at the page root, so every route start/complete
 * re-rendered the entire search tree — and with keep-alive (docs/performance.md §۳.۵) the
 * page stays mounted, so that meant two full re-renders of a hidden page per navigation.
 */
const isProfileUrl = (url: string) => url.startsWith('/dr') || url.startsWith('/center');

/** Mobile taps on a doctor get ProfileNavigationPreview; the loader stays for centers and desktop. */
const overlayForUrl = (url: string) =>
  isProfileUrl(url) && !(url.startsWith('/dr') && typeof window !== 'undefined' && !window.matchMedia?.('(min-width: 1024px)').matches);

const ProfileNavigationOverlay = () => {
  const isPageLoading = useSlowNavigationOverlay(overlayForUrl);

  if (!isPageLoading) return null;
  return (
    <div className="fixed top-0 left-0 w-full h-full bg-white bg-opacity-80 flex justify-center items-center z-50">
      <Loading width={50} />
    </div>
  );
};

Search.getLayout = function getLayout(page: ReactElement) {
  return (
    <LayoutWithHeaderAndFooter {...page.props.config} shouldShowPromoteApp={false}>
      {page}
    </LayoutWithHeaderAndFooter>
  );
};

export const getServerSideProps: GetServerSideProps = withCSR(
  withServerUtils(async (context: GetServerSidePropsContext, themeConfing: ThemeConfig) => {
    const { params, ...rawQuery } = context.query;
    // visit-price preview's page-side sort is never sent to the search API (same as useSearch on the client)
    const { sortBy: _previewSortBy, ...queryWithoutPreviewSort } = rawQuery;
    const query = rawQuery.sortBy === PREVIEW_SORT ? queryWithoutPreviewSort : rawQuery;

    if (params?.length === 1 && (params as string[])?.[0] === 'ir') {
      return { redirect: allIranRedirect(context.query) };
    }
    const emptyTextRedirect = emptyTextSegmentRedirect(context.query);
    if (emptyTextRedirect) {
      return { redirect: emptyTextRedirect };
    }
    let showPlasmicSuggestion: boolean = false;
    let showPlasmicResult: boolean = false;
    let showPlasmicSort: boolean = false;
    let showPlasmicConsultBanner: boolean = false;
    let listingSeoRoutes: Array<string | null> = [];
    // null unless the server's GrowthBook really loaded: a page is never drawn in an arm on a guessed value
    // (the fixed card, cardFixed(): the list is in the code, so the page is drawn with it even when GrowthBook failed to load)
    let factorModalSlugs: unknown = cardFixed() ? [...FACTOR_MODAL_SLUGS] : null;
    // started alongside the search request below (never awaited before it): adds nothing unless slower than the search
    let cardGbArm: ReturnType<typeof gbCardArm> = Promise.resolve(null);
    // whole-platform mode on a logged-out request (doctorCardV2/gbArm.ts `gbAnonGlobal`): null unless that GrowthBook rule is first
    let cardAnon: ReturnType<typeof gbAnonGlobal> = null;
    // filter rollout (hooks/filterRolloutServer.ts): same idea — started alongside the search, null unless GrowthBook has a rule
    let filterGbArm: ReturnType<typeof gbFilterArm> = Promise.resolve(null);

    const host = getHost(context.req.headers as unknown as HeaderBag);
    const path = context.resolvedUrl;
    const url = `https://${host}${path}`;
    const isMainSite = host === 'www.paziresh24.com' || host === 'p24-patient.darkube.app';
    try {
      const growthbookContext = getServerSideGrowthBookContext(context.req as NextApiRequest);
      const growthbook = new GrowthBook(growthbookContext);
      growthbook.setAttributes({ url });
      await growthbook.loadFeatures({ timeout: 500 });
      // Plasmic
      showPlasmicSuggestion = growthbook.isOn('search_plasmic_suggestion');
      showPlasmicResult = growthbook.isOn('search_plasmic_result');
      showPlasmicSort = growthbook.isOn('search_plasmic_sort');
      showPlasmicConsultBanner = growthbook.isOn('search_plasmic_consult_banner');
      listingSeoRoutes =
        growthbook.getFeatureValue<{ routes: Array<string | null> }>('search:listing-seo-experiment', { routes: [] })?.routes ?? [];
      // read for the card rollout only (the card's own GrowthBook value; doctorCardV2/ssr.ts). The fixed card (cardFixed())
      // takes it from the code: no GrowthBook wait, the same list the browser card uses.
      if (!cardFixed() && growthbook.ready) factorModalSlugs = growthbook.getFeatureValue<string[]>('search-online-visit-factor-modal', []);
      // card rollout: the arm GrowthBook gives a logged-in phone visitor (doctorCardV2/gbArm.ts); off in GrowthBook ⇒ null, nothing asked
      filterGbArm = gbFilterArm({
        growthbook,
        host,
        userAgent: context.req.headers['user-agent'],
        cookies: (context.req as { cookies?: Record<string, string | undefined> }).cookies,
        query: rawQuery,
      });
      // the fixed card asks nothing about the visitor (no login lookup, no GrowthBook arm)
      if (Array.isArray(factorModalSlugs) && !cardFixed()) {
        cardAnon = gbAnonGlobal({
          growthbook,
          host,
          cookies: (context.req as { cookies?: Record<string, string | undefined> }).cookies,
          query: rawQuery,
        });
        cardGbArm = gbCardArm({
          growthbook,
          host,
          userAgent: context.req.headers['user-agent'],
          cookies: (context.req as { cookies?: Record<string, string | undefined> }).cookies,
          query: rawQuery,
        });
      }
    } catch (error) {
      console.error(error);
    }

    try {
      const queryClient = new QueryClient();

      const university = themeConfing?.partnerKey;

      // DR-02: with the flag on, a logged-in visitor of www gets their own list in the first paint.
      // ⚠️ Order matters: the HTML of www/s/* is shared by the CDN, so the flag may only be turned on
      // AFTER the CDN rule for /s/* keys on the login cookies — otherwise one visitor's list is served
      // to others. Off (the default) ⇒ null ⇒ the call below is the same anonymous call as before.
      const loginCookieHeaders = buildSsrLoginCookieHeaders({
        enabled: isSsrLoginCookieForwardingEnabled(serverRuntimeConfig?.SEARCH_SSR_FORWARD_LOGIN_COOKIES),
        host: context.req.headers.host,
        brandHost: context.req.headers['x-brand-identity'],
        cookieHeader: context.req.headers.cookie,
      });

      const searchData = await queryClient.fetchQuery(
        [
          ServerStateKeysEnum.Search,
          {
            route: (params as string[])?.join('/') ?? '',
            query: {
              ...query,
              ...(university && { university }),
            },
          },
        ],
        () =>
          searchForSsr(
            {
              route: (params as string[])?.join('/') ?? '',
              query: {
                ...query,
                ...(university && { university }),
              },
            },
            loginCookieHeaders,
          ),
      );

      // No search backend answered (degraded flag, or an error-shaped body): 503 for crawlers/CDN, and an
      // error state for people — never the empty list, which reads as a real "no doctors found".
      if (isSearchFailed(searchData)) {
        applySearchUnavailableStatus(context.res);
        return { props: searchErrorProps() };
      }

      // DR-07 (ghane docs/dev-requests/dr-07-online-visit-suggestion-to-backend.md §13 condition 1):
      // the "should we suggest an online-visit doctor" decision + the second consult search that used
      // to live here are now made entirely server-side (search-service) and arrive as the
      // `promoted_online_visit` sibling key inside `searchData` itself — no second SSR fetch needed.

      // Card rollout (doctorCardV2/ssr.ts): only for a page drawn in an arm (`?dcard_qa=`, or the arm cookie once the CDN
      // keys on it); everyone else's props stay exactly as before (no key added).
      const cardGb = await cardGbArm;
      const cardSsr = await cardSsrFor({
        host,
        query: rawQuery,
        cookies: (context.req as { cookies?: Record<string, string | undefined> }).cookies,
        searchData,
        factorModalSlugs,
        gb: cardGb,
        anon: cardAnon,
      });

      // The filter rollout runs next to the card rollout (owner 2026-11-16): the card rollout now holds ~every logged-in phone
      // visitor, so «never both on one visitor» left the filter rollout with nobody. The two splits are independent (each hashes
      // the user id with its own feature key), so every card arm falls into both filter arms in the same share and the filter
      // comparison stays fair; the card arm is sent with `filter_exposure` so a report can split by it.
      const filterArm = await filterGbArm;
      return {
        props: {
          ...(cardSsr && { cardSsr }),
          ...(filterArm && { filterArm }),
          dehydratedState: dehydrate(queryClient),
          fragmentComponents: {
            showPlasmicSuggestion: isMainSite || showPlasmicSuggestion,
            showPlasmicResult,
            showPlasmicSort,
            showPlasmicConsultBanner,
            url,
          },
          isMainSite,
          listingSeoRoutes,
        },
      };
    } catch (error) {
      console.dir(error);
      const failure = searchFailureOf(error);
      if (axios.isAxiosError(error)) {
        if (failure === 'not-found') {
          // DR-43: a 404 on /s/<city>/<specialty>/<area> is a person at a dead end — say what is true and link to the
          // specialty in the city. Still a real 404 (and noindex); every other 404 stays the default page. «True» is checked:
          // only when the specialty page of that city answers (one cached call, 3 s cap) is the neighbourhood the one missing;
          // an unknown specialty or city stays the default 404 instead of a message about a neighbourhood. The check runs only
          // for a group-specialty area route and once per city + specialty per pod (bots make many of these 404s).
          const areaNotFound = await areaNotFoundFor(params, (city, gexp) =>
            searchApi({ route: `${city}/${gexp}`, query: {}, timeout: 3000 }).then(data => !!data?.search),
          );
          if (areaNotFound) {
            context.res.statusCode = 404;
            return { props: { areaNotFound } };
          }
          return {
            notFound: true,
          };
        }
        if (failure === 'rate-limited') {
          // The page shows a "too many requests" message; without this it went out as a 200 page.
          applySearchUnavailableStatus(context.res);
          return {
            props: {
              error: {
                statusCode: 429,
                message: 'تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً کمی صبر کنید و دوباره تلاش کنید.',
              },
            },
          };
        }
      }
      if (failure === 'unavailable') {
        // Any other upstream failure (4xx/5xx, timeout, network): an error state with 503, not a bare 500.
        applySearchUnavailableStatus(context.res);
        return { props: searchErrorProps(shouldAutoRetry(error)) };
      }
      throw new TypeError(JSON.stringify(error));
    }
  }),
);

// DR-43: the area 404 renders a tiny dead-end page without mounting the search page (no hooks, no extra request).
const SearchPage = (props: any) =>
  props.areaNotFound ? <AreaNotFound {...props.areaNotFound} host={props.host} /> : <Search {...props} />;
SearchPage.getLayout = Search.getLayout;

export default SearchPage;
