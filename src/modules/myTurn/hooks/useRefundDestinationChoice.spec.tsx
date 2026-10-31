import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { ReactNode } from 'react';

const mockFlag = { on: true };
const mockGet = jest.fn();
const mockPut = jest.fn();
const mockSendEvent = jest.fn();

jest.mock('@growthbook/growthbook-react', () => ({ useFeatureIsOn: () => mockFlag.on }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: mockSendEvent }) }));
jest.mock('@/common/apis/client', () => ({
  apiGatewayClient: { get: (...args: unknown[]) => mockGet(...args), put: (...args: unknown[]) => mockPut(...args) },
}));

import { useRefundDestinationChoice } from './useRefundDestinationChoice';

const twoOptions = {
  status: true,
  book_id: 'B-1',
  rail: 'paymentgateway',
  options: [
    { id: 'wallet', available: true },
    { id: 'original_rail', available: true },
  ],
  suggested: 'original_rail',
  auto_refund_split_payment: true,
};

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
);
const render = (props: { bookId?: string; isOpen: boolean; eligible: boolean }) =>
  renderHook(() => useRefundDestinationChoice(props), { wrapper });

beforeEach(() => {
  mockFlag.on = true;
  mockGet.mockReset().mockResolvedValue({ data: twoOptions });
  mockPut.mockReset().mockResolvedValue({ data: { status: true } });
  mockSendEvent.mockReset();
});

describe('useRefundDestinationChoice — today’s behaviour when not rolled out', () => {
  it('flag off: no request, nothing shown, cancel proceeds', async () => {
    mockFlag.on = false;
    const { result } = render({ bookId: 'B-1', isOpen: true, eligible: true });
    expect(result.current.showChoice).toBe(false);
    expect(result.current.isLoading).toBe(false);
    await expect(result.current.commit()).resolves.toBe(true);
    expect(mockGet).not.toHaveBeenCalled();
    expect(mockPut).not.toHaveBeenCalled();
    expect(mockSendEvent.mock.calls[0][0]).toMatchObject({
      group: 'refund-destination',
      type: 'hidden',
      event: { book_id: 'B-1', reason: 'flag_off' },
    });
  });

  it('not eligible (not refundable / visit request / no policy): no request', async () => {
    const { result } = renderHook(
      () => useRefundDestinationChoice({ bookId: 'B-1', isOpen: true, eligible: false, context: { refundable: false, is_paid: true } }),
      { wrapper },
    );
    await expect(result.current.commit()).resolves.toBe(true);
    expect(mockGet).not.toHaveBeenCalled();
    expect(mockSendEvent.mock.calls[0][0].event).toMatchObject({ reason: 'not_eligible', refundable: false, is_paid: true });
  });

  it('single option (snapp, wallet-paid): nothing shown, no PUT', async () => {
    mockGet.mockResolvedValue({ data: { ...twoOptions, rail: 'snapppay', options: [{ id: 'original_rail', available: true }] } });
    const { result } = render({ bookId: 'B-1', isOpen: true, eligible: true });
    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.showChoice).toBe(false);
    await expect(result.current.commit()).resolves.toBe(true);
    expect(mockPut).not.toHaveBeenCalled();
    expect(mockSendEvent.mock.calls[0][0].event).toMatchObject({ reason: 'single_option', rail: 'snapppay', options: ['original_rail'] });
  });

  it('GET fails: nothing shown, cancel proceeds as today', async () => {
    mockGet.mockRejectedValue(Object.assign(new Error('down'), { response: { status: 502 }, code: 'ERR_BAD_RESPONSE' }));
    const { result } = render({ bookId: 'B-1', isOpen: true, eligible: true });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.showChoice).toBe(false);
    await expect(result.current.commit()).resolves.toBe(true);
    expect(mockSendEvent.mock.calls[0][0].event).toMatchObject({
      reason: 'service_error',
      http_status: 502,
      error_code: 'ERR_BAD_RESPONSE',
      error_message: 'down',
    });
  });

  it('status=false from Katibe: nothing shown, reason logged', async () => {
    mockGet.mockResolvedValue({ data: { ...twoOptions, status: false } });
    const { result } = render({ bookId: 'B-1', isOpen: true, eligible: true });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await expect(result.current.commit()).resolves.toBe(true);
    expect(mockSendEvent.mock.calls[0][0].event).toMatchObject({ reason: 'status_false' });
  });
});

describe('useRefundDestinationChoice — rolled out', () => {
  it('two options: default = suggested (card); saves the pick for this booking', async () => {
    const { result } = render({ bookId: 'B-1', isOpen: true, eligible: true });
    await waitFor(() => expect(result.current.showChoice).toBe(true));
    expect(result.current.selected).toBe('original_rail');
    expect(result.current.railLabel).toBe('کارت بانکی');
    act(() => result.current.setSelected('wallet'));
    let ok = false;
    await act(async () => {
      ok = await result.current.commit();
    });
    expect(ok).toBe(true);
    expect(mockPut).toHaveBeenCalledWith(
      '/katibe/v1/receipts/bookings/B-1/refund-destination',
      { destination: 'wallet' },
      expect.anything(),
    );
    const event = mockSendEvent.mock.calls[0][0];
    expect(event.event).toMatchObject({ book_id: 'B-1', selected: 'wallet', saved: true });
    expect(JSON.stringify(event)).not.toMatch(/national|phone|cell/i);
  });

  it('PUT fails: commit is false (the cancel must not run)', async () => {
    mockPut.mockRejectedValue(new Error('500'));
    const { result } = render({ bookId: 'B-1', isOpen: true, eligible: true });
    await waitFor(() => expect(result.current.showChoice).toBe(true));
    let ok = true;
    await act(async () => {
      ok = await result.current.commit();
    });
    expect(ok).toBe(false);
  });

  it('double click: second commit while saving is refused', async () => {
    let release: (v: unknown) => void = () => {};
    mockPut.mockReturnValue(new Promise(resolve => (release = resolve)));
    const { result } = render({ bookId: 'B-1', isOpen: true, eligible: true });
    await waitFor(() => expect(result.current.showChoice).toBe(true));
    let first: Promise<boolean> = Promise.resolve(false);
    let second = true;
    await act(async () => {
      first = result.current.commit();
      second = await result.current.commit();
      release({ data: { status: true } });
    });
    expect(second).toBe(false);
    await expect(first).resolves.toBe(true);
    expect(mockPut).toHaveBeenCalledTimes(1);
  });
});
