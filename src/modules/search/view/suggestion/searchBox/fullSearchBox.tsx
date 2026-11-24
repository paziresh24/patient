/* The search box with the real Plasmic runtime — what every page that renders `Suggestion` gets (§۳.۲۷). The box
 * itself is `searchBox.tsx`; this file only binds what it takes from its surroundings (see runtime.ts). */
import { useTrigger } from '@plasmicapp/react-web';
import { useDataEnv, useGlobalActions } from '@plasmicapp/react-web/lib/host';
import dynamic from 'next/dynamic';
import Logo from '@/common/components/atom/logo';
import { ApiRequest } from '@/common/fragment/components/api-request';
import { preloadable } from '@/common/fragment/preloadable';
import useAppSearchLayout from '@/modules/search/hooks/useAppSearchLayout';
import { _useGlobalVariants } from '.plasmic/plasmic/paziresh_24_search/plasmic';
import { _useStyleTokens } from '.plasmic/plasmic/paziresh_24_search/PlasmicStyleTokensProvider';
import Icon46Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon46';
import IconIcon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon';
import SearchSvgIcon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__SearchSvg';
import Icon13Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon13';
import Icon14Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon14';
import Icon21Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon21';
import Icon32Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon32';
import Icon44Icon from '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon44';
import ChevronDownIcon from '.plasmic/plasmic/fragment_icons/icons/PlasmicIcon__ChevronDown';
import '@plasmicapp/react-web/lib/plasmic.css';
import { SearchBoxRuntime, SearchBoxRuntimeContext } from './runtime';
import { SearchBoxProps, SearchBoxView } from './searchBox';

/** The city picker: nothing of it is on screen before the first click on the city (§۳.۲۷). */
const { Component: SearchBoxCityDialog, preload: preloadCityDialog } = preloadable(
  dynamic(() => import('./searchBoxCityDialog')),
  () => import('./searchBoxCityDialog').then(m => m.default),
);
export { preloadCityDialog };

/**
 * Instant results («نتایج», doctor cards) under the suggestions — only while GrowthBook `is_instant_search_enabled` is
 * on (off for everyone today). It is still the Plasmic subtree (SearchResultSimple → SearchRequest → ProductCard) and is
 * downloaded only when it is about to show.
 */
const SearchResultSimple = dynamic(() => import('.plasmic/SearchResultSimple'));

const useFocusVisibleWithin = () => useTrigger('useFocusVisibleWithin', { isTextInput: false }) as [boolean, Record<string, unknown>];

export const fullSearchBoxRuntime: SearchBoxRuntime = {
  useDataEnv,
  useGlobalActions,
  useGlobalVariants: _useGlobalVariants,
  useStyleTokens: _useStyleTokens,
  useFocusVisibleWithin,
  useAppSearchLayout,
  Logo,
  ApiRequest,
  CityDialog: SearchBoxCityDialog,
  preloadCityDialog,
  InstantResults: SearchResultSimple,
  icons: { Icon46Icon, IconIcon, SearchSvgIcon, Icon13Icon, Icon21Icon, Icon44Icon, ChevronDownIcon, Icon14Icon, Icon32Icon },
};

export const SearchBox = (props: SearchBoxProps) => (
  <SearchBoxRuntimeContext.Provider value={fullSearchBoxRuntime}>
    <SearchBoxView {...props} />
  </SearchBoxRuntimeContext.Provider>
);

export type { SearchBoxProps };
export default SearchBox;
