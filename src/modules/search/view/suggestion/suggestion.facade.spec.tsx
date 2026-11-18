/**
 * Home search box facade (docs/performance.md §۳.۲۳): the closed box is plain React; the Plasmic box is loaded on
 * the first intent and then must behave as if it had been there from the start. Each gesture below runs twice —
 * on today's box (Plasmic mounted from the start) and on the facade — and the two must send the same events
 * (Splunk, Clarity, GrowthBook attributes, navigation) and end in the same state (open, focus, text).
 */
import { TextEncoder, TextDecoder } from 'util';
(global as any).TextEncoder = TextEncoder;
(global as any).TextDecoder = TextDecoder;
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { useState } from 'react';

let mockEvents: string[] = [];
let mockPlasmicSearchLoaded = false;
let mockScreen: string[] = [];

jest.mock('.plasmic/plasmic/paziresh_24_search/PlasmicSearch', () => {
  mockPlasmicSearchLoaded = true;
  return jest.requireActual('.plasmic/plasmic/paziresh_24_search/PlasmicSearch');
});
jest.mock('.plasmic/plasmic/fragment_icons/PlasmicGlobalVariant__Screen', () => ({ useScreenVariants: () => mockScreen }));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock('next/router', () => ({
  useRouter: () => ({ push: (url: string) => mockEvents.push(`push:${url}`), query: {}, asPath: '/', pathname: '/', isReady: true }),
}));
jest.mock('../../hooks/useSearchRouter', () => ({ useSearchRouter: () => ({ pathname: '/', query: {}, asPath: '/' }) }));
jest.mock('../../hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute: jest.fn() }) }));
jest.mock('../../hooks/useSearch', () => ({ useSearch: () => ({ selectedFilters: {}, searchCity: {} }) }));
jest.mock('@/common/apis/services/search/suggestion', () => ({ useSearchSuggestion: () => ({ data: [] }) }));
jest.mock('@/common/hooks/useResponsive', () => ({ __esModule: true, default: () => ({ isMobile: false }) }));
jest.mock('@/common/hooks/useVirtualBack', () => ({ __esModule: true, default: () => ({ neutralizeBack: jest.fn() }) }));
jest.mock('@/common/hooks/useLockScroll', () => ({ __esModule: true, default: () => ({ lockScroll: jest.fn(), openScroll: jest.fn() }) }));
jest.mock('@growthbook/growthbook-react', () => ({ ...jest.requireActual('@growthbook/growthbook-react'), useFeatureIsOn: () => false }));
jest.mock('@/common/fragment', () => ({ Fragment: () => null }));
jest.mock('@/common/utils/isPwa', () => ({ isPWA: () => false }));
jest.mock('@/common/utils/isNativeWebView', () => ({ isNativeWebView: () => false }));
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
// The global contexts the box talks to: Splunk and GrowthBook actions, GrowthBook data.
jest.mock('../../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider', () => {
  const { GlobalActionsProvider, DataProvider } = jest.requireActual('@plasmicapp/host');
  const splunk = { sendLog: async (data: any) => mockEvents.push(`splunk:${data.event_type}:is_application=${data.is_application}`) };
  const growthbook = { setAttributes: async (attrs: any) => mockEvents.push(`gb:search_query=${attrs?.search_query}`) };
  return {
    __esModule: true,
    default: ({ children }: any) => (
      <GlobalActionsProvider contextName="Splunk" actions={splunk}>
        <GlobalActionsProvider contextName="GrowthbookGlobalContext" actions={growthbook}>
          <DataProvider name="Growthbook" data={{ isReady: false, features: {}, attributes: {} }}>
            {children}
          </DataProvider>
        </GlobalActionsProvider>
      </GlobalActionsProvider>
    ),
  };
});
jest.mock('../../components/suggestion/searchBar', () => ({ __esModule: true, default: () => null }));
// The open box's contents and the city picker: stand-ins that show they are there.
jest.mock('.plasmic/SearchResultQs', () => ({ __esModule: true, default: () => <div data-testid="suggestion-list" /> }));
jest.mock('.plasmic/SearchResultSimple', () => ({ __esModule: true, default: () => null }));
jest.mock('.plasmic/Dialog', () => ({ __esModule: true, default: ({ open }: any) => (open ? <div data-testid="city-dialog" /> : null) }));
jest.mock('.plasmic/LocationView', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/fragment/components/api-request', () => ({ ApiRequest: () => null }));
jest.mock('@/common/fragment/components/portal', () => ({ Portal: ({ children }: any) => <div data-testid="portal">{children}</div> }));

// eslint-disable-next-line import/first
import { useSearchStore } from '../../store/search';
// eslint-disable-next-line import/first
import { searchBoxModule, Suggestion } from './suggestion';

const wait = (ms: number) => act(() => new Promise(resolve => setTimeout(resolve, ms)));
const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector);

/** The home page around the box: its own default text, and a recent-search chip that opens the box with a text. */
const Home = ({ facade }: { facade: boolean }) => {
  const [defaultInputValue, setDefaultInputValue] = useState('');
  return (
    <>
      <Suggestion
        searchHint="home"
        showPlasmicSuggestion
        searchFacade={facade}
        defaultInputValue={defaultInputValue}
        setDefaultInputValue={setDefaultInputValue}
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

const isPlasmic = () => !!$('[data-fragment-component="SearchInput"]') && !$('[data-search-facade]');
const state = () => ({
  open: !!$('[data-testid="suggestion-list"]'),
  focused: document.activeElement?.id || document.activeElement?.tagName,
  values: Array.from(document.querySelectorAll<HTMLInputElement>('input[name="searchInput"]')).map(i => `${i.id}=${i.value}`),
  cityDialog: !!$('[data-testid="city-dialog"]'),
  storeOpen: useSearchStore.getState().isOpenSuggestion,
});

/** Mounts the home, waits for the box, runs `gesture`, lets debounce/clarity timers run, returns what happened. */
const run = async (facade: boolean, gesture: () => void | Promise<void>) => {
  mockEvents = [];
  useSearchStore.setState({ isOpenSuggestion: false, userSearchValue: '' } as any);
  const view = render(<Home facade={facade} />);
  await waitFor(() => expect($('input[name="searchInput"]')).toBeTruthy());
  if (!facade) await waitFor(() => expect(isPlasmic()).toBe(true));
  await gesture();
  await waitFor(() => expect(isPlasmic()).toBe(true));
  await wait(1100); // 600/900 ms typing debounce, 500 ms clarity
  const result = { events: [...mockEvents], ...state() };
  view.unmount();
  return result;
};

const closedInput = () => ($<HTMLInputElement>('#searchInput23') ?? $<HTMLInputElement>('#searchInput'))!;
/** A tap: pointer down (warms the download), the input takes focus, the click opens. */
const tap = (element: Element) => {
  fireEvent.pointerDown(element);
  (element as HTMLElement).focus?.();
  fireEvent.click(element);
};
/** Keys go where the focus is — the facade's input, or the real box's once it has taken over. */
const focusedInput = () =>
  (document.activeElement as HTMLInputElement)?.name === 'searchInput' ? (document.activeElement as HTMLInputElement) : closedInput();
const type = (text: string) => fireEvent.change(focusedInput(), { target: { value: text } });
const pressEnter = () => fireEvent.keyDown(focusedInput(), { key: 'Enter', code: 'Enter' });

jest.setTimeout(30000);

beforeEach(() => {
  (window as any).clarity = (...args: string[]) => mockEvents.push(`clarity:${args.join(',')}`);
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe('home search box facade', () => {
  it('the home renders without the Plasmic search box module; the first intent loads it', async () => {
    mockScreen = ['mobileOnly'];
    useSearchStore.setState({ isOpenSuggestion: false } as any);
    const view = render(<Home facade />);
    await wait(50);
    expect(mockPlasmicSearchLoaded).toBe(false);
    expect(isPlasmic()).toBe(false);
    fireEvent.pointerDown(closedInput());
    await waitFor(() => expect(mockPlasmicSearchLoaded).toBe(true));
    // a pointer contact alone (a scroll that starts on the box) only downloads it
    expect(isPlasmic()).toBe(false);
    view.unmount();
  });

  it('keeps the attributes e2e, analytics and the hint rely on', () => {
    mockScreen = [];
    const view = render(<Home facade />);
    const root = $('[data-fragment-component="SearchInput"]')!;
    expect(root.getAttribute('data-fragment-component-id')).toBe('d_qMEJ14UZf0');
    expect(root.getAttribute('data-fragment-project-id')).toBe('sMdpLWyxbzDCruwMRffW2m');
    const input = $<HTMLInputElement>('#searchInput')!;
    expect(input.name).toBe('searchInput');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('data-clarity-unmask')).toBe('true');
    expect(input.placeholder).toBe('نام بیماری، تخصص، پزشک، بیمارستان و ...');
    expect(root.textContent).toContain('شهرها');
    view.unmount();
    mockScreen = ['mobileOnly'];
    render(<Home facade />);
    expect($<HTMLInputElement>('#searchInput23')!.placeholder).toBe('بیماری، تخصص، پزشک، بیمارستان و ...');
  });

  describe.each([
    ['mobile', ['mobileOnly'], 'already downloaded'],
    ['mobile', ['mobileOnly'], 'still downloading'],
    ['desktop', [] as string[], 'already downloaded'],
    ['desktop', [] as string[], 'still downloading'],
  ])('%s, box %s: the facade does what today’s box does', (_name, screen, download) => {
    beforeEach(() => {
      mockScreen = screen;
    });

    const same = async (gesture: () => void | Promise<void>, check?: (r: Awaited<ReturnType<typeof run>>) => void) => {
      const today = await run(false, gesture);
      // «still downloading»: the gesture lands on the facade and is replayed once the module arrives (a tick later)
      searchBoxModule.loaded = download === 'already downloaded';
      const facade = await run(true, gesture);
      expect(facade).toEqual(today);
      check?.(facade);
      return facade;
    };

    it('tap on the text opens it, with the same open events and focus', async () => {
      await same(
        () => tap(closedInput()),
        r => {
          expect(r.open).toBe(true);
          if (screen.length) expect(r.events).toContain('splunk:suggestion_open:is_application=true');
          else expect(r.events).toContain('clarity:set,searchBoxOpen,opened');
          expect(r.focused).toBe(screen.length ? 'searchInput22' : 'searchInput');
        },
      );
    });

    it('text typed right after the tap is not lost', async () => {
      await same(
        () => {
          tap(closedInput());
          type('قلب');
        },
        r => {
          expect(r.values.some(v => v.endsWith('=قلب'))).toBe(true);
          expect(r.events).toContain('gb:search_query=قلب');
        },
      );
    });

    it('Enter goes to the same search URL', async () => {
      await same(
        () => {
          closedInput().focus();
          type('دیسک کمر');
          pressEnter();
        },
        r =>
          expect(r.events.filter(e => e.startsWith('push:'))).toEqual([
            'push:/s/?text=%D8%AF%DB%8C%D8%B3%DA%A9+%DA%A9%D9%85%D8%B1&ref=search_suggestion_box',
          ]),
      );
    });

    it('the city opens the city picker', async () => {
      await same(
        () => {
          fireEvent.click(document.querySelector('[class*="freeBox__gfDby"]')!);
        },
        r => expect(r.cityDialog).toBe(true),
      );
    });

    it('the search icon goes to the search page', async () => {
      await same(
        () => {
          fireEvent.click(document.querySelector('svg.lucide-search')!);
        },
        r => expect(r.events.some(e => e.startsWith('push:/s'))).toBe(true),
      );
    });

    it('a recent search opens the box with its text', async () => {
      await same(
        () => {
          fireEvent.click($('[data-testid="recent"]')!);
        },
        r => {
          expect(r.open).toBe(true);
          expect(r.values.some(v => v.endsWith('=درد قفسه سینه'))).toBe(true);
        },
      );
    });

    it('opening through the store (header button, defaultOpen) opens it', async () => {
      await same(
        () => act(() => useSearchStore.getState().setIsOpenSuggestion(true)),
        r => expect(r.open).toBe(true),
      );
    });

    it('keyboard focus loads the box without opening it (as today: focus alone does not open)', async () => {
      await same(
        () => closedInput().focus(),
        r => {
          expect(r.open).toBe(false);
          expect(r.events).toEqual([]);
        },
      );
    });
  });
});
