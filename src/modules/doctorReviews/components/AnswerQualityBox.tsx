import { DsDrawer } from '@/modules/doctorHome/components/DsDrawer';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AnswerQualityPage } from '../answerQuality/AnswerQualityPage';
import { fetchAnswerQuality, fetchAnswerQualityAvailable } from '../answerQuality/api';
import { FILE_ONLY_CONCERN, REVIEWED_EVENT, SEEN_KEY, currentMonthKey, faDayTime, isReviewed, summarize } from '../answerQuality/logic';
import { toFaDigits } from '../utils/format';

export const ANSWER_QUALITY_PATH = '/dashboard/reviews/answer-quality';

const markSeen = () => {
  try {
    localStorage.setItem(SEEN_KEY, currentMonthKey());
  } catch {
    // the dot on the report is only a hint
  }
};

interface AnswerQualityBoxProps {
  /** The reviews page is inside a doctor-home sheet: the report opens as a nested sheet. */
  inSheet?: boolean;
  /** A complaint from «بیماران گفته‌اند» about answering, if there is one: the reason to open the report. */
  complaint?: string;
}

/**
 * The online-visit answer report, told on the reviews page itself: how many patient questions went unanswered this
 * month and the words of one of them; the whole report opens in a sheet on top of the page. Only for doctors ravi
 * says have it (the ravi-docside-pasokhgoei flag).
 */
export const AnswerQualityBox = ({ inSheet, complaint }: AnswerQualityBoxProps) => {
  const [open, setOpen] = useState(false);
  const { data: available } = useQuery(['doctorReviews', 'answerQualityAvailable'], fetchAnswerQualityAvailable, {
    retry: 0,
    staleTime: 10 * 60 * 1000,
  });
  // same key as the report itself, so the sheet opens with this data at once
  const { data } = useQuery(['doctorReviews', 'answerQuality'], fetchAnswerQuality, {
    enabled: available === true,
    retry: 0,
    refetchOnWindowFocus: false,
  });

  // after the doctor answered «کاربردی بود؟» for this report, it stays on the page as a quiet row
  const insightId = data?.insight?.id ?? null;
  const [reviewed, setReviewed] = useState(false);
  useEffect(() => {
    const sync = () => setReviewed(isReviewed(insightId));
    sync();
    window.addEventListener(REVIEWED_EVENT, sync);
    return () => window.removeEventListener(REVIEWED_EVENT, sync);
  }, [insightId]);

  // بیرون از فلگ هیچ‌چیز رندر نمی‌شود؛ داخل فلگ هم تا لود گزارش چیزی نشان داده نمی‌شود.
  if (available !== true || !data) return null;
  const { month, perfect } = summarize(data);
  if (!month || month.n_books < 1) return null;

  const unanswered = month.n_unanswered ?? 0;
  const allAnswered = perfect || unanswered === 0;
  const insight = data.insight;
  const quote = insight?.patient_message && insight.patient_message !== FILE_ONLY_CONCERN ? insight.patient_message : null;
  const when = faDayTime(insight?.visit?.visit_at ?? insight?.at);
  const conversations = `${toFaDigits(month.n_books)} گفتگوی آنلاین این ماه`;

  const openReport = () => {
    markSeen();
    setOpen(true);
  };

  const sheet = (
    <DsDrawer
      open={open}
      onOpenChange={setOpen}
      title="پاسخ به سؤال‌های بیماران"
      fullHeight
      nested={inSheet}
      level={inSheet ? 1 : 0}
      className="!p-0"
    >
      <p className="px-5 pb-2 text-[17px] font-bold text-slate-900">پاسخ به سؤال‌های بیماران</p>
      <div className="min-h-0 flex-1 overflow-y-auto">{open && <AnswerQualityPage embedded />}</div>
    </DsDrawer>
  );

  if (reviewed) {
    return (
      <>
        <button type="button" onClick={openReport} className="flex w-full items-center gap-3 px-5 py-4 text-right">
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold text-slate-700">پاسخ به سؤال‌های بیماران</span>
            <span className="mt-0.5 flex items-center gap-1.5 text-[13px] leading-6 text-slate-500">
              <CheckCircle2 size={14} className="shrink-0 text-emerald-600" aria-hidden />
              {allAnswered ? 'همهٔ سؤال‌ها جواب گرفت' : `${toFaDigits(unanswered)} سؤال بی‌جواب`} · گزارش این ماه را دیده‌اید
            </span>
          </span>
          <ChevronLeft size={18} className="shrink-0 text-slate-300" aria-hidden />
        </button>
        {sheet}
      </>
    );
  }

  return (
    <>
      <button type="button" onClick={openReport} className="block w-full px-5 py-4 text-right">
        <span className="block text-[13px] font-bold text-slate-700">پاسخ به سؤال‌های بیماران</span>
        {allAnswered ? (
          <>
            <span className="mt-2 flex items-center gap-2 text-[15px] font-bold leading-7 text-slate-900">
              <CheckCircle2 size={18} className="shrink-0 text-emerald-600" aria-hidden />
              همهٔ سؤال‌های بیماران جواب گرفت
            </span>
            <span className="block text-[13px] leading-6 text-slate-500">در {conversations}</span>
          </>
        ) : (
          <>
            <span className="mt-1.5 block text-[19px] font-bold leading-8 text-slate-900">{toFaDigits(unanswered)} سؤال بیمار بی‌جواب ماند</span>
            <span className="block text-[13px] leading-6 text-slate-500">در {conversations}</span>
            {quote && (
              <span className="mt-3 block">
                <span className="block w-fit max-w-full rounded-2xl rounded-tr-md bg-slate-100 px-3.5 py-2.5 text-[14px] leading-7 text-slate-800">{quote}</span>
                <span className="mt-1.5 block text-[12px] text-slate-400">{[insight?.visit?.patient, when?.day].filter(Boolean).join(' · ')}</span>
              </span>
            )}
            {complaint && (
              <span className="mt-3 block text-[13px] leading-6 text-slate-600">
                بیماران در نظرها هم از «{complaint}» گلایه کرده‌اند.
              </span>
            )}
          </>
        )}
        <span className="mt-4 flex h-11 w-full items-center justify-center rounded-xl bg-primary/10 text-[14px] font-bold text-primary">
          {allAnswered ? 'دیدن گزارش این ماه' : 'ببینید کجای گفتگو جا ماند'}
        </span>
      </button>

      {sheet}
    </>
  );
};
