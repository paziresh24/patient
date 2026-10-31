import { renderHook } from '@testing-library/react';
import { useFilterChange } from './useFilterChange';
import { areaPageResponse } from '../__fixtures__/areaPages';

// DR-43 review (2026-10-31): the area is a PATH filter. If the API sends no `reset_href`, the × on the area chip must
// still leave the neighbourhood: go to /s/<city>/<specialty>/ with the visitor's other query params. (Real router
// building — only next/router's push is faked.)
const push = jest.fn();
let mockQuery: Record<string, any>;
let mockSearch: any;
jest.mock('@/common/utils/haptics', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('./useSearchRouter', () => ({ useSearchRouter: () => ({ query: mockQuery, asPath: '/s/tehran/dermatology/saadat-abad/?freeturn=today', push, replace: push }) }));
jest.mock('./useSearch', () => ({ useSearch: () => mockSearch }));

beforeEach(() => {
  push.mockClear();
  mockQuery = { params: ['tehran', 'dermatology', 'saadat-abad'], freeturn: 'today', page: '2' };
  const { reset_href: _drop, ...areaGroup } = areaPageResponse.filters[0] as any;
  mockSearch = { selectedFilters: areaPageResponse.selected_filters, filters: [areaGroup] };
});

it('without reset_href the × goes to the parent specialty page, keeping the other filters (page dropped)', () => {
  const { result } = renderHook(() => useFilterChange());
  result.current.removeFilter('area');
  expect(push).toHaveBeenCalledTimes(1);
  const [to] = push.mock.calls[0];
  const target = typeof to === 'string' ? to : to.pathname;
  expect(target.replace(/\/$/, '')).toBe('/s/tehran/dermatology');
  if (typeof to !== 'string') expect(to.query).toEqual({ freeturn: 'today' });
});

it('another filter removed on an area page keeps the area in the path', () => {
  const { result } = renderHook(() => useFilterChange());
  result.current.removeFilter('freeturn');
  const [to] = push.mock.calls[0];
  expect(to.pathname).toBe('/s/tehran/dermatology/saadat-abad');
});
