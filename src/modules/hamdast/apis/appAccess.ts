import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { useUserInfoStore } from '@/modules/login/store/userInfo';

/**
 * Apps only visitors who already have them (an active widget or a past subscription) may see or open.
 * The app list and page responses are cached and shared, so the per-user decision comes from an uncached call.
 */
const INSTALLED_ONLY_APP_KEYS = ['nskhh_yar'];

export const isInstalledOnlyApp = (appKey?: string | null) => !!appKey && INSTALLED_ONLY_APP_KEYS.includes(appKey.trim().toLowerCase());

export const getHamdastAppAccess = async (appKey: string) => {
  const { data } = await axios.get<{ allowed: boolean }>(`https://hamdast.paziresh24.com/api/v1/apps/${appKey}/access/`, {
    withCredentials: true,
  });
  return data?.allowed !== false;
};

/** Drops installed-only apps the current user does not have; a failed check hides them. */
export const filterInstalledOnlyApps = async <T extends { app_key: string }>(apps: T[]): Promise<T[]> => {
  const checks = await Promise.all(
    apps.map(async app => {
      if (!isInstalledOnlyApp(app.app_key)) return true;
      try {
        return await getHamdastAppAccess(app.app_key);
      } catch {
        return false;
      }
    }),
  );
  return apps.filter((_, index) => checks[index]);
};

export const useHamdastAppAccess = (appKey?: string | null) => {
  const userPending = useUserInfoStore(state => state.pending);
  const userId = useUserInfoStore(state => state.info?.id);
  const restricted = isInstalledOnlyApp(appKey);

  const query = useQuery({
    queryKey: ['hamdast-app-access', appKey, userId],
    queryFn: () => getHamdastAppAccess(appKey as string),
    enabled: restricted && !userPending,
    staleTime: 60 * 1000,
    retry: false,
  });

  return {
    restricted,
    isLoading: restricted && (userPending || query.isLoading),
    allowed: !restricted || query.data === true,
  };
};
