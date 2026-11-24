/**
 * The home island's lean box (HomeSuggestion + lean runtime, §۳.۲۸) must do on the home page exactly what `Suggestion`
 * with the full Plasmic runtime does there. Every scenario runs through both and compares the same record as
 * searchBox.parity.spec.tsx: DOM at each checkpoint (portal included), focus, Splunk / Clarity / GrowthBook calls with
 * their payloads, requests, router pushes, the search store, cookies, localStorage and sessionStorage.
 *
 * The lean run normally starts with its real providers already loaded (then every call must also happen at the same
 * moment); `before the providers load` checks the queue: the same calls, payloads and order, only later.
 * Two differences are taken out of the DOM before comparing, both by design: the embedded CSS the island draws itself
 * (the mocked provider of the full run draws none) and the lean providers' own root at the end of <body>.
 */
import { TextEncoder, TextDecoder } from 'util';
(global as any).TextEncoder = TextEncoder;
(global as any).TextDecoder = TextDecoder;
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { ReactElement, useState } from 'react';

let mockEvents: string[] = [];
let mockScreen: string[] = [];
let mockGrowthbook: any = { isReady: false, features: {}, attributes: { id: 't-1' } };
const mockRouter: any = { pathname: '/', query: {}, asPath: '/' };

jest.mock('.plasmic/plasmic/fragment_icons/PlasmicGlobalVariant__Screen', () => ({ useScreenVariants: () => mockScreen }));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('next/router', () => ({ useRouter: () => mockRouter }));
jest.mock('../../../hooks/useSearchRouter', () => ({ useSearchRouter: () => mockRouter }));
jest.mock('../../../hooks/useSearchRouting', () => ({
  useSearchRouting: () => ({ changeRoute: (route: unknown) => mockEvents.push(`changeRoute:${JSON.stringify(route)}`) }),
}));
jest.mock('../../../hooks/useSearch', () => ({ useSearch: () => ({ selectedFilters: {}, searchCity: {} }) }));
jest.mock('@/common/apis/services/search/suggestion', () => ({
  useSearchSuggestion: (params: any) => {
    mockEvents.push(`useSearchSuggestion:${JSON.stringify(params)}`);
    return { data: [] };
  },
}));
jest.mock('@/common/hooks/useResponsive', () => ({ __esModule: true, default: () => ({ isMobile: mockScreen.length > 0 }) }));
jest.mock('@/common/hooks/useVirtualBack', () => ({ __esModule: true, default: () => ({ neutralizeBack: jest.fn() }) }));
jest.mock('@/common/hooks/useLockScroll', () => ({ __esModule: true, default: () => ({ lockScroll: jest.fn(), openScroll: jest.fn() }) }));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureIsOn: () => false,
}));
jest.mock('@/common/fragment', () => ({ Fragment: () => null }));
jest.mock('@/common/utils/isPwa', () => ({ isPWA: () => false }));
jest.mock('@/common/utils/isNativeWebView', () => ({ isNativeWebView: () => false }));
jest.mock('@/common/hooks/useCustomize', () => ({ __esModule: true, default: (select: any) => select({ customize: {} }) }));
jest.mock('@/common/fragment/fragment2', () => {
  const actual = jest.requireActual('@/common/fragment/fragment2');
  return {
    fragmentDataAttributes: actual.fragmentDataAttributes,
    Fragment2: ({ name, Component, args, variants }: any) => <Component {...actual.fragmentDataAttributes(name)} {...args} {...variants} />,
  };
});
// The global contexts (same shape as PlasmicGlobalContextsProvider): every action is recorded. The lean run mounts it
// in its own root (deferredContexts.tsx), the full run around the box.
jest.mock('../../../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider', () => {
  const { GlobalActionsProvider, DataProvider } = jest.requireActual('@plasmicapp/host');
  const splunk = {
    sendLog: async (...args: any[]) => {
      mockEvents.push(`splunk:${JSON.stringify(args)}`);
    },
  };
  const growthbook = {
    setAttributes: (...args: any[]) => {
      mockEvents.push(`gb.setAttributes:${JSON.stringify(args)}`);
    },
  };
  return {
    __esModule: true,
    default: ({ children }: any) => (
      <DataProvider name="auth" data={{ info: { id: 'user-7' } }}>
        <DataProvider name="Fragment" data={{ apiConfig: {}, previewApiConfig: {} }}>
          <GlobalActionsProvider contextName="Splunk" actions={splunk}>
            <GlobalActionsProvider contextName="GrowthbookGlobalContext" actions={growthbook}>
              <DataProvider name="Growthbook" data={mockGrowthbook}>
                {children}
              </DataProvider>
            </GlobalActionsProvider>
          </GlobalActionsProvider>
        </DataProvider>
      </DataProvider>
    ),
  };
});
jest.mock('../../../components/suggestion/searchBar', () => ({ __esModule: true, default: () => null }));
jest.mock('.plasmic/Dialog', () => ({
  __esModule: true,
  default: ({ open, body, title, className, fullScreen, noTrigger, onOpenChange }: any) =>
    open ? (
      <div role="dialog" className={className} data-full-screen={String(fullScreen)} data-no-trigger={String(noTrigger)}>
        <h5>{title}</h5>
        <button data-testid="dialog-close" onClick={() => onOpenChange(false)} />
        {body}
      </div>
    ) : null,
}));
jest.mock('.plasmic/SearchResultSimple', () => ({
  __esModule: true,
  default: (props: any) => <div data-testid="instant-results" data-props={JSON.stringify(props)} />,
}));

/* eslint-disable import/first */
import axios from 'axios';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useSearchStore } from '../../../store/search';
import { Suggestion } from '../suggestion';
import { HomeSuggestion } from './homeSuggestion';
import {
  ensureDeferredContexts,
  __gateDeferredForTests,
  __queuedForTests,
  __resetLeanEnvForTests,
  releaseIsland,
  retainIsland,
} from './leanEnv';
import { __resetLeanScreenForTests, preloadIslandParts } from './leanRuntime';
/* eslint-enable import/first */

const LOCATIONS = {
  province: [
    { id: '1', name: 'تهران' },
    { id: '2', name: 'اصفهان' },
  ],
  city: [
    { id: '10', province_id: '1', name: 'تهران', en_slug: 'tehran', is_capital: '1' },
    { id: '11', province_id: '1', name: 'شهریار', en_slug: 'shahriar', is_capital: '0' },
    { id: '20', province_id: '2', name: 'اصفهان', en_slug: 'isfahan', is_capital: '1' },
  ],
};
const suggestionsFor = (query: string) =>
  query === '' ? ['درد قفسه سینه', 'معده درد'] : query === 'zzz' ? [] : [`${query} و عروق`, `متخصص ${query}`];
const ALL_CITIES = { id: '-1', name: 'همه شهرها', en_slug: 'ir', province_id: '-1', is_aroundme: false };
const WRAPPER = 'w-full lg:w-[50rem] py-2 px-2 md:px-0';

let getSpy: jest.SpyInstance;
beforeAll(() => {
  getSpy = jest.spyOn(axios, 'get').mockImplementation(async (url: string, config: any = {}) => {
    const { params, headers } = config;
    mockEvents.push(`GET ${decodeURI(url)} params=${JSON.stringify(params)} headers=${JSON.stringify(headers)}`);
    await new Promise(resolve => setTimeout(resolve, 30));
    if (url.includes('/clinic/v2/baseinfo')) return { data: { result: LOCATIONS } } as any;
    const query = decodeURIComponent(/[?&]query=([^&]*)/.exec(url)?.[1] ?? '');
    return { data: { entity: { topQuerySuggestions: suggestionsFor(query) } } } as any;
  });
});
afterAll(() => getSpy.mockRestore());

const wait = (ms: number) => act(() => new Promise(resolve => setTimeout(resolve, ms)));
const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector);
const $$ = <T extends Element = HTMLElement>(selector: string) => Array.from(document.querySelectorAll<T>(selector));

const normalize = (html: string) =>
  html
    .replace(/<style>[\s\S]*?<\/style> /g, '')
    .replace(/<div data-search-island-contexts="\d+"><\/div>/g, '')
    .replace(/class="([^"]*)"/g, (_m, c: string) => `class="${c.split(/\s+/).filter(Boolean).sort().join(' ')}"`)
    .replace(/:r[0-9a-z]+:/g, ':r:');

type Mode = 'full' | 'lean' | 'lean-cold';
type Scenario = {
  url?: string;
  store?: Record<string, unknown>;
  session?: Record<string, string>;
  gesture: (snap: (label: string) => void) => Promise<void> | void;
};

const PageAround = ({ mode }: { mode: Mode }) => {
  const [defaultInputValue, setDefaultInputValue] = useState('');
  return (
    <>
      {mode === 'full' ? (
        <Suggestion
          searchHint="home"
          showPlasmicSuggestion
          defaultInputValue={defaultInputValue}
          setDefaultInputValue={setDefaultInputValue}
        />
      ) : (
        <HomeSuggestion defaultInputValue={defaultInputValue} setDefaultInputValue={setDefaultInputValue} wrapperClassName={WRAPPER} />
      )}
      <button
        data-testid="recent"
        onClick={() => {
          setDefaultInputValue('درد قفسه سینه');
          useSearchStore.getState().setIsOpenSuggestion(true);
        }}
      />
    </>
  );
};

const record = () => ({
  store: (({ isOpenSuggestion, userSearchValue, city, geoLocation }) => ({ isOpenSuggestion, userSearchValue, city, geoLocation }))(
    useSearchStore.getState() as any,
  ),
  cookie: document.cookie,
  history: window.localStorage.getItem('history'),
  session: JSON.stringify({ ...window.sessionStorage }),
});

const setScreen = () => {
  (window as any).matchMedia = (query: string) => ({
    matches: query.includes('max-width:768px') && mockScreen.length > 0,
    media: query,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  });
};

const run = async (mode: Mode, scenario: Scenario) => {
  const { url = '/', store = {}, session = {}, gesture } = scenario;
  mockEvents = [];
  window.history.replaceState(null, '', url);
  mockRouter.pathname = '/';
  mockRouter.query = {};
  mockRouter.asPath = url;
  mockRouter.push = (to: string) => mockEvents.push(`push:${to}`);
  document.cookie.split(';').forEach(c => (document.cookie = `${c.split('=')[0].trim()}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`));
  document.cookie = 'terminal_id=term-42; path=/';
  window.localStorage.clear();
  window.sessionStorage.clear();
  Object.entries(session).forEach(([k, v]) => window.sessionStorage.setItem(k, v));
  useSearchStore.setState({ isOpenSuggestion: false, userSearchValue: '', city: ALL_CITIES, geoLocation: undefined, ...store } as any);
  setScreen();
  __resetLeanEnvForTests();
  // The full run's screen variant is mocked to answer from the first render on (as react-web does once any Plasmic
  // component has measured the screen); the lean one is given the same start. The island's real, cold start (desktop
  // first, the phone right after) is covered by "text typed before the island hydrated".
  __resetLeanScreenForTests([...mockScreen]);
  if (mode !== 'full') retainIsland();
  let openGate = () => undefined as void;
  __gateDeferredForTests(mode === 'lean-cold' ? new Promise<void>(resolve => (openGate = resolve)) : undefined);
  if (mode === 'lean') {
    // the providers and the request chunk already here (the island woke at idle)
    await act(() => preloadIslandParts());
    ensureDeferredContexts(); // the tests do not wait for the quiet moment
    await waitFor(() => expect(document.querySelector('[data-search-island-contexts]')).toBeTruthy());
    await wait(20);
    mockEvents = [];
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const snaps: Record<string, any>[] = [];
  const snap = (label: string) =>
    snaps.push({
      label,
      dom: normalize(document.body.innerHTML),
      focused: document.activeElement?.id || document.activeElement?.tagName,
      events: [...mockEvents],
      ...record(),
    });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <PageAround mode={mode} />
    </QueryClientProvider>,
  );
  await wait(80);
  snap('mounted');
  await gesture(snap);
  await wait(1100);
  if (mode === 'lean-cold') {
    // the providers arrive only now (a slow network): the queue empties
    expect(__queuedForTests().length).toBeGreaterThan(0);
    openGate();
    preloadIslandParts();
    ensureDeferredContexts(); // the tests do not wait for the quiet moment
    await waitFor(() => expect(__queuedForTests()).toEqual([]));
    await wait(300);
  }
  snap('settled');
  view.unmount();
  view.container.remove();
  if (mode !== 'full') releaseIsland();
  __gateDeferredForTests(undefined);
  await wait(10);
  queryClient.clear();
  return snaps;
};

/** The old suggestion API hook of the lean run lives in a part that mounts at idle; its calls are compared apart. */
const withoutOldSuggestionHook = (events: string[]) => events.filter(e => !e.startsWith('useSearchSuggestion:'));

const clarityLast = (events: string[]) => [
  ...events.filter(e => !e.startsWith('clarity:')),
  ...events.filter(e => e.startsWith('clarity:')),
];

const closedInput = () => ($<HTMLInputElement>('#searchInput23') ?? $<HTMLInputElement>('#searchInput'))!;
const openInput = () => ($<HTMLInputElement>('#searchInput22') ?? $<HTMLInputElement>('#searchInput'))!;
const tap = async (element: Element) => {
  fireEvent.pointerDown(element);
  fireEvent.mouseDown(element);
  (element as HTMLElement).focus?.();
  fireEvent.mouseUp(element);
  fireEvent.click(element);
  await wait(560);
};
const type = async (text: string) => {
  for (let i = 1; i <= text.length; i++) {
    fireEvent.change(openInput(), { target: { value: text.slice(0, i) } });
    await wait(5);
  }
};
const city = () => $('[class*="freeBox__gfDby"]')!;

const text = (snaps: Record<string, any>[]) =>
  snaps
    .map(({ dom, events, ...rest }) =>
      [
        JSON.stringify(rest),
        // Clarity's tag is a 500 ms timer racing the first suggestions response (in a browser too): its place among
        // the network-driven events is not compared, its presence and payload are
        ...clarityLast(withoutOldSuggestionHook(events)).map((e: string) => `  event ${e.replace(/,"userAgent":"[^"]*"/, '')}`),
        ...dom.split('><').map((t: string) => `  <${t}>`),
      ].join('\n'),
    )
    .join('\n');

const same = async (scenario: Scenario) => {
  const full = await run('full', scenario);
  const lean = await run('lean', scenario);
  if (process.env.SEARCH_PARITY_DUMP && text(lean) !== text(full)) {
    require('fs').writeFileSync(`${process.env.SEARCH_PARITY_DUMP}.full.txt`, text(full));
    require('fs').writeFileSync(`${process.env.SEARCH_PARITY_DUMP}.lean.txt`, text(lean));
  }
  expect(text(lean)).toBe(text(full));
  return { full, lean };
};

jest.setTimeout(90000);

beforeEach(() => {
  mockGrowthbook = { isReady: false, features: {}, attributes: { id: 't-1' } };
  (window as any).clarity = (...args: string[]) => mockEvents.push(`clarity:${args.join(',')}`);
  jest.spyOn(console, 'error').mockImplementation((...args: any[]) => {
    if (typeof args[0] === 'string' && args[0].startsWith('Clarity')) mockEvents.push(`console.error:${args[0]}`);
  });
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok: any) => ok({ coords: { latitude: 35.7, longitude: 51.4 } }) },
  });
});
afterEach(() => (console.error as jest.Mock).mockRestore?.());

describe.each([
  ['phone (390px)', ['mobileOnly']],
  ['desktop (1280px)', [] as string[]],
])('home island, %s: lean = full', (_name, screen) => {
  beforeEach(() => {
    mockScreen = screen;
  });
  const isPhone = screen.length > 0;

  it('closed box (all cities, around me)', async () => {
    await same({ gesture: () => undefined });
    await same({
      store: { city: { ...ALL_CITIES, id: '10', name: 'تهران', en_slug: 'tehran', is_aroundme: true } },
      gesture: () => undefined,
    });
  });

  it('tap, popular queries, typing, ×, back arrow', async () => {
    await same({
      gesture: async snap => {
        await tap(closedInput());
        snap('opened');
        await wait(100);
        snap('suggestions loaded');
        await type('قلب');
        snap('typed');
        await waitFor(() => expect($$('#suggestionContent [class*="searchContentSuggestion"]').length).toBeGreaterThan(0), {
          timeout: 15000,
        });
        await wait(2100);
        snap('typed suggestions');
        fireEvent.click($('[class*="svg__iia8L"]')!);
        // Compare the settled state, not the first 20 ms (same as searchBox.parity.spec.tsx): both boxes share the
        // react-query cache, so whether the previous rows or the spinner show in that instant depends on cache
        // freshness, which differs between the two sequential runs on a loaded CI runner.
        await waitFor(() => expect($$('#suggestionContent [class*="searchContentSuggestion"]').length).toBeGreaterThan(0), {
          timeout: 15000,
        });
        await wait(2100);
        snap('cleared');
        fireEvent.click($$('[class*="svg__wUsh"]').pop()!);
        await wait(50);
        snap('back');
      },
    });
  });

  it('a suggestion row; Enter', async () => {
    await same({
      store: { city: { ...ALL_CITIES, id: '10', name: 'تهران', en_slug: 'tehran' } },
      gesture: async snap => {
        await tap(closedInput());
        await wait(100);
        fireEvent.click($$('#suggestionContent .freeBox')[1]);
        await wait(50);
        snap('chosen');
      },
    });
    await same({
      gesture: async snap => {
        await tap(closedInput());
        await wait(100);
        await type('دیسک کمر');
        fireEvent.keyDown(openInput(), { key: 'Enter', code: 'Enter' });
        await wait(50);
        snap('entered');
      },
    });
  });

  it('search icon of the closed box; keyboard focus', async () => {
    await same({
      url: '/?utm=1&page=2',
      store: { userSearchValue: 'سردرد', city: { ...ALL_CITIES, id: '10', name: 'تهران', en_slug: 'tehran' } },
      gesture: async () => {
        fireEvent.click($('svg.lucide-search')!);
        await wait(20);
      },
    });
    const { lean } = await same({
      gesture: async snap => {
        fireEvent.keyDown(document.body, { key: 'Tab', code: 'Tab' });
        act(() => closedInput().focus());
        await wait(20);
        snap('focused by keyboard');
        fireEvent.keyDown(closedInput(), { key: 'a', code: 'KeyA' });
        await wait(20);
      },
    });
    expect(lean.find(s => s.label === 'focused by keyboard')!.dom).toContain('root___focusVisibleWithin');
  });

  it('recent search; session recovery', async () => {
    await same({
      gesture: async snap => {
        fireEvent.click($('[data-testid="recent"]')!);
        await wait(100);
        snap('opened by recent search');
      },
    });
    await same({
      session: { p24_search_recovery_text: JSON.stringify({ text: 'ارتوپد' }) },
      gesture: async () => {
        await wait(100);
      },
    });
  });

  it('GrowthBook ready: attributes side effect; instant results with the flag', async () => {
    mockGrowthbook = { isReady: true, features: { is_instant_search_enabled: true }, attributes: { id: 't-1' } };
    const { lean } = await same({
      gesture: async snap => {
        await tap(closedInput());
        await wait(100);
        await type('قلب');
        await wait(1000);
        snap('instant results');
      },
    });
    expect(lean.find(s => s.label === 'instant results')!.dom).toContain('data-testid="instant-results"');
  });

  it('city picker: a city, all cities, around me', async () => {
    await same({
      gesture: async snap => {
        fireEvent.pointerDown(city());
        fireEvent.click(city());
        await waitFor(() => expect($('[role="dialog"]')).toBeTruthy());
        await waitFor(() => expect($$('.freeBox__lz0M0').length).toBeGreaterThan(0));
        await wait(20);
        snap('provinces');
        fireEvent.click($$('.freeBox__lz0M0')[0]);
        await wait(20);
        fireEvent.click($$('.freeBox__lz0M0')[1]);
        await wait(50);
        snap('city chosen');
        fireEvent.click(city());
        await waitFor(() => expect($('[role="dialog"]')).toBeTruthy());
        await wait(100);
        fireEvent.click($('[role="dialog"] button[type="button"]')!); // اطراف من
        await wait(50);
        snap('around me');
      },
    });
  });

  it('before the providers load: the same calls, payloads and order, only later', async () => {
    const gesture = async (snap: (label: string) => void) => {
      await tap(closedInput());
      await wait(100);
      await type('قلب');
      snap('typed');
      // everything the typing starts has happened (suggestions after 600/900 ms, their view event) in both runs
      await wait(1500);
    };
    // (GrowthBook stays not ready here: a flip to ready re-keys the open list's request in both boxes, at whatever
    // moment the flags arrive — that moment is not what this test compares)
    const full = await run('full', { gesture });
    const cold = await run('lean-cold', { gesture });
    const calls = (snaps: Record<string, any>[]) =>
      withoutOldSuggestionHook(snaps[snaps.length - 1].events)
        .filter(e => /^(splunk|gb\.setAttributes|clarity|console\.error):/.test(e))
        .map(e => e.replace(/,"userAgent":"[^"]*"/, ''));
    // before the providers ran, the box built `search_query` on the attributes it had then ({}): GrowthBook merges it
    // into its current attributes either way (syncAttributes), so only that spread differs
    const strip = (e: string) => e.replace(/"id":"t-1",/g, '');
    expect(calls(cold).map(strip)).toEqual(calls(full).map(strip));
    // …and they really were held back: nothing of the box reached the providers before they loaded
    const atTyped = (snaps: Record<string, any>[]) =>
      snaps.find(s => s.label === 'typed')!.events.filter((e: string) => /^(splunk|gb\.)/.test(e));
    expect(atTyped(cold)).toEqual([]);
    expect(atTyped(full).length).toBeGreaterThan(isPhone ? 1 : 0);
    // the box itself is the same
    expect(cold[cold.length - 1].dom).toBe(full[full.length - 1].dom);
  });
});

describe('lean pieces = the generated ones', () => {
  it('icons render the same markup', () => {
    const { renderToStaticMarkup } = require('react-dom/server');
    const lean = require('./leanIcons');
    const pairs: [string, string][] = [
      ['Icon46Icon', '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon46'],
      ['IconIcon', '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon'],
      ['SearchSvgIcon', '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__SearchSvg'],
      ['Icon13Icon', '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon13'],
      ['Icon14Icon', '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon14'],
      ['Icon21Icon', '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon21'],
      ['Icon32Icon', '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon32'],
      ['Icon44Icon', '.plasmic/plasmic/paziresh_24_search/icons/PlasmicIcon__Icon44'],
      ['ChevronDownIcon', '.plasmic/plasmic/fragment_icons/icons/PlasmicIcon__ChevronDown'],
    ];
    for (const [name, path] of pairs) {
      const Generated = require(path).default;
      const Lean = lean[name];
      for (const props of [{}, { className: 'a b', role: 'img', onClick: () => undefined }, { title: 't', style: { color: 'red' } }]) {
        expect({ name, html: renderToStaticMarkup(<Lean {...props} />) }).toEqual({
          name,
          html: renderToStaticMarkup(<Generated {...props} />),
        });
      }
    }
  });

  it('fragment attributes, embedded CSS and wrapper classes', () => {
    const { fragmentDataAttributes } = jest.requireActual('@/common/fragment/fragment2');
    const { SEARCH_INPUT_FRAGMENT_ATTRIBUTES, SEARCH_EMBED_CSS } = require('./homeSuggestion');
    expect(SEARCH_INPUT_FRAGMENT_ATTRIBUTES).toEqual(fragmentDataAttributes('SearchInput'));
    const fs = require('fs');
    const path = require('path');
    const provider = fs.readFileSync(
      path.resolve(__dirname, '../../../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider.tsx'),
      'utf8',
    );
    const css = JSON.parse(/: ("\/\* CSS snippet \*\/[^\n]*")\n/.exec(provider)![1]);
    expect(SEARCH_EMBED_CSS).toBe(css);
    const classNames = jest.requireActual('@/common/utils/classNames').default;
    const { WRAPPER_CLASS } = require('@/modules/labHome/searchIsland');
    const phone =
      '[&>div]:border-2 [&>div]:rounded-lg [&>div>div>div]:rounded-lg  [&>div>div>div>div>div>div]:rounded-none [&>div>div>div]:border-0  [&>div]:border-primary';
    for (const isMobile of [false, true]) {
      const className = classNames('!p-0', { [phone]: isMobile });
      expect(WRAPPER_CLASS[isMobile ? 'mobile' : 'desktop']).toBe(classNames('w-full lg:w-[50rem] py-2 px-2 md:px-0', className));
    }
  });

  it('server HTML: the lean box draws what the full one draws', () => {
    const { renderToString } = require('react-dom/server');
    mockScreen = [];
    __resetLeanEnvForTests();
    __resetLeanScreenForTests();
    useSearchStore.setState({ isOpenSuggestion: false, userSearchValue: '', city: ALL_CITIES } as any);
    const strip = (html: string) => html.replace(/<style>[\s\S]*?<\/style> /, '');
    const wrap = (el: ReactElement) => <QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>;
    const full = renderToString(wrap(<Suggestion searchHint="home" showPlasmicSuggestion className="!p-0" />));
    const lean = renderToString(wrap(<HomeSuggestion wrapperClassName={`${WRAPPER} !p-0`} />));
    expect(lean).toContain('<style>/* CSS snippet */');
    expect(strip(lean)).toBe(full);
  });
});

describe('text typed before the island hydrated', () => {
  const ssr = () => {
    const { renderToString } = require('react-dom/server');
    __resetLeanEnvForTests();
    __resetLeanScreenForTests();
    useSearchStore.setState({ isOpenSuggestion: false, userSearchValue: '', city: ALL_CITIES } as any);
    return renderToString(<HomeSuggestion wrapperClassName={WRAPPER} />);
  };
  const hydrateWith = async (typed: string, focused: boolean) => {
    const { hydrateRoot } = require('react-dom/client');
    const container = document.createElement('div');
    container.innerHTML = ssr();
    document.body.appendChild(container);
    const input = container.querySelector<HTMLInputElement>('#searchInput')!;
    input.value = typed;
    if (focused) {
      input.focus();
      input.setSelectionRange(1, 1);
    }
    mockEvents = [];
    setScreen();
    __resetLeanScreenForTests();
    retainIsland();
    let root: any;
    await act(async () => {
      root = hydrateRoot(container, <HomeSuggestion wrapperClassName={WRAPPER} />);
    });
    await wait(50);
    return {
      container,
      done: async () => {
        await act(async () => root.unmount());
        releaseIsland();
        container.remove();
        // the 600/900 ms typing timer and the requests of this box end before the next test
        await wait(1500);
        mockEvents = [];
      },
    };
  };

  it.each([
    ['phone', ['mobileOnly'], 'searchInput22'],
    ['desktop', [] as string[], 'searchInput'],
  ])('%s: the text, an open box, focus and caret are kept', async (_name, screen, field) => {
    mockScreen = screen;
    const { done } = await hydrateWith('قلب', true);
    try {
      await wait(1200);
      const input = document.getElementById(field) as HTMLInputElement;
      expect(input.value).toBe('قلب');
      expect(document.activeElement).toBe(input);
      expect([input.selectionStart, input.selectionEnd]).toEqual([1, 1]);
      // the box is open, as after a tap
      expect(document.getElementById('suggestionContent')).toBeTruthy();
      // as if tapped and typed after hydration: the open event (phone) and GrowthBook `search_query`, queued until the
      // providers run
      preloadIslandParts();
      ensureDeferredContexts(); // the tests do not wait for the quiet moment
      await waitFor(() => expect(__queuedForTests()).toEqual([]));
      await wait(20);
      if (screen.length) expect(mockEvents.some(e => e.includes('"event_type":"suggestion_open"'))).toBe(true);
      else expect(mockEvents).toContain('clarity:set,searchBoxOpen,opened');
      expect(mockEvents.some(e => e.startsWith('gb.setAttributes:') && e.includes('"search_query":"قلب"'))).toBe(true);
      await waitFor(() => expect(mockEvents.some(e => e.includes('slim_clinic_query_su?query=قلب&'))).toBe(true));
    } finally {
      await done();
    }
  });

  it('nothing typed, not focused: nothing happens', async () => {
    mockScreen = ['mobileOnly'];
    const { done } = await hydrateWith('', false);
    try {
      await wait(1000);
      expect(document.getElementById('suggestionContent')).toBeNull();
      expect(__queuedForTests()).toEqual([]);
      expect(mockEvents.filter(e => !e.startsWith('useSearchSuggestion:'))).toEqual([]);
    } finally {
      await done();
    }
  });
});
