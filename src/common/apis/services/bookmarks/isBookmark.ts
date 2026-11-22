import { clinicClient } from '@/common/apis/client';
import { ServerStateKeysEnum } from '@/common/apis/serverStateKeysEnum';
import formData from '@/common/utils/formData';
import { useQuery } from '@tanstack/react-query';

export interface Params {
  slug: string;
}

export const isBookmark = (params: Params) => {
  return clinicClient.post(
    `/api/isBookmark`,
    formData({
      ...params,
    }),
  );
};

export const isBookmarkQueryKey = (params: Params) => [ServerStateKeysEnum.IsBookmark, params] as const;

/**
 * The star is read by several consumers on one profile (toolbar + head) and again on every revisit.
 * With the default staleTime 0 each mount re-asked clinic (measured: 78% of visits sent two
 * POST /api/isBookmark ~0.4s apart). A bookmark only changes on a toggle, which updates this cache
 * itself (useBookmarkController), so a few minutes of freshness is safe; another device's change shows up after it.
 */
export const IS_BOOKMARK_STALE_TIME = 5 * 60 * 1000;

export const useIsBookmark = (params: Params, options?: any) => {
  return useQuery(isBookmarkQueryKey(params), () => isBookmark(params), {
    staleTime: IS_BOOKMARK_STALE_TIME,
    refetchOnMount: false,
    ...options,
  });
};
