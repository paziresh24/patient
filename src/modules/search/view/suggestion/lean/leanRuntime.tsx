/* The search box runtime for the home page's island (see ../searchBox/runtime.ts): the same behaviour as
 * fullSearchBox.tsx with nothing heavy on the first load.
 *  - screen variant, style tokens, focus-visible, icons: small copies of what the generated code does (the generated
 *    modules import @plasmicapp/react-web, i.e. the whole `plasmic` chunk);
 *  - `$ctx` and global actions: leanEnv.ts (placeholder + queue until the real providers run);
 *  - the suggestion request, city picker and instant results: the same components in lazy chunks (leanBridge.tsx), the
 *    request one fetched at idle / first contact, so the panel opens on the first tap with the loading row it shows
 *    while the request runs anyway;
 *  - app-home layout: never on the home page (`useAppSearchLayout` is on only at /apphome).
 * docs/performance.md §۳.۲۸ */
import dynamic from 'next/dynamic';
import { ComponentType, lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import projectcss from '.plasmic/plasmic/fragment_design_system/plasmic.module.css';
import { SearchBoxRuntime } from '../searchBox/runtime';
import {
  ChevronDownIcon,
  Icon13Icon,
  Icon14Icon,
  Icon21Icon,
  Icon32Icon,
  Icon44Icon,
  Icon46Icon,
  IconIcon,
  SearchSvgIcon,
} from './leanIcons';
import { scheduleDeferredContexts, shimActions, useLeanEnv } from './leanEnv';
import { useLeanFocusVisibleWithin } from './leanFocusVisible';

/* ── Screen variant: PlasmicGlobalVariant__Screen (`createUseScreenVariants(true, { mobileOnly })`) — `[]` on the first
 * render (what the server drew), the real value from a layout effect on, kept up to date on resize. */
const MOBILE_QUERY = '(min-width:0px) and (max-width:768px)';
let curScreen: string[] | undefined;
const screenListeners: (() => void)[] = [];
const matchScreen = () =>
  typeof window === 'undefined' || typeof window.matchMedia !== 'function'
    ? []
    : window.matchMedia(MOBILE_QUERY).matches
    ? ['mobileOnly']
    : [];
const recalcScreen = () => {
  const next = matchScreen();
  if (!curScreen || next.join('') !== curScreen.join('')) {
    curScreen = next;
    screenListeners.forEach(listener => listener());
  }
};
if (typeof window !== 'undefined') window.addEventListener('resize', recalcScreen);
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const useLeanScreen = () => {
  const [, force] = useState({});
  const [last] = useState(() => ({ current: curScreen || [] }));
  useIsoLayoutEffect(() => {
    const update = () => {
      if (curScreen && last.current.join('') !== curScreen.join('')) {
        last.current = curScreen;
        force({});
      }
    };
    screenListeners.push(update);
    if (curScreen === undefined) curScreen = matchScreen();
    update();
    return () => void screenListeners.splice(screenListeners.indexOf(update), 1);
  }, []);
  return curScreen || [];
};
const useLeanGlobalVariants = () => ({ screen: useLeanScreen() });
const screenSettled = (renderedIsMobile: boolean) => curScreen === undefined || curScreen.includes('mobileOnly') === renderedIsMobile;

/* ── Style tokens: PlasmicStyleTokensProvider of paziresh_24_search (two token classes of the same CSS module, no
 * varianted ones, no override provider around the island). */
const STYLE_TOKENS = [`${projectcss.plasmic_tokens} ${projectcss.plasmic_tokens}`];
const useLeanStyleTokens = () => STYLE_TOKENS;

/* ── The suggestion request: `ApiRequest` from a lazy chunk; until it is here the list shows ApiRequest's own loading
 * display (what it shows first anyway). */
let LoadedApiRequest: ComponentType<any> | null = null;
const loadApiRequest = () =>
  import('./leanApiRequest').then(m => {
    LoadedApiRequest = m.default;
    return m;
  });
const LazyApiRequest = lazy(loadApiRequest);
const LeanApiRequest = (props: any) => {
  // Already here (the usual case: fetched at idle): render it directly — a lazy() boundary would still suspend once and
  // React holds a revealed boundary back up to 500 ms. Decided once per mount, so an instance never switches components.
  const [Loaded] = useState(() => LoadedApiRequest);
  if (Loaded) return <Loaded {...props} />;
  return (
    <Suspense fallback={props.loadingDisplay ?? null}>
      <LazyApiRequest {...props} />
    </Suspense>
  );
};

/* ── City picker: rendered from its first open on (as fullSearchBox), fetched then (see preloadCityDialog below). */
const LeanCityDialog = dynamic(() => import('./leanCityDialog'));

const LeanInstantResults = dynamic(() => import('./leanInstantResults'));

/* ── Waking up: at idle after the island hydrated, or on the first contact with the box, whichever is first, the real
 * providers mount (leanEnv.ts), the request chunk is fetched and the home-only data part mounts (homeSuggestion.tsx). */
let awake = false;
const wakeListeners = new Set<() => void>();
export const onIslandWake = (listener: () => void) => {
  if (awake) {
    listener();
    return () => undefined;
  }
  wakeListeners.add(listener);
  return () => void wakeListeners.delete(listener);
};

/** The island woke up (idle after hydration, or the first contact with the box): the suggestion request's chunk now,
 * the real providers once the page is quiet. */
export const preloadIslandParts = () => {
  const request = loadApiRequest().catch(() => undefined);
  scheduleDeferredContexts();
  if (!awake) {
    awake = true;
    wakeListeners.forEach(listener => listener());
    wakeListeners.clear();
  }
  return request;
};

export const leanSearchBoxRuntime: SearchBoxRuntime = {
  useDataEnv: useLeanEnv,
  useGlobalActions: () => shimActions,
  useGlobalVariants: useLeanGlobalVariants,
  useStyleTokens: useLeanStyleTokens,
  useFocusVisibleWithin: useLeanFocusVisibleWithin,
  useAppSearchLayout: () => false,
  Logo: () => null,
  ApiRequest: LeanApiRequest,
  CityDialog: LeanCityDialog,
  // The first contact with the box only wakes the island: the city picker (react-aria, vaul, radix: ~0.7 MB) is fetched
  // when the city is tapped, not with every tap on the text — it would compete with the suggestions for the network.
  preloadCityDialog: () => {
    preloadIslandParts();
    return Promise.resolve();
  },
  InstantResults: LeanInstantResults,
  icons: { Icon46Icon, IconIcon, SearchSvgIcon, Icon13Icon, Icon21Icon, Icon44Icon, ChevronDownIcon, Icon14Icon, Icon32Icon },
  adoptServerInput: true,
  screenSettled,
};

/** Test seam: forget the screen variant (a fresh page). */
export const __resetLeanScreenForTests = (screen?: string[]) => {
  curScreen = screen;
  awake = false;
};
