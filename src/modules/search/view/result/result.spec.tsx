import { act, render, screen } from '@testing-library/react';
import { Result } from '.';

let mockState: { isLoading: boolean; result: any[]; isLanding: boolean; isError: boolean };
let mockCodeReady = false;
let resolveCode: () => void;
const mockLoadResultsCode = jest.fn(
  () =>
    new Promise<void>(res => {
      resolveCode = () => {
        mockCodeReady = true;
        res();
      };
    }),
);

// Signed out: the corporate online-visit pieces (corporate/rollout.ts) stay off.
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (select: (state: unknown) => unknown) => select({ isLogin: false, info: {} }) }));
jest.mock('next/router', () => ({ useRouter: () => ({ query: { params: ['tehran', 'cardiovascular'] } }) }));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: { CDN_BASE_URL: '' } }));
jest.mock('@/common/hooks/useApplication', () => () => false);
jest.mock('next/dynamic', () => () => (props: { hold?: boolean }) => <div data-testid="banner" data-hold={String(props.hold)} />);
jest.mock('../../hooks/useSearch', () => ({
  useSearch: () => ({ ...mockState, search: {}, responseData: {}, searchConsultResponseData: {}, error: null, refetch: jest.fn() }),
}));
jest.mock('../../hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute: jest.fn() }) }));
jest.mock('../../store/search', () => ({ useSearchStore: (select: any) => select({ city: {}, geoLocation: undefined }) }));
jest.mock('../../functions/resultsCode', () => ({
  isResultsCodeReady: () => mockCodeReady,
  loadResultsCode: () => mockLoadResultsCode(),
}));
jest.mock('@/common/fragment', () => ({ Fragment: () => <div data-testid="list" /> }));
jest.mock('../../../../../.plasmic/plasmic/paziresh_24_search/PlasmicGlobalContextsProvider', () => ({ children }: any) => <>{children}</>);

const skeleton = () => screen.queryByText('در حال آماده سازی نتایج جستجو ...');
const list = () => screen.queryByTestId('list');
const bannerHold = () => screen.getByTestId('banner').getAttribute('data-hold');

describe('Result — first render after a client navigation (docs/performance.md §۳.۲۱)', () => {
  beforeEach(() => {
    mockCodeReady = false;
    mockLoadResultsCode.mockClear();
  });

  it('keeps the skeleton (and holds the banner) until the list code is loaded, never an empty column', async () => {
    mockState = { isLoading: true, result: [], isLanding: false, isError: false };
    const { rerender } = render(<Result showConsultBanner />);
    expect(skeleton()).not.toBeNull();
    expect(bannerHold()).toBe('true');
    expect(mockLoadResultsCode).toHaveBeenCalledTimes(1);

    // data arrived, code not yet
    mockState = { ...mockState, isLoading: false, result: [{ _id: 'a' }] };
    rerender(<Result showConsultBanner />);
    expect(skeleton()).not.toBeNull();
    expect(list()).toBeNull();
    expect(bannerHold()).toBe('true');

    await act(async () => resolveCode());
    expect(skeleton()).toBeNull();
    expect(list()).not.toBeNull();
    expect(bannerHold()).toBe('false');
  });

  it('shows the list with the data when the code is already loaded', () => {
    mockCodeReady = true;
    mockState = { isLoading: true, result: [], isLanding: false, isError: false };
    const { rerender } = render(<Result showConsultBanner />);
    mockState = { ...mockState, isLoading: false, result: [{ _id: 'a' }] };
    rerender(<Result showConsultBanner />);
    expect(skeleton()).toBeNull();
    expect(list()).not.toBeNull();
    expect(mockLoadResultsCode).not.toHaveBeenCalled();
  });

  it('a hydrated (server-rendered) list renders at once and waits for nothing', () => {
    mockState = { isLoading: false, result: [{ _id: 'a' }], isLanding: false, isError: false };
    render(<Result showConsultBanner />);
    expect(skeleton()).toBeNull();
    expect(list()).not.toBeNull();
    expect(bannerHold()).toBe('false');
    expect(mockLoadResultsCode).not.toHaveBeenCalled();
  });

  it('renders no banner slot when the page does not ask for one', () => {
    mockState = { isLoading: false, result: [{ _id: 'a' }], isLanding: false, isError: false };
    render(<Result />);
    expect(screen.queryByTestId('banner')).toBeNull();
  });
});
