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
      className="block overflow-hidden rounded-2xl border border-emerald-200 bg-gradient-to-bl from-emerald-50 to-white transition-colors hover:border-emerald-300"
    >
      <div className="flex items-center gap-3 px-4 pt-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">{Icon.chat}</span>
        <h2 className="flex-1 text-sm font-bold text-slate-900">کیفیت پاسخگویی در ویزیت آنلاین</h2>
        {isNew && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-100/70 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            گزارش جدید
          </span>
        )}
      </div>
      <p className="px-4 pb-3 pt-2 text-xs leading-6 text-slate-600">نکته‌ای از مکالمات اخیر برای افزایش حس شنیده شدن بیماران</p>
      <div className="flex items-center justify-between border-t border-emerald-100 px-4 py-3 text-xs font-bold text-emerald-700">
        <span>مشاهده مصداق و تحلیل</span>
        {Icon.chevronLeft}
      </div>
    </Link>
  );
};
