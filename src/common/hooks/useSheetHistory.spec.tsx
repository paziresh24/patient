import { act, cleanup, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import useSheetHistory from './useSheetHistory';

jest.mock('next/router', () => ({ __esModule: true, default: { router: null, asPath: '/' } }));

const sheets = () => new URLSearchParams(window.location.search).get('sheets');

describe('useSheetHistory', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    window.history.replaceState(null, '', '/dr/test?x=1');
  });
  afterEach(() => {
    // Unmounting still-open sheets queues their history cleanup; flush it on the fake clock.
    cleanup();
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('puts the sheet in the URL while open and keeps other params', () => {
    const { rerender } = renderHook(({ open }) => useSheetHistory(open, jest.fn(), 'login'), { initialProps: { open: false } });
    expect(sheets()).toBeNull();
    rerender({ open: true });
    expect(sheets()).toBe('login');
    expect(new URLSearchParams(window.location.search).get('x')).toBe('1');
  });

  it('closes on browser Back', () => {
    const onClose = jest.fn();
    renderHook(() => useSheetHistory(true, onClose, 'login'));
    act(() => {
      window.history.replaceState(null, '', '/dr/test?x=1');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores Back that only pops a sheet stacked on top of it', () => {
    const onClose = jest.fn();
    renderHook(() => useSheetHistory(true, onClose, 'login'));
    act(() => {
      window.history.replaceState(null, '', '/dr/test?x=1&sheets=login');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('pops its own history entry when closed from the UI', () => {
    const go = jest.spyOn(window.history, 'go').mockImplementation(() => undefined);
    const { rerender } = renderHook(({ open }) => useSheetHistory(open, jest.fn(), 'login'), { initialProps: { open: true } });
    rerender({ open: false });
    jest.runAllTimers();
    expect(go).toHaveBeenCalledWith(-1);
    go.mockRestore();
  });

  it('pops both entries once when two stacked sheets close together', () => {
    const go = jest.spyOn(window.history, 'go').mockImplementation(() => undefined);
    const a = renderHook(({ open }) => useSheetHistory(open, jest.fn(), 'dialog'), { initialProps: { open: true } });
    const b = renderHook(({ open }) => useSheetHistory(open, jest.fn(), 'dialog'), { initialProps: { open: true } });
    b.rerender({ open: false });
    a.rerender({ open: false });
    jest.runAllTimers();
    expect(go).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledWith(-2);
    go.mockRestore();
  });

  it('skips a history entry left behind by a sheet that closed under another one', () => {
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => undefined);
    const a = renderHook(({ open }) => useSheetHistory(open, jest.fn(), 'suggest'), { initialProps: { open: true } });
    renderHook(() => useSheetHistory(true, jest.fn(), 'city'));
    a.rerender({ open: false });
    jest.runAllTimers();
    act(() => {
      window.history.replaceState(null, '', '/dr/test?x=1&sheets=suggest');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(back).toHaveBeenCalled();
    back.mockRestore();
  });

  it('keeps one history entry through a StrictMode effect replay', () => {
    const push = jest.spyOn(window.history, 'pushState');
    const go = jest.spyOn(window.history, 'go').mockImplementation(() => undefined);
    renderHook(() => useSheetHistory(true, jest.fn(), 'city'), { wrapper: StrictMode });
    jest.runAllTimers();
    expect(push).toHaveBeenCalledTimes(1);
    expect(go).not.toHaveBeenCalled();
    expect(sheets()).toBe('city');
    push.mockRestore();
    go.mockRestore();
  });

  it('gives a second sheet with the same name its own token', () => {
    renderHook(() => useSheetHistory(true, jest.fn(), 'modal'));
    renderHook(() => useSheetHistory(true, jest.fn(), 'modal'));
    expect(sheets()).toBe('modal,modal-2');
  });
});
