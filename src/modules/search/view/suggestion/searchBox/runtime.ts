/* What the plain-React search box takes from its surroundings: the Plasmic data/actions environment, the screen variant,
 * style tokens, the focus-visible trigger, the request component, the lazy parts and the icons.
 *
 * The box files (searchBox.tsx, searchBoxInput.tsx, searchBoxSuggestions.tsx) import none of these themselves, so the
 * same box can run with two bindings:
 *  - `fullSearchBox.tsx` — the real Plasmic runtime (@plasmicapp/react-web, @plasmicapp/host, the generated icons,
 *    `ApiRequest` with react-query): every page that renders `Suggestion`;
 *  - `../lean/leanRuntime.tsx` — the home page's search island: the same behaviour without the `plasmic` chunk, react-aria,
 *    react-query or GrowthBook on the first load (they come after the first interaction or idle).
 * docs/performance.md §۳.۲۷ (the box), §۳.۲۸ (the thin island). */
import { ComponentType, createContext, useContext } from 'react';

type Icon = ComponentType<any>;

export interface SearchBoxIcons {
  Icon46Icon: Icon;
  IconIcon: Icon;
  SearchSvgIcon: Icon;
  Icon13Icon: Icon;
  Icon21Icon: Icon;
  Icon44Icon: Icon;
  ChevronDownIcon: Icon;
  Icon14Icon: Icon;
  Icon32Icon: Icon;
}

export interface SearchBoxRuntime {
  /** Plasmic `$ctx` (`useDataEnv`) */
  useDataEnv: () => any;
  /** Plasmic global actions, keyed `Context.action` */
  useGlobalActions: () => any;
  /** `{ screen: ['mobileOnly'] | [] }`, the generated `_useGlobalVariants` */
  useGlobalVariants: () => { screen?: unknown };
  /** the generated `_useStyleTokens` */
  useStyleTokens: () => string | string[];
  /** `useTrigger('useFocusVisibleWithin', { isTextInput: false })` */
  useFocusVisibleWithin: () => [boolean, Record<string, unknown>];
  useAppSearchLayout: () => boolean;
  Logo: ComponentType<any>;
  /** Fragment `ApiRequest` (same props) */
  ApiRequest: ComponentType<any>;
  /** the city picker (rendered from its first open on) and its preload */
  CityDialog: ComponentType<any>;
  preloadCityDialog: () => Promise<unknown>;
  /** instant results (`.plasmic/SearchResultSimple`), only while `is_instant_search_enabled` is on */
  InstantResults: ComponentType<any>;
  icons: SearchBoxIcons;
  /**
   * The island hydrates a box the server already drew: what was typed into it before (and its focus/caret) is taken over
   * as if typed now. Off everywhere else (a box mounted by the client starts empty).
   */
  adoptServerInput?: boolean;
  /** lean only: `false` while the rendered screen variant still differs from the real one (it is fixed before paint) */
  screenSettled?: (renderedIsMobile: boolean) => boolean;
}

export const SearchBoxRuntimeContext = createContext<SearchBoxRuntime | null>(null);

export const useSearchBoxRuntime = (): SearchBoxRuntime => {
  const runtime = useContext(SearchBoxRuntimeContext);
  if (!runtime) throw new Error('SearchBox: render it through fullSearchBox (or the lean island runtime)');
  return runtime;
};

/** `hasVariant` of @plasmicapp/react-web (copied: importing it pulls the whole `plasmic` chunk). */
export function hasVariant(variants: any, groupName: string, variant: string): boolean {
  if (variants == null) return false;
  const groupVariants = variants[groupName];
  if (groupVariants == null) return false;
  if (groupVariants === true) return variant === groupName;
  if (groupVariants === false) return false;
  if (Array.isArray(groupVariants)) return groupVariants.includes(variant);
  if (typeof groupVariants === 'string') return groupVariants === variant;
  return groupVariants[variant] !== undefined && groupVariants[variant] !== false;
}
