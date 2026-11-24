import { ReactNode, forwardRef, useState } from 'react';
import { usePatientFullName } from '@/modules/doctorReviews/hooks';
import { BuildingIcon, ChevronDownIcon, ClockIcon, EyeOffIcon, StarIcon, UserIcon, VideoIcon } from './icons';
import { MoreMenu } from './MoreMenu';
import { ReplyBox } from './ReplyBox';
import { CAPTION, CARD, TEXT, TITLE } from './styles';
import type { ReviewReply, ReviewV2 } from '../types';
import { formatCardDate, toFaDigits } from '../utils/format';
import { scoreTags, waitFlag } from '../utils/reviews';

const Stars = ({ value }: { value: number }) => {
  const filled = Math.min(5, Math.max(0, Math.round(value)));
  return (
    <span className="my-0.5 inline-flex gap-0.5" role="img" aria-label={`امتیاز ${toFaDigits(filled)} از ۵`}>
      {[0, 1, 2, 3, 4].map(i => (
        <span key={i} className={`inline-flex ${i < filled ? 'text-[#f59e0b]' : 'text-[#e2e8f0]'}`}>
          <StarIcon />
        </span>
      ))}
    </span>
  );
};

const Chip = ({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'warn' }) => (
  <span
    className={`inline-flex items-center gap-1 self-start rounded-full px-3 py-1 text-xs leading-[1.8] ${
      tone === 'warn' ? 'bg-[#fffbeb] text-[#b45309]' : 'bg-[#f1f5f9] text-[#6c757d]'
    }`}
  >
    {children}
  </span>
);

interface ReviewCardProps {
  review: ReviewV2;
  reply?: ReviewReply;
  onReply: (review: ReviewV2, existing?: ReviewReply) => void;
  onReport: (review: ReviewV2) => void;
  onDeleteReply: (review: ReviewV2, existing: ReviewReply) => void;
}

export const reviewerName = (review: ReviewV2, fetched?: string | null) => fetched || review.displayName || 'بیمار';

export const ReviewCard = forwardRef<HTMLElement, ReviewCardProps>(({ review, reply, onReply, onReport, onDeleteReply }, ref) => {
  const [expanded, setExpanded] = useState(false);
  const { data: fullName } = usePatientFullName(review.userId);
  const name = reviewerName(review, fullName);
  const flag = waitFlag(review.waitingTime);
  const tags = scoreTags(review, toFaDigits);
  const date = formatCardDate(review.createdAt);

  return (
    <article ref={ref} className={CARD} aria-label={`نظر ${name}`} data-review-id={review.id} data-name={name}>
      <div className="flex items-start justify-between gap-3">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-[#eff4ff] text-primary" aria-hidden>
          <UserIcon />
        </span>
        <div className="me-auto flex min-w-0 flex-1 flex-col">
          <h4 className={TITLE}>{name}</h4>
          {review.rating != null && <Stars value={review.rating} />}
          <span className={CAPTION}>
            <span className="me-1 inline-flex align-middle text-primary" role="img" aria-label={review.isOnline ? 'ویزیت آنلاین' : 'حضوری'} title={review.isOnline ? 'ویزیت آنلاین' : 'حضوری'}>
              {review.isOnline ? <VideoIcon /> : <BuildingIcon />}
            </span>
            {date}
          </span>
        </div>
        <MoreMenu label="گزینه‌های بیشتر" className="-me-2 -mt-2" actions={[{ label: 'گزارش', danger: true, onSelect: () => onReport(review) }]} />
      </div>

      {review.description ? <p className={`${TEXT} whitespace-pre-line`}>{review.description}</p> : <p className="m-0 text-xs leading-[1.9] text-[#6c757d]">فقط امتیاز ثبت شده، بیمار متنی ننوشته است.</p>}

      {review.isPrivate && (
        <Chip>
          <EyeOffIcon />
          فقط درمانگر می‌بیند
        </Chip>
      )}
      {flag && !expanded && (
        <Chip tone="warn">
          <ClockIcon />
          {flag}
        </Chip>
      )}
      {expanded && tags.length > 0 && (
        <div className="flex flex-wrap gap-2 rounded-lg bg-[#f1f5f9] p-3" aria-label="جزئیات امتیازدهی">
          {tags.map(tag => (
            <span key={tag} className="rounded-full bg-white px-3 py-1 text-xs leading-[1.8] text-[#6c757d]">
              {tag}
            </span>
          ))}
        </div>
      )}

      {reply && <ReplyBox reply={reply} onEdit={() => onReply(review, reply)} onDelete={() => onDeleteReply(review, reply)} />}

      <div className="flex w-full items-center justify-between gap-3">
        {!reply && (
          <button type="button" onClick={() => onReply(review)} className="min-h-[44px] bg-transparent text-sm font-bold text-primary hover:underline">
            پاسخ
          </button>
        )}
        {tags.length > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label="نمایش جزئیات امتیاز"
            title="جزئیات امتیاز"
            onClick={() => setExpanded(value => !value)}
            className="ms-auto grid h-8 w-10 flex-none place-items-center rounded-full bg-transparent text-[#6c757d]"
          >
            <span className={`transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`}>
              <ChevronDownIcon />
            </span>
          </button>
        )}
      </div>
    </article>
  );
});
ReviewCard.displayName = 'ReviewCard';
