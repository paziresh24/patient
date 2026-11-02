import { useQuery } from '@tanstack/react-query';
import { isSecureCall, loadVisitChannels, secureCallKey } from '../../apis/secureCall';
import { syncSecureCall } from '../../utils/settingsSyncHandlers';

/** The secure-call switch of the chat settings: the value comes from the server, a change goes through the settings queue. */
export const useSecureCall = (enabled: boolean) => {
  const query = useQuery(secureCallKey, loadVisitChannels, { enabled, retry: 2, retryDelay: 1500, staleTime: 0 });
  return {
    available: query.data !== undefined,
    loading: query.isLoading,
    failed: query.isError,
    retry: () => query.refetch(),
    active: !!query.data?.some(item => isSecureCall(item) && item.channel.trim() !== ''),
    setActive: (on: boolean) => syncSecureCall({ on }),
  };
};
