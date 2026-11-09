import { useBookmark } from '@/common/apis/services/bookmarks/bookmark';
import { useDeleteBookmark } from '@/common/apis/services/bookmarks/deleteBookmark';
import { getBookmarksList } from '@/common/apis/services/bookmarks/getBookmarksList';
import BookmarkIcon from '@/common/components/icons/bookmark';
import ShareIcon from '@/common/components/icons/share';
import useCustomize from '@/common/hooks/useCustomize';
import useShare from '@/common/hooks/useShare';
import { splunkInstance } from '@/common/services/splunk';
import { useLoginModalContext } from '@/modules/login/context/loginModal';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQuery } from '@tanstack/react-query';
import { MouseEvent, useState } from 'react';

/**
 * «ذخیره» و «اشتراک‌گذاری» روی کارت نتیجهٔ جستجو.
 *
 * رویدادها: گروهِ مستقلِ `search_card_actions` (نه `search_metrics` که بازدید و کلیکِ کارت‌ها در آن است)
 * تا شمارش این دو کنش با آن‌ها قاطی نشود. event_type ها:
 *   search_card_actions-bookmark_click   { slug, action: add|remove, logged_in }
 *   search_card_actions-bookmark_result  { slug, action, ok }
 *   search_card_actions-share_click      { slug, share_method: native|clipboard|dismissed|failed }
 * فیلدهای terminal_id / current_url / is_application را خودِ splunkInstance اضافه می‌کند.
 */
export const SEARCH_CARD_ACTIONS_GROUP = 'search_card_actions';

const send = (type: string, event: Record<string, unknown>) =>
  splunkInstance('search').sendEvent({ group: SEARCH_CARD_ACTIONS_GROUP, type: `${SEARCH_CARD_ACTIONS_GROUP}-${type}`, event, keepalive: true });

/** One list request shared by every card on the page (react-query dedupes by key), only for logged-in users. */
const useSavedSlugs = () => {
  const isLogin = useUserInfoStore(state => state.isLogin);
  const query = useQuery(['search-card-saved-slugs'], getBookmarksList, {
    enabled: isLogin,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    select: res => new Set<string>((res?.data?.result ?? []).map((item: { slug?: string }) => item?.slug).filter(Boolean)),
  });
  return { isLogin, saved: query.data };
};

const buttonClass = 'flex items-center justify-center w-8 h-8 rounded-full text-slate-500 active:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500';

export const useCardActionHandlers = (slug: string, title?: string) => {
  const { customize } = useCustomize();
  const { isLogin, saved } = useSavedSlugs();
  const { handleOpenLoginModal } = useLoginModalContext();
  const share = useShare();
  const bookmark = useBookmark();
  const deleteBookmark = useDeleteBookmark();
  const [override, setOverride] = useState<boolean | undefined>();
  const isSaved = override ?? saved?.has(slug) ?? false;

  const handleBookmark = async (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const action = isSaved ? 'remove' : 'add';
    send('bookmark_click', { slug, action, logged_in: isLogin });
    if (!isLogin) {
      handleOpenLoginModal({ state: true, title: 'برای ذخیره پزشک ابتدا باید وارد شوید.' });
      return;
    }
    setOverride(!isSaved);
    try {
      await (isSaved ? deleteBookmark : bookmark).mutateAsync({ slug });
      send('bookmark_result', { slug, action, ok: true });
    } catch {
      setOverride(isSaved);
      send('bookmark_result', { slug, action, ok: false });
    }
  };

  const handleShare = async (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const url = `${window.location.origin}/dr/${slug}?utm_source=paziresh24&utm_medium=share_button&utm_campaign=search_results`;
    const result = await share({ title: title ?? '', text: `${title ?? 'پزشک'} در پذیرش۲۴`, url });
    send('share_click', { slug, share_method: result });
  };

  return { customize, isSaved, handleBookmark, handleShare };
};

export const CardActions = ({ slug, title }: { slug: string; title?: string }) => {
  const { customize, isSaved, handleBookmark, handleShare } = useCardActionHandlers(slug, title);

  return (
    <div data-card-actions="" className="absolute z-10 flex items-center gap-0.5 top-2 left-2">
      {customize.bookMark && (
        <button type="button" data-testid="card-bookmark" aria-pressed={isSaved} aria-label={isSaved ? 'حذف از ذخیره‌شده‌ها' : 'ذخیره پزشک'} onClick={handleBookmark} className={buttonClass}>
          <BookmarkIcon width={20} height={20} fill={isSaved} className={isSaved ? 'text-primary' : undefined} />
        </button>
      )}
      <button type="button" data-testid="card-share" aria-label="اشتراک‌گذاری" onClick={handleShare} className={buttonClass}>
        <ShareIcon width={20} height={20} />
      </button>
    </div>
  );
};

export default CardActions;
