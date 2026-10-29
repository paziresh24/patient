import { useLayoutEffect } from 'react';
import { act, renderHook } from '@testing-library/react';
import { useSearch } from './useSearch';

let mockRouter: { query: Record<string, unknown>; asPath: string };
let mockRequest: { data: any; isLoading: boolean; isSuccess: boolean; isError: boolean; error: any; refetch: () => void };

jest.mock('next/router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/common/apis/services/config/baseInfo', () => ({ useGetBaseInfo: () => ({ data: undefined }) }));
const mockUseSearchRequest = jest.fn();
jest.mock('@/common/apis/services/search/search', () => ({
  useSearch: (...args: any[]) => {
    mockUseSearchRequest(...args);
    return mockRequest;
  },
}));

const doctors = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => ({ _id: `${prefix}${i}` }));
const response = (result: any[], page = 1) => ({
  search: { result, is_landing: false, pagination: { limit: 20, page }, total: result.length, query_id: 'q' },
});

describe('useSearch — state on a path change', () => {
  beforeEach(() => {
    mockRouter = { query: { params: ['tehran'] }, asPath: '/s/tehran/' };
    mockRequest = { data: response(doctors(20, 'a')), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
  });

  it('the first render for a new path already shows loading + empty, never the previous list', () => {
    const renders: Array<{ path: string; isLoading: boolean; length: number }> = [];
    const { rerender } = renderHook(() => {
      const s = useSearch();
      // committed renders only: React throws away a render whose state was adjusted while rendering
      useLayoutEffect(() => {
        renders.push({ path: mockRouter.asPath, isLoading: s.isLoading, length: s.result.length });
      });
      return s;
    });
    expect(renders[renders.length - 1]).toMatchObject({ isLoading: false, length: 20 });

    renders.length = 0;
    mockRouter = { query: { params: ['tehran', 'cardiovascular'] }, asPath: '/s/tehran/cardiovascular/' };
    // the query for the new path has not answered yet
    mockRequest = { ...mockRequest, isLoading: true, isSuccess: false, data: undefined };
    rerender();

    const forNewPath = renders.filter(r => r.path === '/s/tehran/cardiovascular/');
    expect(forNewPath.length).toBeGreaterThan(0);
    // no COMMITTED render of the old list under the new path
    expect(forNewPath.every(r => r.isLoading && r.length === 0)).toBe(true);
  });

  it('results of the new path replace the empty list when they arrive', () => {
    const { result, rerender } = renderHook(() => useSearch());
    mockRouter = { query: { params: ['tehran', 'cardiovascular'] }, asPath: '/s/tehran/cardiovascular/' };
    mockRequest = { ...mockRequest, isLoading: true, isSuccess: false, data: undefined };
    rerender();
    expect(result.current.isLoading).toBe(true);
    expect(result.current.result).toHaveLength(0);

    mockRequest = { ...mockRequest, isLoading: false, isSuccess: true, data: response(doctors(7, 'b')) };
    act(() => rerender());
    expect(result.current.isLoading).toBe(false);
    expect(result.current.result.map((r: any) => r._id)).toEqual(doctors(7, 'b').map(d => d._id));
  });

  it('pagination keeps the list: a path change that carries `page` does not empty it', () => {
    const { result, rerender } = renderHook(() => useSearch());
    expect(result.current.result).toHaveLength(20);

    mockRouter = { query: { params: ['tehran'], page: '2' }, asPath: '/s/tehran/?page=2' };
    mockRequest = { ...mockRequest, isLoading: true, isSuccess: false, data: undefined };
    rerender();
    expect(result.current.isLoading).toBe(true);
    expect(result.current.result).toHaveLength(20);

    mockRequest = { ...mockRequest, isLoading: false, isSuccess: true, data: response(doctors(20, 'c'), 2) };
    act(() => rerender());
    expect(result.current.result).toHaveLength(40);
  });

  it('a new URL whose query is already cached (same data object) ends loading — keep-alive `/s` → `/s/?`', () => {
    mockRouter = { query: {}, asPath: '/s' };
    const { result, rerender } = renderHook(() => useSearch());
    expect(result.current.result).toHaveLength(20);

    mockRouter = { query: {}, asPath: '/s/?' };
    act(() => rerender());
    expect(result.current.isLoading).toBe(false);
    expect(result.current.result).toHaveLength(20);
  });

  it('a URL change with the same next-page data does not append that page twice', () => {
    const { result, rerender } = renderHook(() => useSearch());
    mockRouter = { query: { params: ['tehran'], page: '2' }, asPath: '/s/tehran/?page=2' };
    mockRequest = { ...mockRequest, data: response(doctors(20, 'c'), 2) };
    act(() => rerender());
    expect(result.current.result).toHaveLength(40);

    mockRouter = { query: { params: ['tehran'], page: '2' }, asPath: '/s/tehran?page=2' };
    act(() => rerender());
    expect(result.current.isLoading).toBe(false);
    expect(result.current.result).toHaveLength(40);
  });
});

describe('useSearch — «نوبت حضوری» filter shows in-person booking only (Hamidi, 2026-10-16)', () => {
  const online = { title: 'ویزیت آنلاین', url: '/factor/v2/dr-a/s1', top_title: '<span>پاسخ: <b>آنلاین</b></span>' };
  const inPerson = { title: 'نوبت‌دهی', url: '/dr/dr-a/', top_title: '<span>اولین نوبت: <b>فردا</b></span>' };
  const card = { _id: 'a', slug: 'dr-a', actions: [online, inPerson], consult_services: [{ free_price: 9500000 }] };
  const promoted = { banner: { _id: 'p', title: 'دکتر پیشنهادی', actions: [online] }, display_index: 3, is_promoted: true };

  const withPromoted = () => ({ ...response([card]), promoted_online_visit: promoted });

  it('turn_type=non-consult: the page renders what search-service sent, minus the online price data', () => {
    // search-service (!49) sends this view without the online button and without promoted_online_visit.
    const apiCard = { ...card, actions: [inPerson] };
    mockRouter = { query: { params: ['tehran'], text: 'قلب', turn_type: 'non-consult' }, asPath: '/s/tehran/?text=قلب&turn_type=non-consult' };
    mockRequest = { data: response([apiCard]), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    const { result } = renderHook(() => useSearch());
    expect(result.current.isInPersonView).toBe(true);
    expect(result.current.result[0].actions).toEqual([inPerson]);
    expect((result.current.result[0] as any).consult_services).toEqual([]);
    expect(result.current.searchConsultResponseData).toEqual({});
  });

  it('turn_type=non-consult: the backend decides the promoted card — the front-end renders what it sends', () => {
    mockRouter = { query: { params: ['tehran'], text: 'قلب', turn_type: 'non-consult' }, asPath: '/s/tehran/?text=قلب&turn_type=non-consult' };
    mockRequest = { data: withPromoted(), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    const { result } = renderHook(() => useSearch());
    expect((result.current.searchConsultResponseData as any).search.result[0]._id).toBe('p');
    expect(result.current.result[0].actions).toEqual(card.actions);
  });

  it('no turn_type filter: cards and the promoted card are exactly as the API sent them', () => {
    mockRouter = { query: { params: ['tehran'], text: 'قلب' }, asPath: '/s/tehran/?text=قلب' };
    mockRequest = { data: withPromoted(), isLoading: false, isSuccess: true, isError: false, error: null, refetch: jest.fn() };
    const { result } = renderHook(() => useSearch());
    expect(result.current.isInPersonView).toBeFalsy();
    expect(result.current.result[0]).toEqual(card);
    expect((result.current.searchConsultResponseData as any).search.result[0]._id).toBe('p');
  });
});

describe('useSearch — enabled option', () => {
  beforeEach(() => {
    mockUseSearchRequest.mockClear();
    mockRouter = { query: { params: ['tehran'] }, asPath: '/s/tehran/' };
    mockRequest = { data: undefined, isLoading: false, isSuccess: false, isError: false, error: null, refetch: jest.fn() };
  });

  it('disables the client request when asked to (the page is showing the error state)', () => {
    renderHook(() => useSearch({ enabled: false }));
    expect(mockUseSearchRequest.mock.calls[0][1]).toMatchObject({ enabled: false });
  });

  it('stays enabled by default', () => {
    renderHook(() => useSearch());
    expect(mockUseSearchRequest.mock.calls[0][1]?.enabled ?? true).toBe(true);
  });
});
