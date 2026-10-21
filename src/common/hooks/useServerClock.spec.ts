import { renderHook } from '@testing-library/react';
import { resetServerClockForTests, useServerClock } from './useServerClock';

describe('useServerClock', () => {
  const deviceNow = 1_800_000_000; // device clock, seconds

  beforeEach(() => {
    resetServerClockForTests();
    jest.useFakeTimers();
    jest.setSystemTime(deviceNow * 1000);
  });
  afterEach(() => jest.useRealTimers());

  it('is undefined until a server render gave the time (client navigation, no earlier SSR)', () => {
    const { result } = renderHook(() => useServerClock(undefined));
    expect(result.current).toBeUndefined();
  });

  it('follows the server clock, not the device clock, in seconds', () => {
    const { result } = renderHook(() => useServerClock(deviceNow - 3600)); // device runs an hour fast
    expect(result.current).toBe(deviceNow - 3600);
  });

  it('keeps moving while the page stays open (same props, later render)', () => {
    const { result, rerender } = renderHook(() => useServerClock(deviceNow - 3600));
    jest.setSystemTime((deviceNow + 120) * 1000);
    rerender();
    expect(result.current).toBe(deviceNow - 3600 + 120);
  });

  it('reuses the offset of an earlier server render on a later client navigation', () => {
    renderHook(() => useServerClock(deviceNow + 50));
    jest.setSystemTime((deviceNow + 10) * 1000);
    const { result } = renderHook(() => useServerClock(undefined));
    expect(result.current).toBe(deviceNow + 60);
  });
});
