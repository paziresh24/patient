/* `Suggestion` (showPlasmicSuggestion, searchHint="home") for the home page's search island, without what only other
 * pages use: the same wrapper, the same box (lean runtime, see leanRuntime.tsx) with the same props, the same store /
 * cookie / hint / city / geolocation handling and the same effects in the same order.
 *  - The old suggestion API request and its `suggestion_view` event (only sent with a store text, i.e. after coming back
 *    from a search) run in a lazy part mounted with the real providers (homeSuggestionData.tsx).
 *  - Not here, because they never apply on the home page: `useSearch()` (on home it asked the search API for `/` just to
 *    read `selected_filters.text`, which `/` never has, and a city that only /apphome uses), route changes on a city
 *    change (only on /s and /apphome), the non-Plasmic SearchBar path.
 * §۳.۲۸ */
import { getCookie } from 'cookies-next';
import { lazy, Suspense, useEffect } from 'react';
import ErrorBoundary from '@/common/components/layouts/errorBoundary';
import useCustomize from '@/common/hooks/useCustomize';
import { useSearchHint } from '../../../hooks/useSearchHint';
import { useSearchRouter } from '../../../hooks/useSearchRouter';
import { useSearchStore } from '../../../store/search';
import { SearchBoxRuntimeContext } from '../searchBox/runtime';
import { SearchBoxView } from '../searchBox/searchBox';
import { PLACEHOLDER_ENV, useLeanEnv } from './leanEnv';
import { leanSearchBoxRuntime } from './leanRuntime';

/** `fragmentDataAttributes('SearchInput')` (fragment2.tsx, which loads GrowthBook): checked equal in the spec. */
export const SEARCH_INPUT_FRAGMENT_ATTRIBUTES = {
  'data-fragment-component-id': 'd_qMEJ14UZf0',
  'data-fragment-project-id': 'sMdpLWyxbzDCruwMRffW2m',
  'data-fragment-component': 'SearchInput',
};

/** The global CSS PlasmicGlobalContextsProvider embeds (EmbedCss) — also what styles every h2/h3 of the page. */
export const SEARCH_EMBED_CSS =
  '/* CSS snippet */\n\n.suggestion_content em{\n  color:#00acac;\n  font-style: normal;\n}\n.seo_box_content h1, h2, h3{\n  font-weight: 600;\n  font-size: 16px;\n}\n.default-styles span {\n  font-size: 0.875rem !important;\n}\n.locations-container .PlasmicTextInput_root__fvrci:focus{\n  box-shadow: none !important;\n  border-color: #3861FB !important;\n}\n.locations-container .PlasmicTextInput_root__fvrci:focus-within{\n  box-shadow: none !important;\n  border-color: #3861FB !important;\n}\n.pl__z-50{\n  z-index: 99 !important;\n}';

const HomeSuggestionData = lazy(() => import('./homeSuggestionData'));

interface HomeSuggestionProps {
  defaultInputValue?: string;
  setDefaultInputValue?: (value: string) => void;
  /** the wrapper's final class (Suggestion's `classNames('w-full lg:w-[50rem] py-2 px-2 md:px-0', className)`) */
  wrapperClassName: string;
}

export const HomeSuggestion = ({ defaultInputValue, setDefaultInputValue, wrapperClassName }: HomeSuggestionProps) => {
  const defaultOpen = false;
  const router = useSearchRouter();
  const isOpenSuggestion = useSearchStore(state => state.isOpenSuggestion);
  const setIsOpenSuggestion = useSearchStore(state => state.setIsOpenSuggestion);
  const setGeoLocation = useSearchStore(state => state.setGeoLocation);
  const userSearchValue = useSearchStore(state => state.userSearchValue);
  const setUserSearchValue = useSearchStore(state => state.setUserSearchValue);
  const partnerKey = useCustomize(state => state.customize.partnerKey);
  // A partner (white-label) site keeps its own unbranded hint and stays out of the experiment.
  const hint = useSearchHint({ scope: partnerKey ? 'keep' : 'home', paused: isOpenSuggestion || !!userSearchValue });
  const city = useSearchStore(state => state.city);
  const setCity = useSearchStore(state => state.setCity);
  // the old-API part comes with the real providers (a quiet moment after the island woke up), not on the first tap
  const providersReady = useLeanEnv() !== PLACEHOLDER_ENV;

  useEffect(() => {
    if (!router.pathname.startsWith('/s') && router.pathname !== '/apphome') return;
    const text = typeof router.query.text === 'string' ? router.query.text : '';
    if (text !== userSearchValue) setUserSearchValue(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.pathname, router.query.text]);

  useEffect(() => {
    if (city.is_aroundme) {
      navigator.geolocation.getCurrentPosition(position => {
        setGeoLocation({ lat: position.coords.latitude, lon: position.coords.longitude });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city]);

  useEffect(() => {
    if (defaultOpen) setIsOpenSuggestion(true);
    try {
      const getCityInCookie = JSON.parse(getCookie('new-city') as string);
      if (getCityInCookie) setCity({ ...getCityInCookie });
    } catch (error) {
      return;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onChangeCity = (nextCity: any) => {
    setCity({ ...nextCity });
    if (nextCity.is_aroundme) {
      // on /s and /apphome the position goes into the URL; on the home page only the browser is asked (as before)
      navigator.geolocation.getCurrentPosition(() => undefined);
      return;
    }
    setGeoLocation(undefined);
  };

  useEffect(() => {
    setDefaultInputValue?.('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpenSuggestion]);

  useEffect(() => {
    if (!defaultOpen) setIsOpenSuggestion(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultOpen]);

  // Expose setCity globally for Tag Manager scripts
  useEffect(() => {
    (window as any).p24SetCity = setCity;
    return () => {
      delete (window as any).p24SetCity;
    };
  }, [setCity]);

  const textFromQuery = typeof router.query.text === 'string' ? router.query.text : '';
  const args = {
    onClickCity: (val: any) => {
      onChangeCity({ ...val });
    },
    selectedCity: city,
    // (`useSearch().selectedFilters.text` came last here: the search API never has one for the home page)
    defaultValue: router.pathname.startsWith('/s')
      ? textFromQuery || defaultInputValue || ''
      : textFromQuery || userSearchValue || defaultInputValue || '',
    onClickOverlay: () => setIsOpenSuggestion(false),
    onFocusChange: (val: any) => {
      setIsOpenSuggestion(val);
    },
    isAroundMe: city.is_aroundme,
    searchPlaceholder: hint.placeholder,
    searchPlaceholderAnimated: hint.animated,
    searchPlaceholderLeaving: hint.leaving,
  };
  return (
    <div className={wrapperClassName}>
      {/* SearchGlobalContextsProvider drew its EmbedCss here (`<style>` + " "); its providers run in leanEnv.ts */}
      <style dangerouslySetInnerHTML={{ __html: SEARCH_EMBED_CSS }} />{' '}
      <SearchBoxRuntimeContext.Provider value={leanSearchBoxRuntime}>
        <ErrorBoundary key={textFromQuery}>
          <SearchBoxView {...SEARCH_INPUT_FRAGMENT_ATTRIBUTES} {...args} hasOverlay={false} isFocus={isOpenSuggestion} />
        </ErrorBoundary>
      </SearchBoxRuntimeContext.Provider>
      {providersReady && (
        <Suspense fallback={null}>
          <HomeSuggestionData />
        </Suspense>
      )}
    </div>
  );
};

export default HomeSuggestion;
