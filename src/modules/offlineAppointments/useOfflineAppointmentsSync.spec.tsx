import { act, renderHook, waitFor } from '@testing-library/react';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useOfflineAppointmentsSync } from './useOfflineAppointmentsSync';

jest.mock('next/config', () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));

let mockNewApp = false;
jest.mock('@/common/hooks/useIsNewAppShell', () => ({ __esModule: true, default: () => mockNewApp, useIsNewAppShell: () => mockNewApp }));

const mockEnsureWorker = jest.fn((_opts: unknown) => Promise.resolve());
jest.mock('@/modules/offline/appServiceWorker', () => ({ ensureAppServiceWorker: (opts: unknown) => mockEnsureWorker(opts) }));

// The sync module is now loaded on demand: this mock also tells whether it was asked for at all.
const mockSync = jest.fn((_userId: string) => Promise.resolve());
let mockSyncModuleLoaded = false;
jest.mock('./sync', () => {
  mockSyncModuleLoaded = true;
  return { syncOfflineAppointments: (userId: string) => mockSync(userId) };
});

const flush = () => act(() => new Promise(r => setTimeout(r, 0)));

beforeEach(() => {
  mockNewApp = false;
  mockSync.mockClear();
  mockEnsureWorker.mockClear();
  useUserInfoStore.setState({ isLogin: false, info: {} });
});

describe('useOfflineAppointmentsSync', () => {
  it('guest in the new app: nothing runs and the sync code is not loaded', async () => {
    mockNewApp = true;
    renderHook(() => useOfflineAppointmentsSync());
    await flush();
    expect(mockEnsureWorker).not.toHaveBeenCalled();
    expect(mockSync).not.toHaveBeenCalled();
    expect(mockSyncModuleLoaded).toBe(false);
  });

  it('signed-in user on the website (not the new app): nothing runs', async () => {
    useUserInfoStore.setState({ isLogin: true, info: { id: '42' } });
    renderHook(() => useOfflineAppointmentsSync());
    await flush();
    expect(mockSync).not.toHaveBeenCalled();
    expect(mockEnsureWorker).not.toHaveBeenCalled();
  });

  it('signed-in user in the new app: worker + sync for that user, again on visibility/online', async () => {
    mockNewApp = true;
    useUserInfoStore.setState({ isLogin: true, info: { id: '42' } });
    renderHook(() => useOfflineAppointmentsSync());
    await waitFor(() => expect(mockSync).toHaveBeenCalledWith('42'));
    expect(mockEnsureWorker).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(mockSync).toHaveBeenCalledTimes(2));
  });
});
