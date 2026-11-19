import { act, render, screen } from '@testing-library/react';
import { Result } from '.';

let mockState: { isLoading: boolean; result: any[]; isLanding: boolean; isError: boolean; area?: any; seoInfo?: any };
let mockAsPath = '/s/tehran/cardiovascular/';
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
let mockQuery: Record<string, unknown> = { params: ['tehran', 'cardiovascular'] };
jest.mock('next/router', () => ({ useRouter: () => ({ query: mockQuery, asPath: mockAsPath }) }));
jest.mock('next/config', () => () => ({ publicRuntimeConfig: { CDN_BASE_URL: '' } }));
jest.mock('@/common/hooks/useApplication', () => () => false);
jest.mock('next/dynamic', () => () => (props: { hold?: boolean }) => <div data-testid="banner" data-hold={String(props.hold)} />);
jest.mock('../../hooks/useSearch', () => ({
  useSearch: () => ({ searchCity: { name: 'شهرکرد' }, ...mockState, search: {}, responseData: {}, searchConsultResponseData: {}, error: null, refetch: jest.fn() }),
}));
let mockNewFilters = false;
let mockNearest: { isLoading: boolean; data: any; result: any[]; total: number } = { isLoading: false, data: undefined, result: [], total: 0 };
const mockNearestEnabled = jest.fn();
jest.mock('../../hooks/useFilterSheetPreview', () => ({ useFilterSheetPreview: () => mockNewFilters }));
jest.mock('../../hooks/filterRollout', () => ({ trackFilter: jest.fn() }));
jest.mock('@/common/apis/services/search/search', () => ({ useSearch: jest.fn() }));
jest.mock('../../components/filters/sort', () => ({ freeturnItems: { all: 'هر زمان', today: 'امروز', tomorrow: 'تا فردا' } }));
jest.mock('../../hooks/useNearestTurns', () => ({
  ...jest.requireActual('../../hooks/useNearestTurns'),
  useNearestTurns: ({ enabled }: { enabled: boolean }) => {
    mockNearestEnabled(enabled);
    return enabled ? mockNearest : { isLoading: false, data: undefined, result: [], total: 0 };
  },
}));
jest.mock('../../hooks/useSearchRouting', () => ({ useSearchRouting: () => ({ changeRoute: jest.fn() }) }));
jest.mock('../../store/search', () => ({ useSearchStore: (select: any) => select({ city: {}, geoLocation: undefined }) }));
jest.mock('../../functions/resultsCode', () => ({
  isResultsCodeReady: () => mockCodeReady,
  loadResultsCode: () => mockLoadResultsCode(),
}));
jest.mock('@/common/fragment', () => ({
  Fragment: (p: any) => <div data-testid="list">{(p.props?.searchResultResponse?.search?.result ?? []).map((r: any) => r.title).join('|')}</div>,
}));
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

describe('Result — an area page emptied by a filter (DR-43)', () => {
  const area = { id: 'tehran-saadat-abad', slug: 'saadat-abad', name_fa: 'سعادت آباد' };
  const seoInfo = {
    jsonld: [
      { href: 'https://www.paziresh24.com/', name: 'پذیرش۲۴' },
      { href: 'https://www.paziresh24.com/s/tehran/', name: 'تهران' },
      { href: 'https://www.paziresh24.com/s/tehran/dermatology/', name: 'پوست و مو' },
      { href: 'https://www.paziresh24.com/s/tehran/dermatology/saadat-abad/', name: 'سعادت آباد' },
    ],
  };

  beforeEach(() => {
    mockCodeReady = true;
  });

  it('shows the area empty state, not the generic «عبارات کامل‌تری» list, and offers both ways out', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/?freeturn=today';
    mockState = { isLoading: false, result: [], isLanding: false, isError: false, area, seoInfo };
    render(<Result />);
    expect(list()).toBeNull();
    expect(screen.getByTestId('area-empty').textContent).toContain('امروز در سعادت آباد نوبتی نیست');
    expect(screen.getByText('حذف فیلتر').getAttribute('href')).toBe('/s/tehran/dermatology/saadat-abad/');
    expect(screen.getByText('همهٔ پزشکان پوست و مو تهران').getAttribute('href')).toBe('/s/tehran/dermatology/?freeturn=today');
  });

  it('a failed request on an area page keeps the generic error/empty block (never a blank result area)', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockState = { isLoading: false, result: [], isLanding: false, isError: true, area, seoInfo };
    render(<Result />);
    expect(screen.queryByTestId('area-empty')).toBeNull();
    expect(screen.getByText('تلاش مجدد')).toBeTruthy();
  });

  it('the all-doctors exit keeps the visitor\'s other filters, like the chip', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/?freeturn=today&gender=female';
    mockState = { isLoading: false, result: [], isLanding: false, isError: false, area, seoInfo };
    render(<Result />);
    expect(screen.getByText('همهٔ پزشکان پوست و مو تهران').getAttribute('href')).toBe('/s/tehran/dermatology/?freeturn=today&gender=female');
  });

  it('a non-empty area page and an empty non-area page keep today\'s behaviour', () => {
    mockAsPath = '/s/tehran/dermatology/saadat-abad/';
    mockState = { isLoading: false, result: [{ _id: 'a' }], isLanding: false, isError: false, area, seoInfo };
    const { unmount } = render(<Result />);
    expect(screen.queryByTestId('area-empty')).toBeNull();
    expect(list()).not.toBeNull();
    unmount();
    mockState = { isLoading: false, result: [], isLanding: false, isError: false };
    render(<Result />);
    expect(screen.queryByTestId('area-empty')).toBeNull();
    expect(list()).not.toBeNull();
  });
});

describe('Result — online landing of a city', () => {
  it('drops the city from group titles when turn_type=consult, and only then', () => {
    mockCodeReady = true;
    const items = [{ type: 'group_expertise', title: 'استخوان و مفاصل شهرکرد', url: '/s/shahrekord/orthopedics/?turn_type=consult' }];
    mockState = { isLoading: false, result: items, isLanding: true, isError: false };
    mockQuery = { params: ['shahrekord'], turn_type: 'consult' };
    const { unmount } = render(<Result />);
    expect(list()?.textContent).toBe('استخوان و مفاصل');
    unmount();
    mockQuery = { params: ['shahrekord'] };
    render(<Result />);
    expect(list()?.textContent).toBe('استخوان و مفاصل شهرکرد');
  });
});

describe('Result — «زمان نوبت» emptied the list (filter rollout run 9)', () => {
  const empty = { isLoading: false, result: [], isLanding: false, isError: false };
  beforeEach(() => {
    mockCodeReady = true;
    mockNewFilters = true;
    mockNearestEnabled.mockClear();
    mockNearest = { isLoading: false, data: { search: {} }, result: [{ title: 'دکتر الف' }, { title: 'دکتر ب' }], total: 7 };
    mockQuery = { params: ['yasuj', 'gastroenterology'], freeturn: 'today' };
    mockState = empty;
  });
  afterAll(() => {
    mockNewFilters = false;
    mockQuery = { params: ['tehran', 'cardiovascular'] };
  });

  it('says there is no turn today and lists the nearest free turns, with a way to the full list', () => {
    render(<Result />);
    expect(screen.getByText('برای امروز نوبت خالی پیدا نشد')).not.toBeNull();
    expect(list()?.textContent).toBe('دکتر الف|دکتر ب');
    expect(screen.getByRole('button').textContent).toContain('۷');
  });

  it('names the chosen span for the other choices', () => {
    mockQuery = { params: ['yasuj', 'gastroenterology'], freeturn: 'tomorrow' };
    render(<Result />);
    expect(screen.getByText('برای «تا فردا» نوبت خالی پیدا نشد')).not.toBeNull();
  });

  it('keeps the skeleton while the nearest turns are on their way (never a flash of the generic empty state)', () => {
    mockNearest = { isLoading: true, data: undefined, result: [], total: 0 };
    render(<Result />);
    expect(skeleton()).not.toBeNull();
    expect(list()).toBeNull();
  });

  it('falls back to the usual empty state when nobody has a free turn at all', () => {
    mockNearest = { isLoading: false, data: { search: {} }, result: [], total: 0 };
    render(<Result />);
    expect(screen.queryByTestId('turn-empty')).toBeNull();
    expect(list()).not.toBeNull();
  });

  it('asks for nothing when the list has results, when no turn filter is on, on «هر زمان», or outside the new filters', () => {
    mockState = { ...empty, result: [{ _id: 'a', title: 'x' }] };
    render(<Result />);
    mockState = empty;
    mockQuery = { params: ['yasuj', 'gastroenterology'], gender: 'female' };
    render(<Result />);
    mockQuery = { params: ['yasuj', 'gastroenterology'], freeturn: 'all' };
    render(<Result />);
    mockQuery = { params: ['yasuj', 'gastroenterology'], freeturn: 'today' };
    mockNewFilters = false;
    render(<Result />);
    expect(mockNearestEnabled.mock.calls.every(([enabled]) => enabled === false)).toBe(true);
    expect(screen.queryByTestId('turn-empty')).toBeNull();
  });
});
