import { renderHook } from '@testing-library/react';
import { useSearchRouting } from './useSearchRouting';

const push = jest.fn();
const replace = jest.fn();
let mockQuery: Record<string, unknown>;
jest.mock('./useSearchRouter', () => ({ useSearchRouter: () => ({ query: mockQuery, push, replace }) }));

const pathOf = (call: any[]) => call[0].pathname;

describe('useSearchRouting — area pages (DR-43)', () => {
  beforeEach(() => {
    push.mockClear();
    replace.mockClear();
  });

  it('a filter / sort / page change keeps the third segment', () => {
    mockQuery = { params: ['tehran', 'dermatology', 'saadat-abad'] };
    const { result } = renderHook(() => useSearchRouting());
    result.current.changeRoute({ query: { sortBy: 'x' } });
    expect(pathOf(push.mock.calls[0])).toBe('/s/tehran/dermatology/saadat-abad');
  });

  it('changing the specialty or the city drops the area', () => {
    mockQuery = { params: ['tehran', 'dermatology', 'saadat-abad'] };
    const { result } = renderHook(() => useSearchRouting());
    result.current.changeRoute({ params: { category: 'dentist' } });
    expect(pathOf(push.mock.calls[0])).toBe('/s/tehran/dentist');
    result.current.changeRoute({ params: { city: 'isfahan' } });
    expect(pathOf(push.mock.calls[1])).toBe('/s/isfahan/dermatology');
    result.current.changeRoute({ params: { city: 'isfahan' }, overWrite: true });
    expect(pathOf(push.mock.calls[2])).toBe('/s/isfahan');
  });

  it('an explicit empty reset is not «unchanged»: the area is dropped, never read as the specialty', () => {
    mockQuery = { params: ['tehran', 'dermatology', 'saadat-abad'] };
    const { result } = renderHook(() => useSearchRouting());
    result.current.changeRoute({ params: { category: '' } });
    expect(pathOf(push.mock.calls[0])).toBe('/s/tehran');
    result.current.changeRoute({ params: { city: '' } });
    expect(pathOf(push.mock.calls[1])).toBe('/s/dermatology');
  });

  it('two-segment and one-segment routes behave as before', () => {
    mockQuery = { params: ['tehran', 'dermatology'] };
    const { result, rerender } = renderHook(() => useSearchRouting());
    result.current.changeRoute({ query: { page: 2 } });
    expect(pathOf(push.mock.calls[0])).toBe('/s/tehran/dermatology');
    mockQuery = { params: ['tehran'] };
    rerender();
    result.current.changeRoute({ query: { text: 'a' }, replace: true });
    expect(pathOf(replace.mock.calls[0])).toBe('/s/tehran');
    mockQuery = {};
    rerender();
    result.current.changeRoute({ query: { text: 'a' } });
    expect(pathOf(push.mock.calls[1])).toBe('/s/');
  });
});
