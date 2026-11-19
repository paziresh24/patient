/**
 * The consult-bar A/B ended (owner 2026-11-11: the full bar won and is the bar for everyone): `search_view` carries no
 * `consult_bar_arm`, even while the A/B's CONSULT_BAR_* env vars are still set in gitops.
 */
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SearchPage from '../../pages/s/[[...params]]';

// read through getters: modules read the config at import time, before this file's own lets exist
const envHolder = window as unknown as { __consultBarEnv?: Record<string, string | undefined> };
envHolder.__consultBarEnv = { SEARCH_LANDING_V0_PERCENT: '0' };
jest.mock('next/config', () => {
  const read = (key: string) => (window as any).__consultBarEnv?.[key];
  const publicRuntimeConfig = {};
  ['SEARCH_LANDING_V0_PERCENT', 'CONSULT_BAR_FULL_PCT', 'CONSULT_BAR_AB_START', 'CONSULT_BAR_AB_END'].forEach(key =>
    Object.defineProperty(publicRuntimeConfig, key, { get: () => read(key), enumerable: true }),
  );
  return { __esModule: true, default: () => ({ publicRuntimeConfig, serverRuntimeConfig: {} }) };
});
jest.mock('uuid', () => ({ v4: () => 'id' }));
jest.mock('next/dynamic', () => ({ __esModule: true, default: () => () => null }));
jest.mock('@/common/growthbook/client', () => ({
  isEnabledGrowthbook: false, growthbook: { ready: true } }));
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
jest.mock('@/modules/search/view/suggestion/suggestion', () => ({ __esModule: true, default: () => null, Suggestion: () => null }));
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

const searchView = () => sendEvent.mock.calls.map(c => c[0]).find(e => e.type === 'search_view');
const now = Date.now();
const abEnv = (pct: string) => ({
  SEARCH_LANDING_V0_PERCENT: '0',
  CONSULT_BAR_FULL_PCT: pct,
  CONSULT_BAR_AB_START: new Date(now - 3_600_000).toISOString(),
  CONSULT_BAR_AB_END: new Date(now + 3_600_000).toISOString(),
});

describe('search_view has no consult_bar_arm (the consult-bar A/B is over)', () => {
  afterEach(() => {
    envHolder.__consultBarEnv = { SEARCH_LANDING_V0_PERCENT: '0' };
    document.documentElement.removeAttribute('data-consult-bar');
  });

  it.each(['100', '50', '0'])('A/B env still set at %s%%, a terminal on the page: no consult_bar_arm', async pct => {
    envHolder.__consultBarEnv = abEnv(pct);
    document.cookie = 'terminal_id=term-1; path=/';
    renderPage();
    await settle();
    expect(searchView().event).not.toHaveProperty('consult_bar_arm');
  });
});
