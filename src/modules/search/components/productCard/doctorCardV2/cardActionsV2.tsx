import { Bookmark, Share2 } from 'lucide-react';
import { useCardActionHandlers } from '../cardActions';

/**
 * همان «ذخیره» و «اشتراک» برای کارتِ تازه (`doctorCardV2`): همان منطق و رویدادها، با ظاهرِ طرحِ تازه
 * (دو آیکونِ ۱۶ پیکسلیِ خط‌دار با فاصله‌ی ۸ پیکسل، گوشه‌ی بالا-چپ، در جریانِ هدرِ کارت).
 */
export const CardActionsV2 = ({ slug, title }: { slug: string; title?: string }) => {
  const { customize, isSaved, handleBookmark, handleShare } = useCardActionHandlers(slug, title);

  return (
    <div data-card-actions="" className="flex items-center gap-2 text-[#90a1b9] shrink-0 pt-0.5">
      {customize.bookMark && (
        <button
          type="button"
          data-testid="card-bookmark"
          aria-pressed={isSaved}
          aria-label={isSaved ? 'حذف از ذخیره‌شده‌ها' : 'ذخیره پزشک'}
          onClick={handleBookmark}
          className="flex p-1 -m-1 hover:text-[#45556c] transition-colors cursor-pointer"
        >
          <Bookmark className={isSaved ? 'w-4 h-4 text-primary' : 'w-4 h-4'} strokeWidth={1.75} fill={isSaved ? 'currentColor' : 'none'} />
        </button>
      )}
      <button
        type="button"
        data-testid="card-share"
        aria-label="اشتراک‌گذاری"
        onClick={handleShare}
        className="flex p-1 -m-1 hover:text-[#45556c] transition-colors cursor-pointer"
      >
        <Share2 className="w-4 h-4" strokeWidth={1.75} />
      </button>
    </div>
  );
};
