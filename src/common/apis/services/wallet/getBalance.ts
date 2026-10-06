import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { apiGatewayClient } from '@/common/apis/client';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import { useQuery } from '@tanstack/react-query';

export const FACTOR_BALANCE_SOURCE = 'user_accounts';

type GetBalanceParams = {
  source?: string;
};

export const getBalance = async (params?: GetBalanceParams) => {
  const query = params?.source ? { source: params.source } : undefined;
  return apiGatewayClient.get(`/katibe/v1/transactions/balance/p24`, {
    withCredentials: true,
    params: query,
  });
};

export const useGetBalance = (options?: any) => {
  const isLogin = useUserInfoStore(state => state.isLogin);
  const userId = useUserInfoStore(state => state.info.id);
  const { source, ...queryOptions } = options || {};
  return useQuery([ServerStateKeysEnum.WalletBalance, userId, source ?? ''], () => getBalance(source ? { source } : undefined), {
    staleTime: 30_000,
    ...queryOptions,
    enabled: isLogin && (queryOptions?.enabled ?? true),
  });
};
