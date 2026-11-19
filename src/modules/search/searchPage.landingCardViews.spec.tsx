/**
 * DR-56: on a landing, the new-landing arm (v0/preview) hides the old result list with CSS. Its cards are not on
 * screen, so the page must send no `search_card_view` for them (they inflated impressions and the CTR denominator).
 * The control arm, and every page that is not a landing, send them exactly as before.
 */
import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import SearchPage from '../../pages/s/[[...params]]';

jest.mock('next/config', () => ({
  __esModule: true,
  default: () => ({ publicRuntimeConfig: { SEARCH_LANDING_V0_PERCENT: '0' }, serverRuntimeConfig: {} }),
}));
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

describe('DR-56: the hidden old list sends no card views', () => {
  it('new-landing arm on a city landing: search_view as before, no search_card_view', async () => {
    document.documentElement.setAttribute('data-dr56', '');
    const { getByTestId } = renderPage();
    await settle();
    expect(getByTestId('old-list').closest('[data-dr56-hide]')).not.toBeNull();
    expect(cardViews()).toHaveLength(0);
  });

  it('a client-side visit before the landing code set the attribute: the preview cookie alone keeps them out', async () => {
    document.cookie = 'dr56_preview=1; path=/';
    renderPage();
    await settle();
    expect(cardViews()).toHaveLength(0);
  });

  it('control arm on the same landing: one card view per card, as before', async () => {
    renderPage();
    await settle();
    expect(cardViews()).toHaveLength(1);
    expect(cardViews()[0].events.map((e: any) => e.card_data._id)).toEqual(['a', 'b']);
  });

  it('a page that is not a landing (a text search) sends them even in the arm', async () => {
    document.documentElement.setAttribute('data-dr56', '');
    route = { asPath: '/s/tehran/?text=قلب', query: { params: ['tehran'], text: 'قلب' } };
    searchState = { ...searchState, isLanding: false };
    renderPage();
    await settle();
    expect(cardViews()).toHaveLength(1);
  });
});
