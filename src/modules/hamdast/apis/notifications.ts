import { getInbox, inboxQueryKey, toLegacyInboxBody } from '@/common/apis/services/notifications/inbox';
import { useQuery } from '@tanstack/react-query';

export interface Params {}

export const getNotifications = async () => {
  return { data: toLegacyInboxBody(await getInbox()) };
};

export const useGetNotifications = (_data?: Params, options?: any) => {
  return useQuery(['getNotifications', ...inboxQueryKey], getNotifications, options);
};
