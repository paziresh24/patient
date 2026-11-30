import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { fetchHamiVardastActions } from '@/modules/hami/apis/fetchVardastActions';
import { prefetchVardastActionEmbeds } from '@/modules/hami/utils/prefetchVardastActionEmbed';
import { useHamiVardastActions } from './useHamiVardastActions';

jest.mock('@/modules/hami/apis/fetchVardastActions', () => ({
  fetchHamiVardastActions: jest.fn(),
}));

jest.mock('@/modules/hami/utils/prefetchVardastActionEmbed', () => ({
  prefetchVardastActionEmbeds: jest.fn(),
}));

const mockedFetch = fetchHamiVardastActions as jest.MockedFunction<typeof fetchHamiVardastActions>;
const mockedPrefetch = prefetchVardastActionEmbeds as jest.MockedFunction<typeof prefetchVardastActionEmbeds>;

const createWrapper = () => {
  const queryClient = new QueryClient();
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return Wrapper;
};

describe('useHamiVardastActions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows fallback widget actions immediately at 0ms and prefetches in background while drawer is closed', async () => {
    const fallback = [{ title: 'صدور نسخه', app_key: 'p24pr' }];
    const serverResult = {
      actions: [{ title: 'صدور نسخه', app_key: 'p24pr', parameters: { appointment_id: '42' } }],
      appointmentId: '42',
    };

    let resolveFetch: (v: typeof serverResult) => void = () => {};
    mockedFetch.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveFetch = resolve;
        }),
    );

    const { result, rerender } = renderHook(({ isOpen }) => useHamiVardastActions('chat-1', isOpen, true, fallback), {
      initialProps: { isOpen: false },
      wrapper: createWrapper(),
    });

    expect(result.current.actions).toEqual(fallback);
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    expect(mockedFetch).toHaveBeenCalledWith('chat-1');
    expect(mockedPrefetch).toHaveBeenCalled();

    resolveFetch(serverResult);
    await waitFor(() => {
      expect(result.current.actions).toEqual(serverResult.actions);
      expect(result.current.appointmentId).toBe('42');
    });

    rerender({ isOpen: true });
    expect(result.current.actions).toEqual(serverResult.actions);
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it('keeps fallback actions visible if /vardast/actions fails', async () => {
    const fallback = [{ title: 'صدور نسخه', app_key: 'p24pr' }];
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockedFetch.mockRejectedValueOnce(new Error('network error'));

    const { result } = renderHook(() => useHamiVardastActions('chat-2', true, true, fallback), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(mockedFetch).toHaveBeenCalledTimes(1));
    expect(result.current.actions).toEqual(fallback);
    errSpy.mockRestore();
  });
});
