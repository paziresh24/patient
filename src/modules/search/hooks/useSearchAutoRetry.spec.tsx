import { act, renderHook } from '@testing-library/react';
import { SEARCH_AUTO_RETRY_TTL_MS, useSearchAutoRetry } from './useSearchAutoRetry';

let mockActive = true;
jest.mock('@/common/hooks/useKeepAliveShown', () => ({ useKeepAliveActive: () => mockActive }));

describe('useSearchAutoRetry', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockActive = true;
    window.sessionStorage.clear();
    window.history.pushState({}, '', '/s/ir/dr');
  });
  afterEach(() => jest.useRealTimers());

  it('reloads after 3 seconds, and not again within the same mount', () => {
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

  it('does not loop across reloads: a new document (new mount, same sessionStorage) does not reload again within the TTL', () => {
    const reload = jest.fn();
    const first = renderHook(() => useSearchAutoRetry(true, reload));
    act(() => void jest.advanceTimersByTime(3000));
    expect(reload).toHaveBeenCalledTimes(1);
    first.unmount(); // what a real reload does: the module state is gone, sessionStorage stays
    renderHook(() => useSearchAutoRetry(true, reload));
    act(() => void jest.advanceTimersByTime(60000));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('allows one more automatic reload once the TTL has passed', () => {
    const reload = jest.fn();
    const first = renderHook(() => useSearchAutoRetry(true, reload));
    act(() => void jest.advanceTimersByTime(3000));
    first.unmount();
    jest.setSystemTime(Date.now() + SEARCH_AUTO_RETRY_TTL_MS + 1);
    const again = renderHook(() => useSearchAutoRetry(true, reload));
    act(() => void jest.advanceTimersByTime(3000));
    expect(reload).toHaveBeenCalledTimes(2);
    again.unmount();
  });

  it('fails safe without sessionStorage: no automatic reload (the manual button remains)', () => {
    const spy = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const setSpy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const reload = jest.fn();
    renderHook(() => useSearchAutoRetry(true, reload));
    act(() => void jest.advanceTimersByTime(20000));
    expect(reload).not.toHaveBeenCalled();
    spy.mockRestore();
    setSpy.mockRestore();
  });

  it('the guard is per URL', () => {
    const reload = jest.fn();
    const first = renderHook(() => useSearchAutoRetry(true, reload));
    act(() => void jest.advanceTimersByTime(3000));
    first.unmount();
    window.history.pushState({}, '', '/s/ir/other');
    renderHook(() => useSearchAutoRetry(true, reload));
    act(() => void jest.advanceTimersByTime(3000));
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('keys the guard by query string too: two URLs with different queries have separate budgets', () => {
    const reload = jest.fn();
    window.history.pushState({}, '', '/s/ir/dr?page=1');
    const first = renderHook(() => useSearchAutoRetry(true, reload));
    act(() => void jest.advanceTimersByTime(3000));
    first.unmount();
    window.history.pushState({}, '', '/s/ir/dr?page=2');
    renderHook(() => useSearchAutoRetry(true, reload));
    act(() => void jest.advanceTimersByTime(3000));
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('fails safe when reading works but writing fails: no automatic reload', () => {
    const setSpy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const reload = jest.fn();
    renderHook(() => useSearchAutoRetry(true, reload));
    act(() => void jest.advanceTimersByTime(20000));
    expect(reload).not.toHaveBeenCalled();
    setSpy.mockRestore();
  });
});
