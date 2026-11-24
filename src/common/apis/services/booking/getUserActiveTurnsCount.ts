import { clinicClient } from '@/common/apis/client';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { growthbook } from '@/common/growthbook/client';

export const USER_ACTIVE_TURNS_COUNT_KEY = 'user-active-turns-count';
// The badge does not need to be live: it is refreshed on book/cancel/move (see the invalidate hook),
// and otherwise at most once per window per user instead of on every route change.
export const USER_ACTIVE_TURNS_COUNT_STALE_TIME = 90_000;

export const getUserActiveTurnsCount = () => {
  const endpoints = growthbook.getFeatureValue<Record<string, string>>('booking:api-endpoints', {});

  return clinicClient.post(endpoints?.get_user_active_turns_count ?? '/api/getUserActiveTurnsCount');
};

/** One shared query for every badge (bottom nav + header menu): same key => one request per stale window. */
export const useUserActiveTurnsCount = (enabled: boolean) => {
  const userId = useUserInfoStore(state => state.info.id);
  const setTurnsCount = useUserInfoStore(state => state.setTurnsCount);

  return useQuery(
    [USER_ACTIVE_TURNS_COUNT_KEY, userId],
    async () => {
      const { data } = await getUserActiveTurnsCount();
      return data?.result as { presence: number } | undefined;
    },
    {
      enabled,
      staleTime: USER_ACTIVE_TURNS_COUNT_STALE_TIME,
      refetchOnWindowFocus: false,
      onSuccess: result => {
        if (result) setTurnsCount({ ...result });
      },
    },
  );
};

/** Call after something changes the user's active turns (book, cancel, move) so the badge is not stale. */
export const useInvalidateUserActiveTurnsCount = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries([USER_ACTIVE_TURNS_COUNT_KEY]);
};
