import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import { useCredentialBadge } from './useCredentialBadge';

jest.mock('axios');
const get = axios.get as jest.Mock;

const wrap = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: any) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};
const ids = { ownerId: '978a5026-72a3-49fd-9d46-01a70d5a643d', serverId: 1 };

describe('useCredentialBadge', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  it('does not ask during the first render / before idle: nothing is fetched at hydrate', () => {
    get.mockResolvedValue({ data: { verified: true } });
    const { result } = renderHook(() => useCredentialBadge(ids), { wrapper: wrap() });
    expect(result.current).toBe(false);
    expect(get).not.toHaveBeenCalled();
  });

  it('after idle it asks our own route once and returns true for a verified answer', async () => {
    get.mockResolvedValue({ data: { verified: true } });
    const { result } = renderHook(() => useCredentialBadge(ids), { wrapper: wrap() });
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    await waitFor(() => expect(result.current).toBe(true));
    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0][0]).toBe('/credential-badge/');
    expect(get.mock.calls[0][1].params).toEqual({ owner_id: ids.ownerId, server_id: '1' });
  });

  it('not verified → false', async () => {
    get.mockResolvedValue({ data: { verified: false } });
    const { result } = renderHook(() => useCredentialBadge(ids), { wrapper: wrap() });
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('a failed request → false, no throw', async () => {
    get.mockRejectedValue(new Error('network'));
    const { result } = renderHook(() => useCredentialBadge(ids), { wrapper: wrap() });
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('skip (nurse) or missing ids → no request at all', async () => {
    get.mockResolvedValue({ data: { verified: true } });
    renderHook(() => useCredentialBadge({ ...ids, skip: true }), { wrapper: wrap() });
    renderHook(() => useCredentialBadge({ ownerId: '', serverId: 1 }), { wrapper: wrap() });
    renderHook(() => useCredentialBadge({ ownerId: 'x', serverId: null }), { wrapper: wrap() });
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(get).not.toHaveBeenCalled();
  });
});
