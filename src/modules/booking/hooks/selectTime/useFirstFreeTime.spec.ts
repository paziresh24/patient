import { act, renderHook } from '@testing-library/react';
import { useFirstFreeTime } from './useFirstFreeTime';

let resolveFreeTurn: (value: any) => void;
const mockMutateAsync = jest.fn(() => new Promise(resolve => (resolveFreeTurn = resolve)));
jest.mock('@/common/apis/services/booking/getFreeTurn', () => ({
  useGetFreeTurn: () => ({ mutateAsync: mockMutateAsync, isLoading: false, isSuccess: false }),
}));
jest.mock('@/common/hooks/useWebView', () => () => false);
jest.mock('@/common/hooks/useApplication', () => () => false);

const params = { centerId: '408', serviceId: '3607', userCenterId: 'u', serverId: 's' };

describe('useFirstFreeTime', () => {
  beforeEach(() => mockMutateAsync.mockClear());

  it('reports getFreeTurn errors with their status while the time step is on screen', async () => {
    const onError = jest.fn();
    renderHook(() => useFirstFreeTime({ ...params, onError }));
    await act(async () => resolveFreeTurn({ data: { status: 29, message: 'down' } }));
    expect(onError).toHaveBeenCalledWith('down', 29);
  });

  it('every other doctor: a late answer is still reported, exactly as before', async () => {
    const onError = jest.fn();
    const { unmount } = renderHook(() => useFirstFreeTime({ ...params, onError }));
    unmount();
    await act(async () => resolveFreeTurn({ data: { status: 29, message: 'down' } }));
    expect(onError).toHaveBeenCalledWith('down', 29);
  });

  it('ignoreLateErrors (Dr. Taheri): an answer after the patient left the time step is dropped', async () => {
    const onError = jest.fn();
    const { unmount } = renderHook(() => useFirstFreeTime({ ...params, onError, ignoreLateErrors: true }));
    unmount();
    await act(async () => resolveFreeTurn({ data: { status: 29, message: 'down' } }));
    expect(onError).not.toHaveBeenCalled();
  });

  it('a free turn is never reported as an error', async () => {
    const onError = jest.fn();
    const { result } = renderHook(() => useFirstFreeTime({ ...params, onError, ignoreLateErrors: true }));
    await act(async () =>
      resolveFreeTurn({ data: { status: 1, result: { from: 10, to: 20, full_date: 'فردا', request_code: 'r1' } } }),
    );
    expect(onError).not.toHaveBeenCalled();
    expect(result.current.timeId).toBe('r1');
  });
});

describe('useFirstFreeTime — release_previous_hold (opening countdown flag, pairs with p24vclinic !301)', () => {
  beforeEach(() => mockMutateAsync.mockClear());

  it('flag on: the automatic request carries release_previous_hold: 1', () => {
    renderHook(() => useFirstFreeTime({ ...params, releasePreviousHold: true }));
    expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    expect(mockMutateAsync).toHaveBeenCalledWith({
      center_id: '408',
      service_id: '3607',
      server_id: 's',
      user_center_id: 'u',
      type: 'web',
      release_previous_hold: 1,
    });
  });

  it('flag off: exactly the request of before — no such field', () => {
    renderHook(() => useFirstFreeTime({ ...params }));
    expect(mockMutateAsync).toHaveBeenCalledWith({ center_id: '408', service_id: '3607', server_id: 's', user_center_id: 'u', type: 'web' });
    expect(Object.keys((mockMutateAsync.mock.calls[0] as any[])[0])).not.toContain('release_previous_hold');
  });

  it('flag on: an explicit getFirstFreeTime() (another call site) never carries it', async () => {
    const { result } = renderHook(() => useFirstFreeTime({ ...params, enabled: false, releasePreviousHold: true }));
    expect(mockMutateAsync).not.toHaveBeenCalled();
    act(() => void result.current.getFirstFreeTime());
    expect(Object.keys((mockMutateAsync.mock.calls[0] as any[])[0])).not.toContain('release_previous_hold');
  });
});
