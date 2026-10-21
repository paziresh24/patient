import Avatar from '@/common/components/atom/avatar';
import scrollIntoViewWithOffset from '@/common/utils/scrollIntoViewWithOffset';
import type { ProfileHeadRate } from './ProfileHead';
import { ProfileIcon } from './ProfileIcon';

type Props = {
  displayName?: string;
  imageUrl?: string;
  serviceList: unknown[];
  /** e.g. «۱۸ سال تجربه» (ProfileHead's title) */
  title?: string;
  rate: ProfileHeadRate | 'pending' | null;
};

/** Sticky app bar (56px) + section tabs (44px). */
const REVIEWS_OFFSET = 100;

const Stat = ({ value, label, onClick }: { value: string; label: string; onClick?: () => void }) => (
  <div
    role={onClick ? 'button' : undefined}
    tabIndex={onClick ? 0 : undefined}
    onClick={onClick}
    className="flex flex-1 flex-col items-center justify-center gap-0.5 py-3"
  >
    <span className="inline-flex items-center gap-1 text-[16px] font-bold leading-6 text-[#1f2937]">
      {label === 'امتیاز' && <ProfileIcon name="star" width={16} height={16} />}{value}
    </span>
    <span className="text-[12px] leading-4 text-[#6a6a6a]">{label}</span>
  </div>
);

/**
 * New app only (shown by globals.css under html[data-floating-bottom-nav]): the doctor as the hero of
 * the profile, after Airbnb's «Meet your host» card — big centred photo, name, specialty, and one
 * row of real numbers (rating, reviews, experience). Same data as ProfileHead; nothing invented.
 */
export const AppProfileHero = ({ displayName, imageUrl, serviceList, title, rate }: Props) => {
  const specialty = serviceList
    .filter((item): item is string => typeof item === 'string')
    .slice(0, 2)
    .join(' · ');
  const years = title?.match(/\d+/)?.[0];
  const rated = rate && rate !== 'pending' ? rate : null;
  const showRate = !!rated?.rate && !rated.hideRates;
  const toReviews = () => scrollIntoViewWithOffset('#reviews', REVIEWS_OFFSET);

  const stats = [
    showRate && { value: String(rated!.rate), label: 'امتیاز', onClick: toReviews },
    !!rated?.count && { value: String(rated.count), label: 'نظر', onClick: toReviews },
    !!years && { value: `${years} سال`, label: 'تجربه' },
  ].filter(Boolean) as { value: string; label: string; onClick?: () => void }[];

  return (
    <div data-app-hero="" className="hidden w-full flex-col items-center bg-white px-4 pb-5 pt-2 text-center">
      <Avatar
        src={imageUrl}
        alt={displayName ?? ''}
        name={displayName}
        width={96}
        height={96}
        className="text-2xl ring-1 ring-black/5"
      />
      {/* not an h1: the page keeps its single SEO h1 (ProfileInfo); the app bar watches this name instead */}
      <p data-collapse-anchor="" className="mt-3 text-[20px] font-bold leading-[30px] text-[#1f2937]">
        {displayName}
      </p>
      {specialty && <p className="mt-1 line-clamp-2 text-[14px] leading-5 text-[#6a6a6a]">{specialty}</p>}
      {stats.length > 0 && (
        <div className="mt-4 flex w-full divide-x divide-x-reverse divide-[#eceef1] rounded-2xl border border-[#eceef1] bg-white">
          {stats.map(stat => (
            <Stat key={stat.label} {...stat} />
          ))}
        </div>
      )}
    </div>
  );
};

export default AppProfileHero;
