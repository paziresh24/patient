import { renderHook } from '@testing-library/react';
import { usePageView } from './pageView';
import { isPWA } from '@/common/utils/isPwa';

const mockSendVisitBeacon = jest.fn();
jest.mock('@/common/utils/isPwa', () => ({ isPWA: jest.fn(() => false) }));

jest.mock('@/common/apis/client', () => ({
  drProfileClient: { defaults: { baseURL: 'https://drprofile.paziresh24.com' } },
}));
jest.mock('@/modules/profile/utils/visitBeacon', () => ({
  ...jest.requireActual('@/modules/profile/utils/visitBeacon'),
  sendVisitBeacon: (...a: unknown[]) => mockSendVisitBeacon(...a),
}));

const P = { ownerId: '09621846-6899-11f1-a747-005056903a9e', serverId: '132', type: 'doctor' };

describe('usePageView', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (isPWA as jest.Mock).mockReturnValue(false);
  });

  it('sends the beacon to drprofile immediately (no flag, no waiting)', () => {
    const { result } = renderHook(() => usePageView());
    result.current.mutate(P);
    expect(mockSendVisitBeacon).toHaveBeenCalledTimes(1);
    const [params, deps] = mockSendVisitBeacon.mock.calls[0];
    expect(params).toEqual({ ownerId: P.ownerId, serverId: '132', type: 'doctor', gateway: 'web' });
    expect(deps.baseUrl).toBe('https://drprofile.paziresh24.com');
  });

  it('center pages use the same hook with type=center', () => {
    const { result } = renderHook(() => usePageView());
    result.current.mutate({ ownerId: '5532', serverId: '1', type: 'center' });
    expect(mockSendVisitBeacon.mock.calls[0][0]).toEqual({ ownerId: '5532', serverId: '1', type: 'center', gateway: 'web' });
  });

  it('mutate keeps a stable identity across renders (page effects depend on it)', () => {
    const { result, rerender } = renderHook(() => usePageView());
    const first = result.current.mutate;
    rerender();
    expect(result.current.mutate).toBe(first);
  });

  it('inside the app shell (TWA/PWA) the beacon says gateway=app', () => {
    (isPWA as jest.Mock).mockReturnValue(true);
    const { result } = renderHook(() => usePageView());
    result.current.mutate(P);
    expect(mockSendVisitBeacon.mock.calls[0][0].gateway).toBe('app');
  });
});
