import { renderHook } from '@testing-library/react';
import { usePageView, VISITS_BEACON_FLAG } from './pageView';

const mockFlag = jest.fn();
const mockLegacyMutate = jest.fn();
const mockSendVisitBeacon = jest.fn();

jest.mock('@growthbook/growthbook-react', () => ({ useFeatureIsOn: (...a: unknown[]) => mockFlag(...a) }));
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
  beforeEach(() => jest.clearAllMocks());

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
});
