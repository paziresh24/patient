import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { fetchAnswerQuality, fetchAnswerQualityAvailable } from '../answerQuality/api';
import { FILE_ONLY_CONCERN, SEEN_KEY, currentMonthKey, faDayTime, summarize } from '../answerQuality/logic';
import { toFaDigits } from '../utils/format';

export const ANSWER_QUALITY_PATH = '/dashboard/reviews/answer-quality';

const markSeen = () => {
  try {
    localStorage.setItem(SEEN_KEY, currentMonthKey());
  } catch {
    // the dot on the report is only a hint
  }
};

/**
 * The online-visit answer report, told on the reviews page itself: how many patient questions went unanswered this
 * month and the words of one of them, so the doctor sees why it is worth opening. Only for doctors ravi says have it
 * (the ravi-docside-pasokhgoei flag); the full report stays on its own page.
 */
export const AnswerQualityBox = () => {
  const { data: available } = useQuery(['doctorReviews', 'answerQualityAvailable'], fetchAnswerQualityAvailable, {
    retry: 0,
    staleTime: 10 * 60 * 1000,
  });
  // same key as the report page, so opening it shows this data at once
  const { data } = useQuery(['doctorReviews', 'answerQuality'], fetchAnswerQuality, {
    enabled: available === true,
    retry: 0,
    refetchOnWindowFocus: false,
  });

  if (available !== true || !data) return null;
  const { month, perfect } = summarize(data);
  if (!month || month.n_books < 1) return null;

  const unanswered = month.n_unanswered ?? 0;
  const insight = data.insight;
  const quote = insight?.patient_message && insight.patient_message !== FILE_ONLY_CONCERN ? insight.patient_message : null;
  const when = faDayTime(insight?.visit?.visit_at ?? insight?.at);
  const conversations = `${toFaDigits(month.n_books)} گفتگوی آنلاین این ماه`;

  return (
    <Link href={ANSWER_QUALITY_PATH} onClick={markSeen} className="block px-5 py-4" aria-label="گزارش پاسخ به سؤال‌های بیماران">
      <p className="text-[13px] font-bold text-slate-700">پاسخ به سؤال‌های بیماران</p>
      {perfect || unanswered === 0 ? (
        <>
          <p className="mt-2 flex items-center gap-2 text-[15px] font-bold leading-7 text-slate-900">
            <CheckCircle2 size={18} className="shrink-0 text-emerald-600" aria-hidden />
            همهٔ سؤال‌های بیماران جواب گرفت
          </p>
          <p className="text-[13px] leading-6 text-slate-500">در {conversations}</p>
        </>
      ) : (
        <>
          <p className="mt-1.5 text-[19px] font-bold leading-8 text-slate-900">{toFaDigits(unanswered)} سؤال بیمار بی‌جواب ماند</p>
          <p className="text-[13px] leading-6 text-slate-500">در {conversations}</p>
          {quote && (
            <div className="mt-3">
              <p className="w-fit max-w-full rounded-2xl rounded-tr-md bg-slate-100 px-3.5 py-2.5 text-[14px] leading-7 text-slate-800">{quote}</p>
              <p className="mt-1.5 text-[12px] text-slate-400">
                {[insight?.visit?.patient, when?.day].filter(Boolean).join(' · ')}
              </p>
            </div>
          )}
        </>
      )}
      <span className="mt-3 inline-flex items-center gap-1 text-[14px] font-bold text-primary">
        {unanswered > 0 && quote ? 'دیدن گفتگو' : 'دیدن گزارش'}
        <ChevronLeft size={16} aria-hidden />
      </span>
    </Link>
  );
};
