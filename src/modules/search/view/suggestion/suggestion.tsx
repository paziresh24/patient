import { useSearchSuggestion } from '@/common/apis/services/search/suggestion';
import useCustomize from '@/common/hooks/useCustomize';
import useLockScroll from '@/common/hooks/useLockScroll';
import useResponsive from '@/common/hooks/useResponsive';
import useVirtualBack from '@/common/hooks/useVirtualBack';
import { getCookie } from 'cookies-next';
import debounce from 'lodash/debounce';
import dynamic from 'next/dynamic';
import { useSearchRouter } from '../../hooks/useSearchRouter';
import { ComponentType, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useClickAway, useDebounce } from 'react-use';
import SearchBar from '../../components/suggestion/searchBar';
import suggestionEvents from '../../functions/suggestionEvents';
import { useSearchRouting } from '../../hooks/useSearchRouting';
import { useSearchStore } from '../../store/search';
import { Section } from '../../types/suggestion';
import classNames from '@/common/utils/classNames';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { Fragment } from '@/common/fragment';
import { preloadable } from '@/common/fragment/preloadable';
import { useSearch } from '../../hooks/useSearch';
import { useSearchHint } from '../../hooks/useSearchHint';
const SuggestionContent = dynamic(() => import('../../components/suggestion/suggestionContent'));
// DR-11: the conversational layer expands *under* the existing search box. Loaded
// lazily and client-only so a search box on a partner/university host (where it is
// never allowed to render) does not even pay for the bytes.
import SearchGlobalContextsProvider from '../../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider';
import { Fragment2, fragmentDataAttributes } from '@/common/fragment/fragment2';
import { FacadeIntent, SearchBoxFacade } from './searchBoxFacade';
import { mergeFacadeIntent, replayFacadeIntent } from './replayFacadeIntent';
// Preloadable so a page can load it before its first render: as a plain dynamic() the box rendered
// nothing in its first commit and appeared a painted frame later, pushing the whole search page down
// ~58px on home → /s/… (docs/performance.md §۳.۲۱). The header also imports this file, so nothing
// here preloads eagerly; the search page calls `preloadSearchBox()`.
const { Component: PlasmicSearchLazy, preload: preloadSearchBox } = preloadable(
  dynamic(() => import('.plasmic/plasmic/paziresh_24_search/PlasmicSearch')),
  () => import('.plasmic/plasmic/paziresh_24_search/PlasmicSearch').then(m => m.default),
);
export { preloadSearchBox };

/** Whether the Plasmic box is in memory, so a new mount renders it in the same commit (tests reset it). */
export const searchBoxModule = { loaded: false };
/** Downloads the Plasmic box once. */
const loadSearchBox = () =>
  preloadSearchBox().then(() => {
    searchBoxModule.loaded = true;
  });

/** PlasmicSearch opens itself on mount when this is set (instant results → back), docs: plasmic-search-spec §5.11. */
const SEARCH_RECOVERY_KEY = 'p24_search_recovery_text';
const hasSearchRecovery = () => {
  try {
    return !!window.sessionStorage.getItem(SEARCH_RECOVERY_KEY);
  } catch {
    return false;
  }
};

interface SuggestionProps {
  overlay?: boolean;
  defaultOpen?: boolean;
  autoFocus?: boolean;
  defaultInputValue?: string;
  setDefaultInputValue?: (value: string) => void;
  showPlasmicSuggestion?: boolean;
  plasmicSearchComponent?: ComponentType<any>;
  className?: string;
  /** `home` = the web home page (hint experiment); `keep` = leave the page's own hint (app home). Anywhere else: «جستجو در پذیرش۲۴». */
  searchHint?: 'home' | 'keep';
  /**
   * Home pages: draw the closed box in plain React and load the Plasmic box on the first intent (pointer,
   * focus, key, or anything that opens the suggestion). docs/performance.md §۳.۲۵
   */
  searchFacade?: boolean;
}

/** Wait (100ms steps) until `ready()` returns something, or give up after `tries` steps. */
export const waitFor = async <T,>(ready: () => T | null | undefined, tries: number) => {
  for (let i = 0; i < tries; i++) {
    const value = ready();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return null;
};

/** The search box in the page now: the one that mounted last (the page may remount it while `?suggest=1` drops). */
const liveBox: { current: HTMLElement | null } = { current: null };

export const Suggestion = (props: SuggestionProps) => {
  const {
    overlay = false,
    defaultOpen = false,
    autoFocus,
    defaultInputValue,
    setDefaultInputValue,
    showPlasmicSuggestion,
    plasmicSearchComponent,
    className,
    searchHint,
    searchFacade,
  } = props;
  const PlasmicSearch = plasmicSearchComponent ?? PlasmicSearchLazy;
  const router = useSearchRouter();
  const { selectedFilters, searchCity } = useSearch();
  const isOpenSuggestion = useSearchStore(state => state.isOpenSuggestion);
  const setIsOpenSuggestion = useSearchStore(state => state.setIsOpenSuggestion);
  const setGeoLocation = useSearchStore(state => state.setGeoLocation);
  const { isMobile } = useResponsive();
  const userSearchValue = useSearchStore(state => state.userSearchValue);
  const setUserSearchValue = useSearchStore(state => state.setUserSearchValue);
  const partnerKey = useCustomize(state => state.customize.partnerKey);
  // A partner (white-label) site keeps its own unbranded hint and stays out of the experiment.
  const hint = useSearchHint({ scope: partnerKey ? 'keep' : (searchHint ?? 'other'), paused: isOpenSuggestion || !!userSearchValue });
  const city = useSearchStore(state => state.city);
  const setCity = useSearchStore(state => state.setCity);
  const { changeRoute } = useSearchRouting();
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState(userSearchValue ?? '');
  useDebounce(
    () => {
      setDebouncedSearchTerm(userSearchValue);
    },
    350,
    [userSearchValue],
  );
  const searchSuggestion = useSearchSuggestion(
    {
      query: debouncedSearchTerm,
      ...(city?.id !== '-1' && { city_id: city?.id }),
    },
    {
      keepPreviousData: true,
    },
  );
  const [isLoading, setIsLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickAway(ref, () => !isMobile && !overlay && handleClose());
  const handleClose = () => {
    setIsOpenSuggestion(false);
    openScroll();
  };
  const { neutralizeBack } = useVirtualBack({
    handleClose,
  });
  const { lockScroll, openScroll } = useLockScroll();

  const openSuggestionContent = () => {
    if (isOpenSuggestion) return;
    if (isMobile || overlay) {
      neutralizeBack();
      lockScroll();
    }
    setIsOpenSuggestion(true);
    suggestionEvents.open({
      cityName: city.name,
    });
  };

  const clickBackButton = () => {
    handleClose();
    setUserSearchValue('');
  };

  useEffect(() => {
    if (!router.pathname.startsWith('/s') && router.pathname !== '/apphome') return;
    const text = typeof router.query.text === 'string' ? router.query.text : '';
    if (text !== userSearchValue) setUserSearchValue(text);
  }, [router.pathname, router.query.text]);

  // `?suggest=1` (the home-screen search widget): drop the parameter (so Back and a reload do not open them again),
  // then open the suggestions ready to type. Open only once the parameter has left the address: the search page closes
  // the sheet on every route change (routeChangeStart, the virtual back), which shut it right after it opened.
  // The Plasmic box keeps its open state to itself (a private `isFocus`, read from the prop only when it mounts) and
  // opens on a tap on its input, so the store alone never opened it (owner 2026-11-20): tap it the same way here.
  // Not tied to the replace promise or to this component staying mounted: on a slow phone the promise came ~17s after
  // the address changed, and once the open never came at all (the app on the emulator, 2026-11-20).
  const setPlasmicBox = (el: HTMLDivElement | null) => {
    if (el) liveBox.current = el;
  };
  useEffect(() => {
    if (router.query.suggest !== '1') return;
    const { suggest: _suggest, ...query } = router.query;
    const replaced = Promise.resolve(router.replace({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false })).catch(
      () => undefined,
    );
    if (!showPlasmicSuggestion) {
      replaced.then(() => openSuggestionContent());
      return;
    }
    (async () => {
      const left = await waitFor(() => !/[?&]suggest=1(&|$)/.test(window.location.search), 300);
      if (!left) return;
      const input = await waitFor(() => (liveBox.current?.isConnected ? liveBox.current.querySelector('input') : null), 100);
      if (!input) return;
      input.click();
      input.focus();
    })();
  }, [router.query.suggest]);

  useEffect(() => {
    if (city.is_aroundme) {
      navigator.geolocation.getCurrentPosition(position => {
        let lat = position.coords.latitude;
        let long = position.coords.longitude;

        setGeoLocation({
          lat,
          lon: long,
        });
      });
    }
  }, [city]);

  useEffect(() => {
    if (defaultOpen) setIsOpenSuggestion(true);
    try {
      const getCityInCookie = JSON.parse(getCookie('new-city') as string);
      if (getCityInCookie) {
        setCity({
          ...getCityInCookie,
        });
      }
    } catch (error) {
      return;
    }
  }, []);

  const sendSuggestionViewEvent = useCallback(
    debounce(({ item, cityName, userSearchValue }: { item: Section[]; cityName: string; userSearchValue: string }) => {
      suggestionEvents.view({
        cityName: cityName,
        item,
        userSearchValue,
      });
    }, 2000),
    [],
  );

  useEffect(() => {
    setIsLoading(true);
  }, [userSearchValue, city]);

  const handleRedirectToSearch = (text: string) => {
    handleClose();
    changeRoute({
      params: { ...(city?.id !== '-1' && { city: city?.en_slug }) },
      query: {
        text: text,
      },
      pageParam: false,
    });
  };

  useEffect(() => {
    if (searchSuggestion.data && isOpenSuggestion) {
      setIsLoading(false);
      if (userSearchValue)
        sendSuggestionViewEvent({
          item: searchSuggestion.data,
          cityName: city.name,
          userSearchValue,
        });
    }
  }, [searchSuggestion.data, isOpenSuggestion]);

  useEffect(() => {
    if (router.pathname !== '/apphome' || !searchCity || !router.query.params?.length) return;
    if (searchCity.en_slug === router.query.params[0] && searchCity.en_slug !== city.en_slug) {
      setCity({ ...searchCity, is_aroundme: false });
    }
  }, [router.pathname, router.query.params?.[0], searchCity, setCity]);

  const onChangeCity = (city: any) => {
    setCity({
      ...city,
    });
    if (city.is_aroundme) {
      navigator.geolocation.getCurrentPosition(position => {
        let lat = position.coords.latitude;
        let long = position.coords.longitude;
        (router.pathname.startsWith('/s/') || router.pathname === '/apphome') &&
          changeRoute({
            params: { city: city.en_slug },
            query: {
              ...(router.query.city_id && { city_id: city.id }),
              lat,
              lon: long,
            },
          });
      });
      return;
    }
    setGeoLocation(undefined);
    (router.pathname.startsWith('/s/') || router.pathname === '/apphome') &&
      changeRoute({
        params: { city: city.en_slug },
        // the same search (text, sort, filters) re-runs for the new city; only the around-me coordinates of the old one go
        query: {
          ...(router.query.city_id && { city_id: city.id }),
          lat: null,
          lon: null,
        },
      });
  };

  const handleClickOverlay = () => {
    setIsOpenSuggestion(false);
  };

  useEffect(() => {
    setDefaultInputValue?.('');
  }, [isOpenSuggestion]);

  useEffect(() => {
    if (!defaultOpen) {
      setIsOpenSuggestion(false);
    }
  }, [defaultOpen]);

  // Expose setCity globally for Tag Manager scripts
  useEffect(() => {
    (window as any).p24SetCity = setCity;
    return () => {
      delete (window as any).p24SetCity;
    };
  }, [setCity]);

  // ── Facade (home pages): the closed box without the Plasmic tree, until the visitor reaches for it ──
  const withFacade = !!searchFacade && !!showPlasmicSuggestion && !plasmicSearchComponent;
  const [swapped, setSwapped] = useState(false);
  // Opened from outside (store / recent search): the real box first mounts closed, as it was on the page before,
  // and opens on the next commit — so it behaves as today's mounted box does when the store opens it.
  const [holdClosed, setHoldClosed] = useState(false);
  // The text a recent search put in the box; the wrapper clears `defaultInputValue` as soon as the store opens.
  const [heldDefaultValue, setHeldDefaultValue] = useState('');
  const pendingIntent = useRef<FacadeIntent | null>(null);
  const loading = useRef(false);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const textFromQueryNow = typeof router.query.text === 'string' ? router.query.text : '';
  // On a search page the URL says what was searched: the store and the previous response (kept while the
  // next one loads) still hold the last text for a moment.
  const boxDefaultValue = router.pathname.startsWith('/s')
    ? textFromQueryNow || defaultInputValue || ''
    : ((textFromQueryNow || userSearchValue || defaultInputValue || selectedFilters?.text || '') as string);

  const swapToPlasmic = ({ fromEvent, opened }: { fromEvent: boolean; opened: boolean }) => {
    if (swapped || loading.current) return;
    if (opened) {
      setHoldClosed(true);
      setHeldDefaultValue(boxDefaultValue);
    }
    if (searchBoxModule.loaded && fromEvent) {
      // Inside the visitor's own gesture: mount and replay now, so the focus (and the phone keyboard) stays theirs.
      flushSync(() => setSwapped(true));
      replayFacadeIntent(boxRef.current, pendingIntent.current);
      pendingIntent.current = null;
      return;
    }
    loading.current = true;
    loadSearchBox().then(
      () => setSwapped(true),
      () => {
        // offline / chunk error: the facade stays, the next gesture tries again
        loading.current = false;
      },
    );
  };

  const onFacadeIntent = (intent: FacadeIntent) => {
    pendingIntent.current = mergeFacadeIntent(pendingIntent.current, intent);
    swapToPlasmic({ fromEvent: true, opened: false });
  };

  // Anything that opens the suggestion without touching the box: recent search, `defaultOpen`, the store.
  useEffect(() => {
    if (!withFacade || swapped) return;
    if (useSearchStore.getState().isOpenSuggestion) swapToPlasmic({ fromEvent: false, opened: true });
  }, [withFacade, swapped, isOpenSuggestion]);
  useEffect(() => {
    if (withFacade && hasSearchRecovery()) swapToPlasmic({ fromEvent: false, opened: false });
  }, [withFacade]);

  // The real box has committed (its own mount effects ran first): replay the gesture, then let it open.
  useEffect(() => {
    if (!swapped) return;
    replayFacadeIntent(boxRef.current, pendingIntent.current);
    pendingIntent.current = null;
    setHoldClosed(false);
    setHeldDefaultValue('');
  }, [swapped]);

  if (showPlasmicSuggestion) {
    const textFromQuery = textFromQueryNow;
    const showFacade = withFacade && !swapped;
    return (
      <div
        ref={el => {
          boxRef.current = el;
          setPlasmicBox(el);
        }}
        className={classNames('w-full lg:w-[50rem] py-2 px-2 md:px-0', className)}
      >
        <SearchGlobalContextsProvider>
          {/* Keyed on the URL's text: the Plasmic box reads `defaultValue` once, so after Back from «دیسک کمر» to a
              page without a text it kept «دیسک کمر», and the next search carried it (owner, 2026-10-29). */}
          {showFacade ? (
            <SearchBoxFacade
              key={textFromQuery}
              {...fragmentDataAttributes('SearchInput')}
              selectedCity={city}
              defaultValue={boxDefaultValue}
              isAroundMe={city.is_aroundme}
              searchPlaceholder={hint.placeholder}
              searchPlaceholderAnimated={hint.animated}
              searchPlaceholderLeaving={hint.leaving}
              hasOverlay={overlay}
              onWarm={() => void loadSearchBox().catch(() => undefined)}
              onIntent={onFacadeIntent}
            />
          ) : (
            <Fragment2
              key={textFromQuery}
              name="SearchInput"
              Component={PlasmicSearch}
              args={{
                onClickCity: (val: any) => {
                  onChangeCity({ ...val });
                },
                selectedCity: city,
                defaultValue: heldDefaultValue || boxDefaultValue,
                onClickOverlay: handleClickOverlay,
                onFocusChange: (val: any) => {
                  setIsOpenSuggestion(val);
                },
                isAroundMe: city.is_aroundme,
                searchPlaceholder: hint.placeholder,
                searchPlaceholderAnimated: hint.animated,
                searchPlaceholderLeaving: hint.leaving,
              }}
              variants={{
                hasOverlay: overlay,
                isFocus: holdClosed ? false : isOpenSuggestion,
              }}
            />
          )}
        </SearchGlobalContextsProvider>
      </div>
    );
  }
  return (
    <div className="w-full py-2 px-2 md:px-0 lg:w-[50rem] relative" ref={ref}>
      {isOpenSuggestion && overlay && (
        <div data-hide-bottom-nav="" className="fixed top-0 bottom-0 left-0 right-0 z-infinity bg-slate-900 bg-opacity-60" id="modal" onClick={handleClose} />
      )}
      <SearchBar
        isOpenSuggestion={isOpenSuggestion}
        onClickSearchInput={openSuggestionContent}
        onClickBackButton={clickBackButton}
        onChangeCity={onChangeCity}
        onEnter={handleRedirectToSearch}
        className={{
          'md:rounded-br-none md:rounded-bl-none md:rounded-tr-3xl md:rounded-tl-3xl z-infinity relative': isOpenSuggestion,
          'hover:md:shadow-lg': !isOpenSuggestion,
        }}
        readOnly={isMobile}
        autoFocus={autoFocus}
      />
      {isOpenSuggestion && (
        <SuggestionContent
          searchInput={
            isMobile ? (
              <SearchBar
                onEnter={handleRedirectToSearch}
                isOpenSuggestion={isOpenSuggestion}
                onClickBackButton={clickBackButton}
                onChangeCity={onChangeCity}
                className="!border-primary"
                autoFocus
              />
            ) : undefined
          }
          items={searchSuggestion.data ?? []}
          className={classNames('border border-solid shadow-md border-slate-200', {
            'md:h-[calc(100vh_-_180px)]': !!overlay,
            'md:h-[calc(100vh_-_430px)]': !overlay,
          })}
          isLoading={isLoading}
        />
      )}
    </div>
  );
};

export default Suggestion;
