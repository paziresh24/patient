import { act, renderHook } from '@testing-library/react';
import { GROWTHBOOK_WAIT_MS, usePageView, VISITS_BEACON_FLAG } from './pageView';

const mockFlag = jest.fn();
const mockGb: { current: { ready: boolean } | undefined } = { current: { ready: true } };
const mockLegacyMutate = jest.fn();
const mockSendVisitBeacon = jest.fn();

jest.mock('@growthbook/growthbook-react', () => ({ useFeatureIsOn: (...a: unknown[]) => mockFlag(...a),
  useGrowthBook: () => mockGb.current,
}));
jest.mock('@tanstack/react-query', () => ({ useMutation: () => ({ mutate: mockLegacyMutate, isLoading: false }) }));
jest.mock('@/common/apis/client', () => ({
  clinicClient: { post: jest.fn() },
  drProfileClient: { defaults: { baseURL: 'https://drprofile.paziresh24.com' } },
}));
jest.mock('../auth/setTerminal', () => ({ setTerminal: jest.fn() }));
jest.mock('@/common/utils/formData', () => ({ __esModule: true, default: (o: unknown) => o }));
jest.mock('@/modules/profile/utils/visitBeacon', () => ({
  ...jest.requireActual('@/modules/profile/utils/visitBeacon'),
  sendVisitBeacon: (...a: unknown[]) => mockSendVisitBeacon(...a),
}));

const P = { ownerId: '09621846-6899-11f1-a747-005056903a9e', serverId: '132', type: 'doctor' };

describe('usePageView', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
    mockGb.current = { ready: true };
  });

  it('flag off (default): legacy vicControl path only, nothing sent to profile-api', () => {
    mockFlag.mockReturnValue(false);
    const { result } = renderHook(() => usePageView());
    result.current.mutate(P);
    expect(mockFlag).toHaveBeenCalledWith(VISITS_BEACON_FLAG);
    expect(mockLegacyMutate).toHaveBeenCalledWith(P);
    expect(mockSendVisitBeacon).not.toHaveBeenCalled();
  });

  it('flag on: beacon to drprofile only, vicControl is NOT called (no double counting)', () => {
    mockFlag.mockReturnValue(true);
    const { result } = renderHook(() => usePageView());
    result.current.mutate(P);
    expect(mockSendVisitBeacon).toHaveBeenCalledTimes(1);
    const [params, deps] = mockSendVisitBeacon.mock.calls[0];
    expect(params).toEqual({ ownerId: P.ownerId, serverId: '132', type: 'doctor' });
    expect(deps.baseUrl).toBe('https://drprofile.paziresh24.com');
    expect(mockLegacyMutate).not.toHaveBeenCalled();
  });

  it('keeps the mutation-like shape the pages rely on', () => {
    mockFlag.mockReturnValue(false);
    const { result } = renderHook(() => usePageView());
    expect(typeof result.current.mutate).toBe('function');
  });

  it('center pages use the same hook with type=center', () => {
    mockFlag.mockReturnValue(true);
    const { result } = renderHook(() => usePageView());
    result.current.mutate({ ownerId: '5532', serverId: '1', type: 'center' });
    expect(mockSendVisitBeacon.mock.calls[0][0]).toEqual({ ownerId: '5532', serverId: '1', type: 'center' });
  });

  describe('waits for GrowthBook before choosing the path', () => {
    it('called before ready, flag turns on after load: beacon only, never vicControl', () => {
      mockGb.current = { ready: false };
      mockFlag.mockReturnValue(false);
      const { result, rerender } = renderHook(() => usePageView());
      result.current.mutate(P);
      expect(mockSendVisitBeacon).not.toHaveBeenCalled();
      expect(mockLegacyMutate).not.toHaveBeenCalled();

      mockGb.current = { ready: true };
      mockFlag.mockReturnValue(true);
      rerender();
      expect(mockSendVisitBeacon).toHaveBeenCalledTimes(1);
      expect(mockLegacyMutate).not.toHaveBeenCalled();
    });

    it('called before ready, flag is off after load: legacy only, exactly once', () => {
      mockGb.current = { ready: false };
      mockFlag.mockReturnValue(false);
      const { result, rerender } = renderHook(() => usePageView());
      result.current.mutate(P);
      mockGb.current = { ready: true };
      rerender();
      rerender();
      expect(mockLegacyMutate).toHaveBeenCalledTimes(1);
      expect(mockLegacyMutate).toHaveBeenCalledWith(P);
      expect(mockSendVisitBeacon).not.toHaveBeenCalled();
    });

    it('never ready: falls back to legacy after the timeout (visit is not lost)', () => {
      jest.useFakeTimers();
      mockGb.current = { ready: false };
      mockFlag.mockReturnValue(false);
      const { result } = renderHook(() => usePageView());
      result.current.mutate(P);
      act(() => {
        jest.advanceTimersByTime(GROWTHBOOK_WAIT_MS - 1);
      });
      expect(mockLegacyMutate).not.toHaveBeenCalled();
      act(() => {
        jest.advanceTimersByTime(2);
      });
      expect(mockLegacyMutate).toHaveBeenCalledTimes(1);
      expect(mockSendVisitBeacon).not.toHaveBeenCalled();
    });

    it('ready after the timeout already fired: no second send', () => {
      jest.useFakeTimers();
      mockGb.current = { ready: false };
      mockFlag.mockReturnValue(false);
      const { result, rerender } = renderHook(() => usePageView());
      result.current.mutate(P);
      act(() => {
        jest.advanceTimersByTime(GROWTHBOOK_WAIT_MS + 1);
      });
      mockGb.current = { ready: true };
      mockFlag.mockReturnValue(true);
      rerender();
      expect(mockLegacyMutate).toHaveBeenCalledTimes(1);
      expect(mockSendVisitBeacon).not.toHaveBeenCalled();
    });

    it('unmount before ready: the pending visit is still sent (legacy)', () => {
      mockGb.current = { ready: false };
      mockFlag.mockReturnValue(false);
      const { result, unmount } = renderHook(() => usePageView());
      result.current.mutate(P);
      unmount();
      expect(mockLegacyMutate).toHaveBeenCalledTimes(1);
    });

    it('no GrowthBook instance (disabled): nothing to wait for, legacy immediately', () => {
      mockGb.current = undefined;
      mockFlag.mockReturnValue(false);
      const { result } = renderHook(() => usePageView());
      result.current.mutate(P);
      expect(mockLegacyMutate).toHaveBeenCalledTimes(1);
    });

    it('two calls before ready keep only the latest (SPA navigation)', () => {
      mockGb.current = { ready: false };
      mockFlag.mockReturnValue(true);
      const { result, rerender } = renderHook(() => usePageView());
      result.current.mutate(P);
      const Q = { ...P, ownerId: 'other-owner' };
      result.current.mutate(Q);
      mockGb.current = { ready: true };
      rerender();
      expect(mockSendVisitBeacon).toHaveBeenCalledTimes(1);
      expect(mockSendVisitBeacon.mock.calls[0][0].ownerId).toBe('other-owner');
    });
  });
});
