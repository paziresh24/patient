import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiGatewayClient } from '@/common/apis/client';
import { useGetBalance } from './getBalance';
let mockUser = { isLogin: false, info: { id: 'user-a' } };
jest.mock('@/modules/login/store/userInfo', () => ({ useUserInfoStore: (select: any) => select(mockUser) }));
jest.mock('@/common/apis/client', () => ({ apiGatewayClient: { get: jest.fn() } }));

it('does not fetch for guests and reuses the logged-in balance across pages', async () => {
  (apiGatewayClient.get as jest.Mock).mockResolvedValue({ data: { data: { balance: 1404000 } } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: any) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const warmup = renderHook(() => useGetBalance(), { wrapper });
  expect(apiGatewayClient.get).not.toHaveBeenCalled();
  mockUser.isLogin = true;
  warmup.rerender();
  await waitFor(() => expect(warmup.result.current.isSuccess).toBe(true));
  expect(apiGatewayClient.get).toHaveBeenCalledWith('/katibe/v1/transactions/balance/p24', {
    withCredentials: true,
    params: undefined,
  });
  const factor = renderHook(() => useGetBalance(), { wrapper });
  expect(factor.result.current.data.data.data.balance).toBe(1404000);
  expect(apiGatewayClient.get).toHaveBeenCalledTimes(1);
  mockUser = { isLogin: true, info: { id: 'user-b' } };
  factor.rerender();
  expect(factor.result.current.data).toBeUndefined();
  factor.unmount();
  warmup.unmount();
  client.clear();
});

it('factor v2 hits the snapshot path without source', async () => {
  (apiGatewayClient.get as jest.Mock).mockResolvedValue({ data: { data: { balance: 1404000 } } });
  mockUser = { isLogin: true, info: { id: 'user-a' } };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: any) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const factor = renderHook(() => useGetBalance({ version: 'v2' }), { wrapper });
  await waitFor(() => expect(factor.result.current.isSuccess).toBe(true));
  expect(apiGatewayClient.get).toHaveBeenCalledWith('/katibe/v2/transactions/balance/p24', {
    withCredentials: true,
    params: undefined,
  });
  factor.unmount();
  client.clear();
});