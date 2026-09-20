import useCustomize from '@/common/hooks/useCustomize';
import useShare from '@/common/hooks/useShare';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import config from 'next/config';
import { useRouter } from 'next/router';
import { sendDoctorProfileShareEvent } from '../events/shareEvents';
import { useBookmarkController } from './useBookmarkController';
const { publicRuntimeConfig } = config();

interface useToolBarControllerProps {
  slug: string;
  displayName: string;
  documentTitle: string;
  editable?: boolean;
}

export const useToolBarController = ({ slug, displayName, documentTitle, editable }: useToolBarControllerProps) => {
  const router = useRouter();
  const bookmarkController = useBookmarkController({ slug });
  const share = useShare();
  const isLogin = useUserInfoStore(state => state.isLogin);
  const user = useUserInfoStore(state => state.info);
  const { handleOpenLoginModal } = useLoginModalContext();
  const { customize } = useCustomize();

  const toolBarItems = [
    customize.bookMark && {
      type: 'bookmark',
      action: () => {
        if (!isLogin)
          return handleOpenLoginModal({
            state: true,
            title: 'برای ذخیره پزشک ابتدا باید وارد شوید.',
          });

        bookmarkController.toggleBookMark();
      },
      isBookmarked: bookmarkController.isBookmark,
    },
    {
      type: 'share',
      action: async () => {
        const url = `${window.location.origin}/dr/${slug}?utm_source=doctorprofile-share-button&utm_medium=doctorprofile&utm_campaign=doctorprofile`;
        const result = await share({
          title: documentTitle,
          text: `${displayName} در پذیرش۲۴`,
          url,
        });
        // Only a share that happened is reported; a dismissed sheet is not a share.
        if (result === 'native' || result === 'clipboard') sendDoctorProfileShareEvent({ slug, method: result });
      },
    },
    customize.showContribute &&
      !editable && {
        type: 'edit',
        action: () => {
          router.push(`https://survey.porsline.ir/s/35ggjRX?slug=${encodeURI(encodeURIComponent(slug))}&user-cell=${user?.cell ?? ''}`);
        },
      },
  ].filter(Boolean);

  return toolBarItems;
};
