import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiGatewayClient, clinicClient } from '@/common/apis/client';
import { getBooksTelemetry } from '@/common/apis/services/booking/getBookDetails';
import useInvoice from './useInvoice';

jest.mock('@/common/apis/client', () => ({ apiGatewayClient: jest.fn(), clinicClient: jest.fn() }));
jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (select: any) => select(LOGIN_STATE),
}));
jest.mock('@/common/apis/services/factor/consultInvoice', () => ({ useConsultInvoice: jest.fn() }));
jest.mock('@/common/apis/services/booking/getBookDetails', () => {
  const { useQuery } = jest.requireActual('@tanstack/react-query');
  const getBookDetails = jest.fn((params: any) => {
    const startedAt = Date.now();
    return (clinicClient as unknown as jest.Mock)().then(
      (res: any) => {
        telemetryState.durationMs = Date.now() - startedAt;
        telemetryState.httpStatus = res?.status;
        telemetryState.error = undefined;
        return res;
      },
      (error: any) => {
        telemetryState.durationMs = Date.now() - startedAt;
        telemetryState.httpStatus = error?.response?.status;
        telemetryState.error = error?.response?.data?.message ?? error?.message;
        throw error;
      },
    );
  });
  const telemetryState: { durationMs?: number; httpStatus?: number; error?: string; attempts: number } = { attempts: 0 };
  return {
    getBookDetails,
    getBooksTelemetry: telemetryState,
    useGetBookDetails: () => ({ isLoading: false }),
    useBookDetailsQuery: ({ bookId, enabled = true }: { bookId?: string; enabled?: boolean }) =>
      useQuery(
        ['bookFactorDetails', bookId],
        () => {
          telemetryState.attempts += 1;
          return getBookDetails({ book_id: bookId!.toString(), type: 'factor' });
        },
        { enabled: enabled && !!bookId, staleTime: 30_000, refetchOnWindowFocus: false, retry: false },
      ),
  };
});

const LOGIN_STATE = { isLogin: false, pending: false };

const getConsultInvoiceMock = () => useConsultInvoice as unknown as jest.Mock;
const getBookDetailsMock = () => getBookDetails as unknown as jest.Mock;

import { useConsultInvoice } from '@/common/apis/services/factor/consultInvoice';
import { getBookDetails } from '@/common/apis/services/booking/getBookDetails';

const queryWrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    client,
    wrapper: ({ children }: any) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  };
};

beforeEach(() => {
  (apiGatewayClient as unknown as jest.Mock).mockReset();
  (clinicClient as unknown as jest.Mock).mockReset();
  getBookDetailsMock().mockClear();
  const telemetry = getBooksTelemetry as { attempts: number; durationMs?: number; httpStatus?: number; error?: string };
  telemetry.attempts = 0;
  telemetry.durationMs = undefined;
  telemetry.httpStatus = undefined;
  telemetry.error = undefined;
  getConsultInvoiceMock().mockReset();
  getConsultInvoiceMock().mockReturnValue({ isLoading: false, status: 'idle', error: null });
  LOGIN_STATE.isLogin = false;
  LOGIN_STATE.pending = false;
});

it('loads a guest invoice and reuses its price when returning to the same service', async () => {
  (apiGatewayClient as unknown as jest.Mock).mockResolvedValue({ data: { result: { payable_cost: '1030000', service_price: '1000000', vat: '30000' } } });
  const { client, wrapper } = queryWrapper();
  const params = { centerId: '5532', serviceId: 'service', userCenterId: 'doctor' };
  const first = renderHook(() => useInvoice(params), { wrapper });
  await waitFor(() => expect(first.result.current.totalPrice).toBe('1030000'));
  first.unmount();
  const second = renderHook(() => useInvoice(params), { wrapper });
  expect(second.result.current.price).toBe('1000000');
  expect(second.result.current.isLoading).toBe(false);
  expect(apiGatewayClient).toHaveBeenCalledTimes(1);
  second.unmount();
  client.clear();
});

it('fires POST /api/getBooks once even when serviceId/userCenterId arrive late', async () => {
  LOGIN_STATE.isLogin = true;
  (clinicClient as unknown as jest.Mock).mockResolvedValue({
    status: 200,
    data: { result: [{ book_payable_cost: '750000', user_center_id: 'uc1', services: [] }] },
  });
  const { client, wrapper } = queryWrapper();
  const { rerender, result } = renderHook(props => useInvoice(props), {
    initialProps: { bookId: 'book-1', centerId: '188' } as any,
    wrapper,
  });
  await waitFor(() => expect(result.current.price).toBe('750000'));
  // Late-arriving props (book details resolving service/user_center) must NOT refetch.
  rerender({ bookId: 'book-1', centerId: '188', serviceId: 'svc-1', userCenterId: 'uc1' });
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 20));
  });
  expect(getBookDetailsMock()).toHaveBeenCalledTimes(1);
  expect(getBookDetailsMock()).toHaveBeenCalledWith({ book_id: 'book-1', type: 'factor' });
  client.clear();
});

it('reports get_books diagnostics while the price is missing after an error', async () => {
  LOGIN_STATE.isLogin = true;
  (clinicClient as unknown as jest.Mock).mockRejectedValue({ message: 'Network Error', response: { status: 504 } });
  const { client, wrapper } = queryWrapper();
  const { result } = renderHook(() => useInvoice({ bookId: 'book-2', centerId: '188' }), { wrapper });
  await waitFor(() => expect(result.current.priceDiagnostics?.get_books_status).toBe('error'));
  expect(result.current.price).toBeUndefined();
  expect(result.current.priceDiagnostics?.price_source).toBe('get_books');
  expect(result.current.priceDiagnostics?.get_books_http_status).toBe(504);
  expect(result.current.priceDiagnostics?.get_books_error).toBe('Network Error');
  expect(result.current.priceDiagnostics?.get_books_attempts).toBe(1);
  expect(result.current.priceDiagnostics?.get_books_has_row).toBe(false);
  client.clear();
});

it('reports a 200-without-row as has_row=false (factor missing on the book)', async () => {
  LOGIN_STATE.isLogin = true;
  (clinicClient as unknown as jest.Mock).mockResolvedValue({ status: 200, data: { result: [] } });
  const { client, wrapper } = queryWrapper();
  const { result } = renderHook(() => useInvoice({ bookId: 'book-3', centerId: '188' }), { wrapper });
  await waitFor(() => expect(result.current.priceDiagnostics?.get_books_status).toBe('success'));
  expect(result.current.priceDiagnostics?.price_source).toBe('get_books');
  expect(result.current.priceDiagnostics?.get_books_has_row).toBe(false);
  expect(result.current.priceDiagnostics?.get_books_has_price).toBe(false);
  expect(result.current.price).toBeUndefined();
  client.clear();
});

it('uses the consult invoice for center 5532 and does not fetch getBooks from the hook', async () => {
  LOGIN_STATE.isLogin = true;
  getConsultInvoiceMock().mockReturnValue({
    isLoading: false,
    status: 'success',
    error: null,
    mutateAsync: jest.fn().mockResolvedValue({ data: { result: { book_price: '900000', service_price: '800000', vat: '100000' } } }),
  });
  const { client, wrapper } = queryWrapper();
  const { result } = renderHook(() => useInvoice({ bookId: 'book-4', centerId: '5532' }), { wrapper });
  await waitFor(() => expect(result.current.price).toBe('800000'));
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 20));
  });
  expect(getBookDetailsMock()).not.toHaveBeenCalled();
  expect(result.current.totalPrice).toBe('900000');
  expect(result.current.priceDiagnostics?.price_source).toBe('consult_invoice');
  expect(result.current.priceDiagnostics?.consult_invoice_has_price).toBe(true);
  client.clear();
});
