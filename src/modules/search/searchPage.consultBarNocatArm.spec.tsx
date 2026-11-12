/**
 * No-category consult-bar A/B (owner 2026-11-11): while a page load is in an arm, `search_view` carries
 * `consult_bar_nocat_arm`, so a terminal's searches join to its arm in Splunk. Env off (the default) ⇒ search_view exactly
 * as before.
 */
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SearchPage from '../../pages/s/[[...params]]';

// read through getters: modules read the config at import time, before this file's own lets exist
const envHolder = window as unknown as { __consultBarNocatEnv?: Record<string, string | undefined> };
envHolder.__consultBarNocatEnv = { SEARCH_LANDING_V0_PERCENT: '0' };
jest.mock('next/config', () => {
  const read = (key: string) => (window as any).__consultBarNocatEnv?.[key];
  const publicRuntimeConfig = {};
  ['SEARCH_LANDING_V0_PERCENT', 'CONSULT_BAR_NOCAT_RICH_PCT', 'CONSULT_BAR_NOCAT_AB_START', 'CONSULT_BAR_NOCAT_AB_END'].forEach(key =>
    Object.defineProperty(publicRuntimeConfig, key, { get: () => read(key), enumerable: true }),
  );
  return { __esModule: true, default: () => ({ publicRuntimeConfig, serverRuntimeConfig: {} }) };
});
import {
  CONSULT_BAR_NOCAT_ATTR,
  __resetConsultBarNocatArm,
  decideConsultBarNocatArm,
} from '@/modules/search/components/consultBanner/consultBarNocatExperiment';
jest.mock('uuid', () => ({ v4: () => 'id' }));
jest.mock('next/dynamic', () => ({ __esModule: true, default: () => () => null }));
jest.mock('../../pages/_app', () => ({ growthbook: { ready: true } }));
jest.mock('@growthbook/growthbook-react', () => ({
  useFeatureValue: (key: string, fallback: unknown) => (key === 'search:use-front-end-search-view-event' ? { routes: ['*'] } : fallback),
  useFeatureIsOn: () => false,
  GrowthBook: class {},
}));
const sendEvent = jest.fn();
const sendBatchEvent = jest.fn();
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent, sendBatchEvent }) }));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (pick: (s: unknown) => unknown) => pick({ info: {}, pending: false, isLogin: false }),
}));
jest.mock('@/modules/search/hooks/useSearchAutoRetry', () => ({ useSearchAutoRetry: () => undefined }));
const cards = [
  { _id: 'a', title: 'دکتر الف', position: 1 },
  { _id: 'b', title: 'دکتر ب', position: 2 },
];
let searchState: Record<string, unknown> = {};
jest.mock('@/modules/search/hooks/useSearch', () => ({ useSearch: () => searchState }));
let route = { asPath: '/s/tehran/', query: { params: ['tehran'] } as Record<string, unknown> };
jest.mock('next/router', () => ({
  useRouter: () => ({ ...route, events: { on() {}, off() {} }, push() {}, replace() {}, prefetch: async () => undefined }),
}));
jest.mock('@/modules/search/view/suggestion', () => ({ __esModule: true, default: () => null }));
jest.mock('@/modules/search/view/suggestion/suggestion', () => ({ preloadSearchBox: async () => undefined }));
jest.mock('@/modules/search/components/filters/mobileToolbar', () => ({ __esModule: true, default: () => null }));
jest.mock('@/modules/search/components/filters/rowFilter', () => ({ __esModule: true, default: () => null }));
jest.mock('@/modules/search/view/filter', () => ({ __esModule: true, default: () => null }));
jest.mock('@/modules/search/view/result', () => ({ Result: () => <div data-testid="old-list" /> }));
jest.mock('@/modules/search/view/seoBox', () => ({ __esModule: true, default: () => null }));
jest.mock('@/modules/search/view/areaLinks', () => ({ __esModule: true, default: () => null }));
jest.mock('@/modules/search/components/unknownCity', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/components/layouts/seo', () => ({ __esModule: true, default: () => null }));
jest.mock('@/common/fragment', () => ({ Fragment: () => null }));

const clearCookies = () =>
  document.cookie.split(';').forEach(c => (document.cookie = `${c.split('=')[0].trim()}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`));

const cardViews = () => sendBatchEvent.mock.calls.map(c => c[0]).filter(e => e.type === 'search_card_view');
const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SearchPage fragmentComponents={{}} />
    </QueryClientProvider>,
  );
const settle = async () => {
  await waitFor(() => expect(sendEvent.mock.calls.some(c => c[0].type === 'search_view')).toBe(true));
};

beforeEach(() => {
  sendEvent.mockClear();
  sendBatchEvent.mockClear();
  clearCookies();
  document.documentElement.removeAttribute('data-dr56');
  window.history.pushState({}, '', '/s/tehran/');
  window.matchMedia = jest.fn().mockReturnValue({ matches: false, addListener() {}, removeListener() {} }) as any;
  searchState = {
    isLanding: true,
    isLoading: false,
    total: 2,
    result: cards,
    search: { query_id: 'q1', result: cards },
    selectedFilters: {},
    filters: [],
    orderItems: [],
    responseData: {},
    searchConsultResponseData: {},
  };
  route = { asPath: '/s/tehran/', query: { params: ['tehran'] } };
});

const START = '2026-11-12T10:00:00+03:30';
const END = '2026-11-12T11:00:00+03:30';
const startMs = Date.parse(START);
const config = { pct: 50, start: startMs, end: Date.parse(END) };
const terminalIn = (arm: 'rich' | 'plain') =>
  Array.from({ length: 500 }, (_, i) => `term-${i}`).find(
    id => decideConsultBarNocatArm({ config, terminalId: id, now: startMs }) === arm,
  )!;
const searchView = () => sendEvent.mock.calls.map(c => c[0]).find(e => e.type === 'search_view');

describe('no-category consult-bar A/B: the arm on search_view', () => {
  beforeEach(() => {
    jest
      .useFakeTimers({
        doNotFake: [
          'setTimeout',
          'clearTimeout',
          'setInterval',
          'clearInterval',
          'queueMicrotask',
          'nextTick',
          'setImmediate',
          'clearImmediate',
        ],
      })
      .setSystemTime(startMs + 60_000);
  });
  afterEach(() => {
    jest.useRealTimers();
    envHolder.__consultBarNocatEnv = { SEARCH_LANDING_V0_PERCENT: '0' };
    document.documentElement.removeAttribute(CONSULT_BAR_NOCAT_ATTR);
    __resetConsultBarNocatArm();
  });

  it('env off: no consult_bar_nocat_arm (today)', async () => {
    document.cookie = `terminal_id=${terminalIn('rich')}; path=/`;
    renderPage();
    await settle();
    expect(searchView().event).not.toHaveProperty('consult_bar_nocat_arm');
  });

  it.each(['rich', 'plain'] as const)('env on, %s arm: search_view carries consult_bar_nocat_arm', async arm => {
    envHolder.__consultBarNocatEnv = {
      SEARCH_LANDING_V0_PERCENT: '0',
      CONSULT_BAR_NOCAT_RICH_PCT: '50',
      CONSULT_BAR_NOCAT_AB_START: START,
      CONSULT_BAR_NOCAT_AB_END: END,
    };
    document.cookie = `terminal_id=${terminalIn(arm)}; path=/`;
    renderPage();
    await settle();
    expect(searchView().event.consult_bar_nocat_arm).toBe(arm);
  });

  it('env on, a specialty page: no consult_bar_nocat_arm (the tested bar never shows there)', async () => {
    envHolder.__consultBarNocatEnv = {
      SEARCH_LANDING_V0_PERCENT: '0',
      CONSULT_BAR_NOCAT_RICH_PCT: '50',
      CONSULT_BAR_NOCAT_AB_START: START,
      CONSULT_BAR_NOCAT_AB_END: END,
    };
    document.cookie = `terminal_id=${terminalIn('rich')}; path=/`;
    searchState = { ...searchState, selectedCategory: { title: 'قلب و عروق', value: 'cardiovascular' } };
    renderPage();
    await settle();
    expect(searchView().event).not.toHaveProperty('consult_bar_nocat_arm');
  });

  it('env on, but no terminal: no consult_bar_nocat_arm', async () => {
    envHolder.__consultBarNocatEnv = {
      SEARCH_LANDING_V0_PERCENT: '0',
      CONSULT_BAR_NOCAT_RICH_PCT: '50',
      CONSULT_BAR_NOCAT_AB_START: START,
      CONSULT_BAR_NOCAT_AB_END: END,
    };
    renderPage();
    await settle();
    expect(searchView().event).not.toHaveProperty('consult_bar_nocat_arm');
  });
});
