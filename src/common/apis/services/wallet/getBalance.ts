import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { apiGatewayClient } from '@/common/apis/client';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { useQuery } from '@tanstack/react-query';

export const getBalance = async () => {
  return apiGatewayClient.get(`/katibe/v1/transactions/balance/p24`, { withCredentials: true });
};

export const useGetBalance = (options?: any) => {
  const isLogin = useUserInfoStore(state => state.isLogin);
  const userId = useUserInfoStore(state => state.info.id);
  return useQuery([ServerStateKeysEnum.WalletBalance, userId], () => getBalance(), {
    staleTime: 30_000,
    ...options,
    enabled: isLogin && (options?.enabled ?? true),
  });
};
