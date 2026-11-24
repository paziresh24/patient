import { renderHook } from '@testing-library/react';
import { searchListKey, useSearch } from './useSearch';
import { buildTopSuggestedCardViewEvent, shouldSendTopSuggestedCardView } from '@/common/services/topSuggestedCardView';

let mockRouter: { query: Record<string, unknown>; asPath: string };
let mockRequest: { data: any; isLoading: boolean; isSuccess: boolean; isError: boolean; error: any; refetch: () => void };

jest.mock('next/router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/common/apis/services/config/baseInfo', () => ({ useGetBaseInfo: () => ({ data: undefined }) }));
jest.mock('@/common/apis/services/search/search', () => ({ useSearch: () => mockRequest }));

/**
 * search-service (!83, 2026-11-04) shows the promoted «پیشنهاد ویزیت آنلاین» card online-only when the
 * doctor has no office in the searched city: only the online action, only the online centre, its own
 * address line, and a profile link that carries `centerTarget=5532` (the profile's «online centre only»
 * switch). The backend decides this shape and the page renders what it sends, so this spec pins the
 * parts of the page that READ the payload: the hook, the view event, and the strings/arrays the typed
 * `Result` promises. The payload below is trimmed from the live response for /s/orumieh/ (Mashhad doctor).
 */
const onlineOnlyBanner = {
  _id: 'doctor_3a0955ee-07af-4897-921d-1466c84d18e8_1',
  id: '3a0955ee-07af-4897-921d-1466c84d18e8',
  type: 'doctor',
  title: 'علیرضا گلشن',
  prefix: '',
  display_expertise: 'فلوشیپ آندویورولوژی, متخصص جراحی کلیه و مجاری ادراری تناسلی',
  satisfaction: 90,
  rates_count: 436,
  centers: [{ id: '5532', name: 'ویزیت آنلاین پذیرش24', address: 'مرکز ویزیت آنلاین پذیرش24', city_name: 'تهران', center_type: 3, active_booking: false }],
  display_address: 'مرکز ویزیت آنلاین پذیرش24',
  is_bulk: false,
  consult_active_booking: true,
  presence_active_booking: false,
  presence_freeturn: null,
  url: '/dr/دکتر--علیرضا-گلشن/?centerTarget=5532',
  actions: [
    {
      title: 'ویزیت آنلاین',
      outline: false,
      top_title: '<span>پاسخ: <b>آنلاین و آماده مشاوره</b></span>',
      url: '/factor/v2/دکتر--علیرضا-گلشن/9ba9e01b-a3c0-41d9-96c2-0f792b104b86',
    },
  ],
  position: 1,
  slug: 'دکتر--علیرضا-گلشن',
  consult_services: [{ free_price: 3577000, id: '9ba9e01b-a3c0-41d9-96c2-0f792b104b86' }],
};
const organic = [{ _id: 'o1', title: 'مهدی فارغی', actions: [{ title: 'نوبت‌دهی', outline: false, top_title: '', url: '/dr/x/' }], centers: [{ id: 'c1', city_name: 'ارومیه' }] }];
const apiResponse = (extra: object = {}) => ({
  search: { result: organic, is_landing: false, pagination: { limit: 20, page: 1 }, total: 1, query_id: 'q' },
  promoted_online_visit: { banner: onlineOnlyBanner, display_index: 3, is_promoted: true, out_of_city_arm: { banner: 'online_only' }, ...extra },
});

describe('useSearch — promoted card reshaped online-only by the backend', () => {
  beforeEach(() => {
    mockRouter = { query: { params: ['orumieh', 'q-دکتر-ناتوانی-جنسی-مردان'] }, asPath: '/s/orumieh/q-دکتر-ناتوانی-جنسی-مردان/' };
    mockRequest = { data: apiResponse(), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
  });

  it('passes the online-only banner through untouched', () => {
    const { result } = renderHook(() => useSearch());
    const banner = (result.current.searchConsultResponseData as any).search.result[0];
    // the hook adds `is_promoted` only to the list-slot `card`; the banner is exactly what the API sent
    expect(banner).toEqual(onlineOnlyBanner);
    expect(banner.actions.map((a: any) => a.title)).toEqual(['ویزیت آنلاین']);
    expect(banner.url).toContain('centerTarget=5532');
  });

  it('does not touch the organic list', () => {
    const { result } = renderHook(() => useSearch());
    expect(result.current.result).toEqual(organic);
  });

  it('ignores the additive out_of_city_arm key and renders without it', () => {
    mockRequest = { ...mockRequest, data: apiResponse({ out_of_city_arm: undefined }) };
    const { result } = renderHook(() => useSearch());
    expect((result.current.searchConsultResponseData as any).search.result[0]._id).toBe(onlineOnlyBanner._id);
  });

  it('keeps the typed fields the page reads as strings and arrays', () => {
    const { result } = renderHook(() => useSearch());
    const banner = (result.current.searchConsultResponseData as any).search.result[0];
    for (const k of ['title', 'url', 'display_address']) expect(typeof banner[k]).toBe('string');
    expect(Array.isArray(banner.actions)).toBe(true);
    expect(Array.isArray(banner.centers)).toBe(true);
  });

  it('a card with no online centre still renders: empty address string, no centres', () => {
    mockRequest = { ...mockRequest, data: apiResponse({ banner: { ...onlineOnlyBanner, centers: [], display_address: '' } }) };
    const { result } = renderHook(() => useSearch());
    const banner = (result.current.searchConsultResponseData as any).search.result[0];
    expect(banner.display_address).toBe('');
    expect(banner.centers).toEqual([]);
    expect(banner.actions).toHaveLength(1);
  });
});

describe('«نمایش نتایج بیشتر»: the promoted card stays on top of the same list', () => {
  // search-service sends `promoted_online_visit` with page 1 only. Dropping it when page 2 arrived pulled the whole list
  // and the SEO box under it ~250px up under the visitor (RUM `shift_node` 2026-11-24, the largest layout-shift source).
  const page = (n: number, promoted: boolean) => ({
    search: { result: organic.map(o => ({ ...o, _id: `${o._id}-p${n}` })), is_landing: false, pagination: { limit: 20, page: n }, total: 40, query_id: 'q' },
    ...(promoted ? { promoted_online_visit: { banner: onlineOnlyBanner, display_index: 3, is_promoted: true } } : {}),
  });
  const shown = (r: any) => (r.current.searchConsultResponseData as any).search?.result?.[0]?._id;

  it('page 2 of the same search keeps page 1\'s promoted card (it is not sent with page 2)', () => {
    mockRouter = { query: { params: ['isfahan', 'orthopedics'] }, asPath: '/s/isfahan/orthopedics/' };
    mockRequest = { data: page(1, true), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    const { result, rerender } = renderHook(() => useSearch());
    expect(shown(result)).toBe(onlineOnlyBanner._id);
    // the tap: the URL goes to ?page=2 while page 1's data is kept (keepPreviousData)
    mockRouter = { query: { params: ['isfahan', 'orthopedics'], page: '2' }, asPath: '/s/isfahan/orthopedics/?page=2' };
    mockRequest = { ...mockRequest, isPreviousData: true } as any;
    rerender();
    expect(shown(result)).toBe(onlineOnlyBanner._id);
    // page 2 arrives, without the promoted card
    mockRequest = { data: page(2, false), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    rerender();
    expect(shown(result)).toBe(onlineOnlyBanner._id);
    expect(result.current.result.map((r: any) => r._id)).toEqual(['o1-p1', 'o1-p2']);
  });

  it('another search (a filter, another page of the site) does not carry it over', () => {
    mockRouter = { query: { params: ['isfahan', 'orthopedics'] }, asPath: '/s/isfahan/orthopedics/' };
    mockRequest = { data: page(1, true), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    const { result, rerender } = renderHook(() => useSearch());
    expect(shown(result)).toBe(onlineOnlyBanner._id);
    mockRouter = { query: { params: ['isfahan', 'orthopedics'], gender: 'female', page: '2' }, asPath: '/s/isfahan/orthopedics/?gender=female&page=2' };
    mockRequest = { data: page(2, false), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    rerender();
    expect(shown(result)).toBeUndefined();
  });

  it('a visit that starts on page 2 (no page 1 seen) shows no promoted card, as before', () => {
    mockRouter = { query: { params: ['isfahan', 'orthopedics'], page: '2' }, asPath: '/s/isfahan/orthopedics/?page=2' };
    mockRequest = { data: page(2, false), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    const { result } = renderHook(() => useSearch());
    expect(shown(result)).toBeUndefined();
  });

  it('the app home\'s embedded search (an address with no `?`) and an empty parameter dropped by «بیشتر» keep it too', () => {
    mockRouter = { query: { city: 'isfahan', category: 'orthopedics', text: '' }, asPath: '/apphome|category=orthopedics&city=isfahan&text=' };
    mockRequest = { data: page(1, true), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    const { result, rerender } = renderHook(() => useSearch());
    mockRouter = { query: { city: 'isfahan', category: 'orthopedics', page: '2' }, asPath: '/apphome|category=orthopedics&city=isfahan&page=2' };
    mockRequest = { data: page(2, false), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    rerender();
    expect(shown(result)).toBe(onlineOnlyBanner._id);
  });

  it('page 1 refetched without a promoted card: page 2 shows none either', () => {
    mockRouter = { query: { params: ['isfahan', 'orthopedics'] }, asPath: '/s/isfahan/orthopedics/' };
    mockRequest = { data: page(1, true), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    const { result, rerender } = renderHook(() => useSearch());
    mockRequest = { data: page(1, false), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    rerender();
    expect(shown(result)).toBeUndefined();
    mockRouter = { query: { params: ['isfahan', 'orthopedics'], page: '2' }, asPath: '/s/isfahan/orthopedics/?page=2' };
    mockRequest = { data: page(2, false), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    rerender();
    expect(shown(result)).toBeUndefined();
  });

  it('searchListKey: the same list with or without its page, its open sheet or an empty parameter', () => {
    const key = searchListKey({ params: ['isfahan', 'orthopedics'], gender: 'female' });
    expect(searchListKey({ params: ['isfahan', 'orthopedics'], gender: 'female', page: '3', sheets: 'filter-1' })).toBe(key);
    expect(searchListKey({ params: ['isfahan', 'orthopedics'], gender: 'female', text: '' })).toBe(key);
    expect(searchListKey({ gender: 'female', params: ['isfahan', 'orthopedics'] })).toBe(key);
    expect(searchListKey({ params: ['isfahan', 'orthopedics'], gender: 'male' })).not.toBe(key);
    expect(searchListKey({ params: ['isfahan'], gender: 'female' })).not.toBe(key);
  });
});

describe('top suggested card view event with an online-only banner', () => {
  const promotedResponse = { search: { result: [onlineOnlyBanner] } };
  const organicResponse = { search: { result: organic } };

  it('still fires for a promoted doctor who differs from the top organic result', () => {
    expect(shouldSendTopSuggestedCardView(promotedResponse as any, organicResponse as any)).toBe(true);
  });

  it('builds the view event from the page state, not from the card shape', () => {
    const e = buildTopSuggestedCardViewEvent({ ...organicResponse, selected_filters: { city: 'orumieh' } } as any, { city_name: 'orumieh', city_id: 7 });
    expect(e).toMatchObject({ group: 'search_metrics', type: 'search_top_suggested_card_view', data: { location: 'orumieh', city_id: 7, result_count: 1 } });
  });
});
