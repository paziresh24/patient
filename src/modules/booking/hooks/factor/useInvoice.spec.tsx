import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiGatewayClient } from '@/common/apis/client';
import useInvoice from './useInvoice';

jest.mock('@/common/apis/client', () => ({ apiGatewayClient: jest.fn() }));
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (select: any) => select({ isLogin: false }) }));
jest.mock('@/common/apis/services/booking/getBookDetails', () => ({ useGetBookDetails: () => ({ isLoading: false }) }));
jest.mock('@/common/apis/services/factor/consultInvoice', () => ({ useConsultInvoice: () => ({ isLoading: false }) }));

it('loads a guest invoice and reuses its price when returning to the same service', async () => {
  (apiGatewayClient as unknown as jest.Mock).mockResolvedValue({ data: { result: { payable_cost: '1030000', service_price: '1000000', vat: '30000' } } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: any) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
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