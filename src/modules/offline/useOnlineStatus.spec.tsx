import { act, renderHook } from '@testing-library/react';
import { probeConnection, useOnlineStatus } from './useOnlineStatus';

describe('useOnlineStatus', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('probeConnection is true when the request goes through and false when it fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true }) as any;
    await expect(probeConnection()).resolves.toBe(true);
    global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as any;
    await expect(probeConnection()).resolves.toBe(false);
  });

  it('starts online, goes offline on a failed probe and back after a good one', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as any;
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current).toBe(true);
    await act(async () => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(result.current).toBe(false);
    global.fetch = jest.fn().mockResolvedValue({ ok: true }) as any;
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(result.current).toBe(true);
  });
});
