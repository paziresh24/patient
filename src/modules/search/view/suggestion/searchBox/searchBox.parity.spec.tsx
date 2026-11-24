/**
 * The plain-React search box must do exactly what PlasmicSearch did (docs/performance.md §۳.۲۷). Every scenario below
 * runs twice through the real `Suggestion` — once with the generated PlasmicSearch (`plasmicSearchComponent`, the
 * test seam) and once with the native box — and the two runs must produce the same record: DOM at each checkpoint
 * (portal included; every CSS module is mocked so a class carries the file it came from), focus, Splunk / Clarity /
 * GrowthBook calls with their payloads, requests (URL, params, headers), router pushes and route changes, the search
 * store, cookies, localStorage `history` and sessionStorage.
 *
 * Class names: next/jest maps every CSS module to one key-echoing proxy, so the DOM compares class *keys*; that each
 * key is read from the same CSS module file as in the generated component is checked separately (last test).
 */
import { TextEncoder, TextDecoder } from 'util';
(global as any).TextEncoder = TextEncoder;
(global as any).TextDecoder = TextDecoder;
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { ReactElement, useState } from 'react';

let mockEvents: string[] = [];
const log = (entry: string) => mockEvents.push(entry);
let mockScreen: string[] = [];
let mockNewHome = false;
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
jest.mock('@/common/apis/services/search/suggestion', () => ({ useSearchSuggestion: () => ({ data: [] }) }));
jest.mock('@/common/hooks/useResponsive', () => ({ __esModule: true, default: () => ({ isMobile: mockScreen.length > 0 }) }));
jest.mock('@/common/hooks/useVirtualBack', () => ({ __esModule: true, default: () => ({ neutralizeBack: jest.fn() }) }));
jest.mock('@/common/hooks/useLockScroll', () => ({ __esModule: true, default: () => ({ lockScroll: jest.fn(), openScroll: jest.fn() }) }));
jest.mock('@growthbook/growthbook-react', () => ({
  ...jest.requireActual('@growthbook/growthbook-react'),
  useFeatureIsOn: (name: string) => (name === 'apphome::new-home' ? mockNewHome : false),
}));
jest.mock('@/common/fragment', () => ({ Fragment: () => null }));
jest.mock('@/common/utils/isPwa', () => ({ isPWA: () => false }));
jest.mock('@/common/utils/isNativeWebView', () => ({ isNativeWebView: () => false }));
jest.mock('@/common/hooks/useCustomize', () => ({ __esModule: true, default: (select: any) => select({ customize: {} }) }));
jest.mock('@/common/fragment/fragment2', () => {
  const attrs = (name: string) => ({
    'data-fragment-component-id': name === 'SearchInput' ? 'd_qMEJ14UZf0' : '',
    'data-fragment-project-id': name === 'SearchInput' ? 'sMdpLWyxbzDCruwMRffW2m' : '',
    'data-fragment-component': name,
  });
  return {
    fragmentDataAttributes: attrs,
    Fragment2: ({ name, Component, args, variants }: any) => <Component {...attrs(name)} {...args} {...variants} />,
  };
});
// The global contexts the box talks to (same shape as PlasmicGlobalContextsProvider): every action is recorded.
jest.mock('../../../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider', () => {
  const { GlobalActionsProvider, DataProvider } = jest.requireActual('@plasmicapp/host');
  const splunk = {
    sendLog: async (...args: any[]) => {
      mockEvents.push(`splunk:${JSON.stringify(args)}`);
    },
  };
  const growthbook = {
    setAttributes: async (...args: any[]) => {
      mockEvents.push(`gb.setAttributes:${JSON.stringify(args)}`);
    },
  };
  return {
    __esModule: true,
    default: ({ children }: any) => (
      <DataProvider name="auth" data={{ info: { id: 'user-7' } }}>
        <DataProvider name="Fragment" data={{ apiConfig: {} }}>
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
// The dialog shell is the site's own component in both boxes; a stand-in that shows what it was given.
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
// Instant results stay the Plasmic subtree (flag-gated); what matters is when and with what it is rendered.
jest.mock('.plasmic/SearchResultSimple', () => ({
  __esModule: true,
  default: (props: any) => <div data-testid="instant-results" data-props={JSON.stringify(props)} />,
}));

// eslint-disable-next-line import/first
import axios from 'axios';
// eslint-disable-next-line import/first
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line import/first
import PlasmicSearch from '.plasmic/plasmic/paziresh_24_search/PlasmicSearch';
// eslint-disable-next-line import/first
import { useSearchStore } from '../../../store/search';
// eslint-disable-next-line import/first
import { Suggestion } from '../suggestion';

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

/** Class order inside one attribute does not change a style; React's/Radix's generated ids are positional. */
const normalize = (html: string) =>
  html
    .replace(/class="([^"]*)"/g, (_m, c: string) => `class="${c.split(/\s+/).filter(Boolean).sort().join(' ')}"`)
    .replace(/:r[0-9a-z]+:/g, ':r:');

type Page = 'home' | 'apphome' | 'search' | 'header';
type Scenario = {
  page?: Page;
  url?: string;
  query?: Record<string, string>;
  store?: Record<string, unknown>;
  session?: Record<string, string>;
  gesture: (snap: (label: string) => void) => Promise<void> | void;
};

/** The page around the box: a recent-search chip on the home pages; the header button's props on `header`. */
const PageAround = ({ page, native }: { page: Page; native: boolean }) => {
  const [defaultInputValue, setDefaultInputValue] = useState('');
  const impl = native ? {} : { plasmicSearchComponent: PlasmicSearch };
  if (page === 'header') return <Suggestion showPlasmicSuggestion overlay autoFocus defaultOpen {...impl} />;
  if (page === 'search') return <Suggestion showPlasmicSuggestion overlay {...impl} />;
  return (
    <>
      <Suggestion
        searchHint={page === 'home' ? 'home' : 'keep'}
        showPlasmicSuggestion
        defaultInputValue={defaultInputValue}
        setDefaultInputValue={setDefaultInputValue}
        {...impl}
      />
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

const run = async (native: boolean, scenario: Scenario) => {
  const { page = 'home', url = '/', query = {}, store = {}, session = {}, gesture } = scenario;
  mockEvents = [];
  window.history.replaceState(null, '', url);
  mockRouter.pathname = page === 'search' ? '/s/[[...params]]' : page === 'apphome' ? '/apphome' : page === 'header' ? '/dr/[slug]' : '/';
  mockRouter.query = query;
  mockRouter.asPath = url;
  mockRouter.push = (to: string) => mockEvents.push(`push:${to}`);
  document.cookie.split(';').forEach(c => (document.cookie = `${c.split('=')[0].trim()}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`));
  document.cookie = 'terminal_id=term-42; path=/';
  window.localStorage.clear();
  window.sessionStorage.clear();
  Object.entries(session).forEach(([k, v]) => window.sessionStorage.setItem(k, v));
  useSearchStore.setState({ isOpenSuggestion: false, userSearchValue: '', city: ALL_CITIES, geoLocation: undefined, ...store } as any);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const snaps: Record<string, unknown>[] = [];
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
      <PageAround page={page} native={native} />
    </QueryClientProvider>,
  );
  await wait(80);
  snap('mounted');
  await gesture(snap);
  await wait(1100); // 600/900 ms typing debounce, 500 ms clarity, the requests
  snap('settled');
  view.unmount();
  view.container.remove();
  queryClient.clear();
  return snaps;
};

const closedInput = () => ($<HTMLInputElement>('#searchInput23') ?? $<HTMLInputElement>('#searchInput'))!;
const openInput = () => ($<HTMLInputElement>('#searchInput22') ?? $<HTMLInputElement>('#searchInput'))!;
const tap = async (element: Element) => {
  fireEvent.pointerDown(element);
  fireEvent.mouseDown(element);
  (element as HTMLElement).focus?.();
  fireEvent.mouseUp(element);
  fireEvent.click(element);
  // past the desktop Clarity tag (500 ms after the open) and the first suggestions, so what follows has a fixed order
  await wait(560);
};
const type = async (text: string) => {
  for (let i = 1; i <= text.length; i++) {
    fireEvent.change(openInput(), { target: { value: text.slice(0, i) } });
    await wait(5);
  }
};
const city = () => $('[class*="freeBox__gfDby"]')!;

const same = async (scenario: Scenario) => {
  const plasmic = await run(false, scenario);
  const native = await run(true, scenario);
  // compare as text, one event / one tag per line, for a readable diff
  const text = (snaps: Record<string, any>[]) =>
    snaps
      .map(({ dom, events, ...rest }) =>
        [
          JSON.stringify(rest),
          ...events.map((e: string) => `  event ${e.replace(/,"userAgent":"[^"]*"/, '')}`),
          ...dom.split('><').map((t: string) => `  <${t}>`),
        ].join('\n'),
      )
      .join('\n');
  if (process.env.SEARCH_PARITY_DUMP && text(native) !== text(plasmic)) {
    require('fs').writeFileSync(`${process.env.SEARCH_PARITY_DUMP}.plasmic.txt`, text(plasmic));
    require('fs').writeFileSync(`${process.env.SEARCH_PARITY_DUMP}.native.txt`, text(native));
  }
  expect(text(native)).toBe(text(plasmic));
  return native;
};
const lastEvents = (snaps: Awaited<ReturnType<typeof same>>) => snaps[snaps.length - 1].events as string[];

jest.setTimeout(60000);
// These specs compare two implementations at fixed real-time moments (debounces of 350 ms and 2 s). On a loaded
// CI runner a moment can land a few ms apart in one of the runs; a real difference repeats on every attempt and
// still fails, a timing slip does not.
jest.retryTimes(2, { logErrorsBeforeRetry: true });

beforeEach(() => {
  mockNewHome = false;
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
])('search box, %s: native = PlasmicSearch', (_name, screen) => {
  beforeEach(() => {
    mockScreen = screen;
  });
  const isPhone = screen.length > 0;

  it('closed box (home, app home layout, around me, a URL text)', async () => {
    await same({ gesture: () => undefined });
    mockNewHome = true;
    await same({ page: 'apphome', gesture: () => undefined });
    await same({
      store: { city: { ...ALL_CITIES, id: '10', name: 'تهران', en_slug: 'tehran', is_aroundme: true } },
      gesture: () => undefined,
    });
    await same({ page: 'search', url: '/s/?text=%D9%82%D9%84%D8%A8', query: { text: 'قلب' }, gesture: () => undefined });
  });

  it('tap on the text: opens, loads the popular queries, the same open events', async () => {
    const snaps = await same({
      gesture: async snap => {
        await tap(closedInput());
        snap('opened');
        await wait(100);
        snap('suggestions loaded');
      },
    });
    const events = lastEvents(snaps);
    expect(
      events.some(e => e.startsWith('GET https://apigw.paziresh24.com/v1/searchia-api/v2/qs/index/slim_clinic_query_su?query=&')),
    ).toBe(true);
    expect(events.some(e => e.includes('"event_type":"suggestion_view"'))).toBe(true);
    if (isPhone) expect(events.some(e => e.includes('"event_type":"suggestion_open"'))).toBe(true);
    else expect(events).toContain('clarity:set,searchBoxOpen,opened');
  });

  it('typing: debounce, GrowthBook search_query per key, the typed suggestions, × and the back arrow', async () => {
    await same({
      gesture: async snap => {
        await tap(closedInput());
        await wait(100);
        await type('قلب');
        snap('typed');
        // Not a fixed sleep: under CI load the typed suggestions can take longer than 1 s to render, and
        // `suggestion_view` is debounced 2 s — wait for the rows, then past the debounce, in both runs.
        await waitFor(() => expect($$('#suggestionContent [class*="searchContentSuggestion"]').length).toBeGreaterThan(0), {
          timeout: 15000,
        });
        await wait(2100);
        snap('typed suggestions');
        fireEvent.click($('[class*="svg__iia8L"]')!); // ×
        // Compare the settled state, not the first 20 ms: both boxes use the same ApiRequest + react-query cache,
        // so whether the previous rows or the spinner show in that instant depends on cache freshness (timing),
        // which differs between the two sequential runs on a loaded CI runner.
        await waitFor(() => expect($$('#suggestionContent [class*="searchContentSuggestion"]').length).toBeGreaterThan(0), {
          timeout: 15000,
        });
        await wait(2100);
        snap('cleared');
        await type('zzz');
        // same as above: wait for the row with the typed text, then past the 2 s suggestion_view debounce
        await waitFor(() => expect($('#suggestionContent')?.textContent).toContain('zzz'), { timeout: 15000 });
        await wait(2100);
        snap('no suggestion: the typed text is the row');
        fireEvent.click($$('[class*="svg__wUsh"]').pop()!); // back arrow of the open field
        await wait(50);
        snap('back');
      },
    });
  });

  it('clicking a suggestion row: history, URL, closes and tells the store', async () => {
    const snaps = await same({
      store: { city: { ...ALL_CITIES, id: '10', name: 'تهران', en_slug: 'tehran' } },
      gesture: async snap => {
        await tap(closedInput());
        await wait(100);
        fireEvent.click($$('#suggestionContent .freeBox')[1]);
        await wait(50);
        snap('chosen');
      },
    });
    expect(lastEvents(snaps)).toContain('push:/s/tehran/?text=معده درد&ref=search_suggestion_box_qs');
  });

  it('Enter keeps the page params but the page number, strips legacy ones, stores history', async () => {
    const snaps = await same({
      page: 'search',
      url: '/s/tehran/cardiovascular/?sort=x&page=3&semantic_search=1&ref=old',
      query: {},
      store: { city: { ...ALL_CITIES, id: '10', name: 'تهران', en_slug: 'tehran' } },
      gesture: async snap => {
        await tap(closedInput());
        await wait(100);
        await type('دیسک کمر');
        fireEvent.keyDown(openInput(), { key: 'Enter', code: 'Enter' });
        await wait(50);
        snap('entered');
      },
    });
    expect(lastEvents(snaps).filter(e => e.startsWith('push:'))).toEqual([
      'push:/s/tehran/?sort=x&text=%D8%AF%DB%8C%D8%B3%DA%A9+%DA%A9%D9%85%D8%B1&ref=search_suggestion_box',
    ]);
  });

  it('the search icon of the closed box', async () => {
    await same({
      url: '/?utm=1&page=2',
      store: { userSearchValue: 'سردرد', city: { ...ALL_CITIES, id: '10', name: 'تهران', en_slug: 'tehran' } },
      gesture: async () => {
        fireEvent.click($('svg.lucide-search')!);
        await wait(20);
      },
    });
  });

  it('overlay click closes (search page, dimmed overlay)', async () => {
    await same({
      page: 'search',
      url: '/s/',
      gesture: async snap => {
        await tap(closedInput());
        snap('open');
        if (!isPhone) fireEvent.click($('.overlay')!);
        await wait(50);
      },
    });
  });

  it('keyboard focus: focus-visible styles, does not open (only a click opens)', async () => {
    const snaps = await same({
      gesture: async snap => {
        fireEvent.keyDown(document.body, { key: 'Tab', code: 'Tab' });
        act(() => closedInput().focus());
        await wait(20);
        snap('focused by keyboard');
        fireEvent.keyDown(closedInput(), { key: 'a', code: 'KeyA' });
        await wait(20);
      },
    });
    const focused = snaps.find(s => s.label === 'focused by keyboard') as any;
    expect(focused.dom).toContain('root___focusVisibleWithin');
    expect(focused.store.isOpenSuggestion).toBe(false);
  });

  it('recent search opens the box with its text', async () => {
    await same({
      gesture: async snap => {
        fireEvent.click($('[data-testid="recent"]')!);
        await wait(100);
        snap('opened by recent search');
      },
    });
  });

  it('header button (defaultOpen + overlay): opens on mount, typing, a click on the text', async () => {
    await same({
      page: 'header',
      gesture: async snap => {
        await wait(100);
        snap('open from the store');
        await type('قلب');
        await wait(1000);
        snap('typed');
        fireEvent.click(openInput());
        await wait(50);
      },
    });
  });

  it('session recovery (back from instant results) opens with the saved text and forgets it', async () => {
    await same({
      session: { p24_search_recovery_text: JSON.stringify({ text: 'ارتوپد' }) },
      gesture: async () => {
        await wait(100);
      },
    });
  });

  it('GrowthBook ready: attributes side effect; instant results only with the flag', async () => {
    mockGrowthbook = { isReady: true, features: { is_instant_search_enabled: true }, attributes: { id: 't-1' } };
    const snaps = await same({
      gesture: async snap => {
        await tap(closedInput());
        await wait(100);
        await type('قلب');
        await wait(1000);
        snap('instant results');
      },
    });
    const shown = snaps.find(s => s.label === 'instant results') as any;
    expect(shown.dom).toContain('data-testid="instant-results"');
    expect(shown.dom).toContain('&quot;inputValue&quot;:&quot;قلب&quot;');
    expect(shown.events.some((e: string) => e.includes('"url":"http://localhost/"') && e.includes('"user_id":"user-7"'))).toBe(true);
    // without the flag: never rendered (and never downloaded)
    mockGrowthbook = { isReady: true, features: {}, attributes: { id: 't-1' } };
    const off = await same({
      gesture: async () => {
        await tap(closedInput());
        await wait(100);
        await type('قلب');
        await wait(1000);
      },
    });
    expect(off.every((s: any) => !s.dom.includes('instant-results'))).toBe(true);
  });

  it('remounts on the URL text (search page key)', async () => {
    await same({
      page: 'search',
      url: '/s/?text=a',
      query: { text: 'a' },
      gesture: async snap => {
        mockRouter.query = { text: 'b' };
        act(() => useSearchStore.setState({ userSearchValue: 'b' } as any));
        await wait(50);
        snap('new text');
      },
    });
  });

  it('city picker: provinces → cities → a city; the list is first requested when the dialog first opens', async () => {
    const snaps = await same({
      page: 'apphome',
      gesture: async snap => {
        fireEvent.pointerDown(city());
        fireEvent.click(city());
        await waitFor(() => expect($('[role="dialog"]')).toBeTruthy());
        snap('dialog');
        await waitFor(() => expect($$('.freeBox__lz0M0').length).toBeGreaterThan(0));
        await wait(20);
        snap('provinces');
        fireEvent.click($$('.freeBox__lz0M0')[0]);
        await wait(20);
        snap('cities of a province');
        fireEvent.click($('[class*="freeBox__vAodt"]')!);
        await wait(20);
        snap('back to provinces');
        fireEvent.click($$('.freeBox__lz0M0')[0]);
        await wait(20);
        fireEvent.click($$('.freeBox__lz0M0')[1]);
        await wait(50);
        snap('city chosen');
        fireEvent.click(city());
        await waitFor(() => expect($('[role="dialog"]')).toBeTruthy());
        await wait(100);
        snap('reopened');
      },
    });
    const chosen = snaps.find(s => s.label === 'city chosen') as any;
    expect(chosen.store.city).toMatchObject({ id: '11', name: 'شهریار', en_slug: 'shahriar' });
    expect(decodeURIComponent(chosen.cookie)).toContain('"en_slug":"shahriar"');
    expect(chosen.dom).not.toContain('role="dialog"');
    expect(chosen.events.some((e: string) => e.startsWith('changeRoute:{"params":{"city":"shahriar"}'))).toBe(true);
    // the city list is first requested when the dialog first opens; each later open shows the cached list and
    // refetches it (the dialog body remounts; react-query staleTime 0) — in both boxes
    expect((snaps.find(s => s.label === 'mounted') as any).events.some((e: string) => e.includes('baseinfo'))).toBe(false);
    expect(lastEvents(snaps).filter(e => e.includes('/clinic/v2/baseinfo')).length).toBe(2);
    expect((snaps.find(s => s.label === 'mounted') as any).events).toEqual([]);
  });

  it('city picker: search, all cities, around me, close', async () => {
    await same({
      page: 'search',
      url: '/s/tehran/',
      query: { city_id: '10' },
      store: { city: { ...ALL_CITIES, id: '10', name: 'تهران', en_slug: 'tehran', province_id: '1' } },
      gesture: async snap => {
        fireEvent.click(city());
        await waitFor(() => expect($('input[name="search"]')).toBeTruthy());
        await wait(100);
        fireEvent.change($('input[name="search"]')!, { target: { value: 'شهر' } });
        await wait(20);
        snap('filtered');
        fireEvent.click($('[class*="freeBox__urbAk"]')!); // همه شهرها
        await wait(50);
        snap('all cities');
        fireEvent.click(city());
        await waitFor(() => expect($('[role="dialog"]')).toBeTruthy());
        await wait(50);
        fireEvent.click($('[role="dialog"] button[type="button"]')!); // اطراف من
        await wait(50);
        snap('around me');
        expect(useSearchStore.getState().city).toMatchObject({ is_aroundme: true });
        fireEvent.click(city());
        await waitFor(() => expect($('[role="dialog"]')).toBeTruthy());
        fireEvent.click($('[data-testid="dialog-close"]')!);
        await wait(20);
      },
    });
  });
});

describe('server HTML', () => {
  it('is the same as the Plasmic box (desktop tree), class order included', () => {
    const { renderToString } = require('react-dom/server');
    mockScreen = [];
    const { DataProvider } = jest.requireActual('@plasmicapp/host');
    const { SearchBox } = require('./fullSearchBox');
    const cases = [{}, { isAroundMe: true }, { searchPlaceholder: 'متخصص قلب', searchPlaceholderAnimated: true }, { hasOverlay: true }];
    const attrs = {
      'data-fragment-component-id': 'd_qMEJ14UZf0',
      'data-fragment-project-id': 'sMdpLWyxbzDCruwMRffW2m',
      'data-fragment-component': 'SearchInput',
    };
    for (const c of cases) {
      const wrap = (el: ReactElement) => (
        <DataProvider name="Growthbook" data={{ isReady: false, features: {}, attributes: {} }}>
          {el}
        </DataProvider>
      );
      const plasmic = renderToString(wrap(<PlasmicSearch {...(attrs as any)} selectedCity={ALL_CITIES} isFocus={false} {...c} />));
      const native = renderToString(wrap(<SearchBox {...attrs} selectedCity={ALL_CITIES} isFocus={false} {...c} />));
      expect(native).toBe(plasmic);
    }
  });

  // /s/?text=… : the hidden URL-text node is empty on the server, so the hydration render must be empty too —
  // otherwise React #418/#423 and the whole page is re-rendered on the client (live 2026-11-24, /s/lordegan/?text=قلب).
  it('hydrates a /s/?text=… page without a mismatch, the URL text right after', async () => {
    const { renderToString } = require('react-dom/server');
    const { hydrateRoot } = require('react-dom/client');
    mockScreen = [];
    window.history.replaceState(null, '', '/s/lordegan/?text=%D9%82%D9%84%D8%A8');
    const { DataProvider } = jest.requireActual('@plasmicapp/host');
    const { SearchBox } = require('./fullSearchBox');
    const box = (
      <DataProvider name="Growthbook" data={{ isReady: false, features: {}, attributes: {} }}>
        <SearchBox
          data-fragment-component-id="d_qMEJ14UZf0"
          data-fragment-project-id="sMdpLWyxbzDCruwMRffW2m"
          data-fragment-component="SearchInput"
          selectedCity={ALL_CITIES}
          isFocus={false}
        />
      </DataProvider>
    );
    const html = renderToString(box);
    expect(html).not.toContain('قلب');
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    const recoverable: unknown[] = [];
    const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    let root: any;
    await act(async () => {
      root = hydrateRoot(host, box, { onRecoverableError: (e: unknown) => recoverable.push(e) });
    });
    const mismatches = errors.mock.calls.filter(c => /did not match|Expected server HTML|Hydration failed|while hydrating/i.test(String(c[0])));
    errors.mockRestore();
    expect(recoverable).toEqual([]);
    expect(mismatches).toEqual([]);
    expect(host.textContent).toContain('قلب');
    act(() => root.unmount());
    host.remove();
    window.history.replaceState(null, '', '/');
  });
});

describe('class provenance', () => {
  /** Every `x.key` the native box reads from a CSS module must be read from that very file by the generated components
   * too — the DOM test above compares keys only (one proxy for all modules under next/jest). */
  it('each class key comes from the same CSS module as in the generated components', () => {
    const fs = require('fs');
    const path = require('path');
    const root = path.resolve(__dirname, '../../../../../..');
    // the keys the generated components read from each CSS module (variant classes without a rule included)
    const generated = [
      'paziresh_24_search/PlasmicSearch.tsx',
      'paziresh_24_search/PlasmicSearchInput.tsx',
      'paziresh_24_search/PlasmicSearchTextInput.tsx',
      'paziresh_24_search/PlasmicSearchResultQs.tsx',
      'paziresh_24_search/PlasmicSearchContentSuggestion.tsx',
      'paziresh_24_search/PlasmicLocationView.tsx',
      'paziresh_24_search/PlasmicLocationList.tsx',
      'paziresh_24_search/PlasmicListItem.tsx',
      'paziresh_24_factor/PlasmicTextInput.tsx',
      'fragment_design_system/PlasmicButton.tsx',
    ];
    const generatedKeys = new Map<string, Set<string>>();
    for (const g of generated) {
      const file = path.join(root, '.plasmic/plasmic', g);
      const source: string = fs.readFileSync(file, 'utf8');
      for (const [, name, rel] of Array.from(source.matchAll(/import (\w+) from "(\.{1,2}\/[^"]+\.module\.css)"/g))) {
        const cssPath = path.relative(root, path.resolve(path.dirname(file), rel));
        const keys = generatedKeys.get(cssPath) ?? new Set<string>();
        Array.from(source.matchAll(new RegExp(`\\b${name}(?:\\.([A-Za-z0-9_]+)|\\[["']([^"']+)["']\\])`, 'g'))).forEach(m =>
          keys.add(m[1] ?? m[2]),
        );
        generatedKeys.set(cssPath, keys);
      }
    }
    for (const file of ['searchBox.tsx', 'searchBoxInput.tsx', 'searchBoxSuggestions.tsx', 'searchBoxCityDialog.tsx']) {
      const source: string = fs.readFileSync(path.join(__dirname, file), 'utf8');
      const imports = Array.from(source.matchAll(/import (\w+) from '(\.plasmic\/[^']+\.module\.css)'/g));
      expect(imports.length).toBeGreaterThan(0);
      for (const [, name, cssPath] of imports) {
        const allowed = generatedKeys.get(cssPath) ?? new Set<string>();
        const keys = new Set(Array.from(source.matchAll(new RegExp(`\\b${name}\\.([A-Za-z0-9_]+)`, 'g'))).map(m => m[1]));
        const missing = Array.from(keys).filter(key => !allowed.has(key));
        expect({ file, cssPath, missing }).toEqual({ file, cssPath, missing: [] });
      }
    }
  });
});
