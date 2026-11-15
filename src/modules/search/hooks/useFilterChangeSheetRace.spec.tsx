import { act, renderHook } from '@testing-library/react';
import { useFilterChange } from './useFilterChange';

// Owner 2026-11-15 (rollout run 7): «مرتب‌سازی را زدم، انتخاب نشد و بالای صفحه نیامد — یک بار کار می‌کند و یک بار نه».
// A top chip's small sheet closes on the same tap and pops its `?sheets=filter-5` history entry with an async history.go(-1).
// The new URL must not be pushed before that pop has landed, or the pop takes the fresh choice away with it.
const push = jest.fn();
jest.mock('@/common/utils/haptics', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('./useFilterSheetPreview', () => ({ useFilterSheetPreview: () => true }));
jest.mock('./filterRollout', () => ({ trackFilter: jest.fn(), eventValue: (v: any) => v, filterSurface: () => 'row' }));
jest.mock('./useSearchRouter', () => ({ useSearchRouter: () => ({ query: { params: ['tehran', 'cardiovascular'] }, asPath: '/s/tehran/cardiovascular/', push, replace: push }) }));
jest.mock('./useSearch', () => ({ useSearch: () => ({ selectedFilters: {}, filters: [], categories: [] }) }));

beforeEach(() => {
  jest.useFakeTimers();
  push.mockClear();
});
afterEach(() => {
  jest.useRealTimers();
  window.history.replaceState(null, '', '/s/tehran/cardiovascular/');
});

it('waits for the single sheet\'s history entry to be popped before changing the route', () => {
  window.history.replaceState(null, '', '/s/tehran/cardiovascular/?sheets=filter-5');
  const { result } = renderHook(() => useFilterChange());
  act(() => result.current.handleChange('sortBy', 'clinic_doctor_popular'));
  jest.advanceTimersByTime(300);
  expect(push).not.toHaveBeenCalled();
  // the sheet's entry is popped (history.go(-1) landed)
  window.history.replaceState(null, '', '/s/tehran/cardiovascular/');
  jest.advanceTimersByTime(30);
  expect(push).toHaveBeenCalledTimes(1);
  expect(push.mock.calls[0][0].query).toEqual({ sortBy: 'clinic_doctor_popular' });
});

it('does not wait when no single sheet is open (a row chip, or the full sheet «filter-1» that stays open)', () => {
  window.history.replaceState(null, '', '/s/tehran/cardiovascular/?sheets=filter-1');
  const { result } = renderHook(() => useFilterChange());
  act(() => result.current.handleChange('gender', 'female'));
  jest.advanceTimersByTime(45);
  expect(push).toHaveBeenCalledTimes(1);
});

it('never loses the choice: if the entry is somehow still there after 1.5s the route changes anyway', () => {
  window.history.replaceState(null, '', '/s/tehran/cardiovascular/?sheets=filter-5');
  const { result } = renderHook(() => useFilterChange());
  act(() => result.current.handleChange('freeturn', 'today'));
  jest.advanceTimersByTime(1700);
  expect(push).toHaveBeenCalledTimes(1);
});
