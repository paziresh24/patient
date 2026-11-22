import { useBookmark } from '@/common/apis/services/bookmarks/bookmark';
import { useDeleteBookmark } from '@/common/apis/services/bookmarks/deleteBookmark';
import { isBookmarkQueryKey, useIsBookmark } from '@/common/apis/services/bookmarks/isBookmark';
import { ClinicStatus } from '@/common/constants/status/clinicStatus';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

interface useBookmarkProps {
  slug: string;
}

export const useBookmarkController = ({ slug }: useBookmarkProps) => {
  const isLogin = useUserInfoStore(state => state.isLogin);
  const isBookmark = useIsBookmark(
    { slug },
    {
      enabled: isLogin,
    },
  );
  const queryClient = useQueryClient();
  const bookmark = useBookmark();
  const deleteBookmark = useDeleteBookmark();
  const [currentBookMarkStatus, setCurrentBookMarkStatus] = useState(false);

  useEffect(() => {
    setCurrentBookMarkStatus(isBookmark.data?.data?.status === ClinicStatus.BOOKMARK_EXISTS);
  }, [isBookmark.data]);

  // isBookmark is cached for minutes: keep that cache in step with a toggle, or leaving and coming back
  // to this profile would show the star as it was before the tap.
  const syncCache = (status: ClinicStatus) =>
    queryClient.setQueryData(isBookmarkQueryKey({ slug }), (old: any) => ({
      ...(old ?? {}),
      data: { ...(old?.data ?? {}), status },
    }));
  const refreshCache = () => queryClient.invalidateQueries(isBookmarkQueryKey({ slug }));

  const toggleBookMark = () => {
    setCurrentBookMarkStatus(prev => !prev);
    if (currentBookMarkStatus)
      return deleteBookmark.mutate(
        { slug },
        { onSuccess: () => syncCache(ClinicStatus.BOOKMARK_NOT_EXISTS), onError: refreshCache },
      );
    return bookmark.mutate({ slug }, { onSuccess: () => syncCache(ClinicStatus.BOOKMARK_EXISTS), onError: refreshCache });
  };

  return {
    isBookmark: currentBookMarkStatus,
    toggleBookMark,
  };
};
