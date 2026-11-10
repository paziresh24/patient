import axios from 'axios';
import { useQuery } from '@tanstack/react-query';
import { useUserInfoStore } from '@/modules/login/store/userInfo';

/**
 * A disabled app (`apps.disabled`) may only be seen or opened by visitors who already have it
 * (an active widget or a past subscription). The app list and page responses are shared, so the
 * per-user decision comes from an uncached call that is made only for disabled apps.
 */
export const getHamdastAppAccess = async (appKey: string) => {
  const { data } = await axios.get<{ allowed: boolean; redirect_url?: string }>(
    `https://hamdast.paziresh24.com/api/v1/apps/${appKey}/access/`,
    { withCredentials: true },
  );
  return data?.allowed !== false;
};

/** Drops disabled apps the current user does not have; a failed check hides them. */
export const filterDisabledApps = async <T extends { app_key: string; disabled?: boolean }>(apps: T[]): Promise<T[]> => {
  const checks = await Promise.all(
    apps.map(async app => {
      if (!app.disabled) return true;
      try {
        return await getHamdastAppAccess(app.app_key);
      } catch {
        return false;
      }
    }),
  );
  return apps.filter((_, index) => checks[index]);
};

/** Only http(s) URLs and site-relative paths are followed. */
export const getSafeRedirectUrl = (value?: string | null) => {
  const url = value?.trim();
  if (!url) return null;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol) ? url : null;
  } catch {
    return null;
  }
};

export const useHamdastAppAccess = (appKey?: string | null, disabled?: boolean) => {
  const userPending = useUserInfoStore(state => state.pending);
  const userId = useUserInfoStore(state => state.info?.id);
  const restricted = !!disabled;

  const query = useQuery({
    queryKey: ['hamdast-app-access', appKey, userId],
    queryFn: () => getHamdastAppAccess(appKey as string),
    enabled: restricted && !!appKey && !userPending,
    staleTime: 60 * 1000,
    retry: false,
  });

  return {
    restricted,
    isLoading: restricted && (userPending || query.isLoading),
    allowed: !restricted || query.data === true,
  };
};
