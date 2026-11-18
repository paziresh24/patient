import { act, renderHook } from '@testing-library/react';

type Listener = () => void;
const lists: Record<string, { matches: boolean; listeners: Set<Listener> }> = {};
const setWidth = (width: number) => {
  lists['(max-width: 767px)'].matches = width <= 767;
  lists['(min-width: 768px)'].matches = width >= 768;
  Object.values(lists).forEach(list => list.listeners.forEach(listener => listener()));
};

beforeAll(() => {
  window.matchMedia = ((query: string) => {
    lists[query] = lists[query] ?? { matches: false, listeners: new Set() };
    const list = lists[query];
    return {
      get matches() {
        return list.matches;
      },
      media: query,
      addEventListener: (_: string, listener: Listener) => list.listeners.add(listener),
      removeEventListener: (_: string, listener: Listener) => list.listeners.delete(listener),
    } as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
});

describe('useResponsive', () => {
  it('answers like react-responsive did: mobile/desktop after mount, and follows viewport changes', async () => {
    const { useResponsive } = await import('./useResponsive');
    lists['(max-width: 767px)'] = { matches: true, listeners: new Set() };
    lists['(min-width: 768px)'] = { matches: false, listeners: new Set() };
    const { result } = renderHook(() => useResponsive());
    expect(result.current).toEqual({ isMobile: true, isDesktop: false });
    act(() => setWidth(1200));
    expect(result.current).toEqual({ isMobile: false, isDesktop: true });
    act(() => setWidth(767));
    expect(result.current).toEqual({ isMobile: true, isDesktop: false });
  });

  it('shares one MediaQueryList pair between all components', async () => {
    const { useResponsive } = await import('./useResponsive');
    const calls = jest.spyOn(window, 'matchMedia');
    renderHook(() => [useResponsive(), useResponsive(), useResponsive()]);
    expect(calls).not.toHaveBeenCalled();
  });
});
