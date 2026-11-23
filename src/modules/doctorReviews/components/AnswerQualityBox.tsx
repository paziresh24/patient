import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fetchAnswerQualityAvailable } from '../answerQuality/api';
import { SEEN_KEY, currentMonthKey } from '../answerQuality/logic';
import { Icon } from './ui';

export const ANSWER_QUALITY_PATH = '/dashboard/reviews/answer-quality';

const readSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
};

/** «کیفیت پاسخگویی در ویزیت آنلاین»: only for doctors inside the ravi-docside-pasokhgoei flag (checked by ravi). */
export const AnswerQualityBox = () => {
  const { data: available } = useQuery(['doctorReviews', 'answerQualityAvailable'], fetchAnswerQualityAvailable, {
    retry: 0,
    staleTime: 10 * 60 * 1000,
  });
  const [isNew, setIsNew] = useState(false);
  useEffect(() => setIsNew(readSeen() !== currentMonthKey()), []);

  if (available !== true) return null;

  return (
    <Link
      href={ANSWER_QUALITY_PATH}
      onClick={() => {
        try {
          localStorage.setItem(SEEN_KEY, currentMonthKey());
        } catch {
          // the badge is only a hint
        }
      }}
      className="flex items-center gap-3 px-5 py-4"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/5 text-primary">{Icon.chat}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold text-slate-800">کیفیت پاسخ در ویزیت آنلاین</span>
        {isNew && <span className="block text-[13px] text-slate-500">گزارش تازه آماده است</span>}
      </span>
      {isNew && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="گزارش جدید" />}
      <span className="shrink-0 text-slate-300">{Icon.chevronLeft}</span>
    </Link>
  );
};
