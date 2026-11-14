import { useQuery } from '@tanstack/react-query';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import {
  fetchMyPlusSubscription,
  readCachedPlusSubscription,
  writeCachedPlusSubscription,
  type MyPlusSubscription,
} from '../../../../lib/plus/plusClient';

/**
 * Plus for this doctor, saved on the device for the next visit. An answer for another account (the session changed
 * under the page) is dropped; when Plus cannot be reached the last saved answer stays.
 */
export const fetchAndKeep = async (userId: string | number): Promise<MyPlusSubscription | null> => {
  const data = await fetchMyPlusSubscription();
  if (data?.user_id && String(data.user_id) !== String(userId)) return null;
  if (data) writeCachedPlusSubscription(userId, data);
  return data ?? readCachedPlusSubscription(userId)?.data ?? null;
};

/**
 * The doctor's own Pro (Plus) subscription, running or not; null while loading, logged out, or when Plus is unreachable.
 * Shows the last saved answer at once and refreshes it in the background.
 */
export const usePlusSubscription = () => {
  const userId = useUserInfoStore(state => state.info?.id);
  return useQuery(['plus-subscription', userId], () => fetchAndKeep(userId as string | number), {
    enabled: !!userId,
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    initialData: () => readCachedPlusSubscription(userId)?.data,
    initialDataUpdatedAt: () => readCachedPlusSubscription(userId)?.at,
  });
};
