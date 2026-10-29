import { act, renderHook } from '@testing-library/react';
import { useSearchAutoRetry } from './useSearchAutoRetry';

let mockActive = true;
jest.mock('@/common/hooks/useKeepAliveShown', () => ({ useKeepAliveActive: () => mockActive }));

describe('useSearchAutoRetry', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockActive = true;
  });
  afterEach(() => jest.useRealTimers());

  it('reloads once after 3 seconds, and never again', () => {
    const reload = jest.fn();
    const { rerender } = renderHook(({ on }) => useSearchAutoRetry(on, reload), { initialProps: { on: true } });
    act(() => void jest.advanceTimersByTime(2999));
    expect(reload).not.toHaveBeenCalled();
    act(() => void jest.advanceTimersByTime(1));
    expect(reload).toHaveBeenCalledTimes(1);
    rerender({ on: true });
    act(() => void jest.advanceTimersByTime(20000));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does nothing when there is no error state', () => {
    const reload = jest.fn();
    renderHook(() => useSearchAutoRetry(false, reload));
    act(() => void jest.advanceTimersByTime(10000));
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not fire while the kept-alive page is hidden, and clears the timer on hide', () => {
    const reload = jest.fn();
    const { rerender } = renderHook(() => useSearchAutoRetry(true, reload));
    act(() => void jest.advanceTimersByTime(2000));
    mockActive = false;
    rerender();
    act(() => void jest.advanceTimersByTime(10000));
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not restart the timer when the reload callback identity changes', () => {
    const reload = jest.fn();
    const { rerender } = renderHook(({ cb }) => useSearchAutoRetry(true, cb), { initialProps: { cb: () => reload() } });
    act(() => void jest.advanceTimersByTime(2000));
    rerender({ cb: () => reload() });
    act(() => void jest.advanceTimersByTime(1000));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
