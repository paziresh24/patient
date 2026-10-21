import { InfoIcon } from '@/common/components/icons/info';
import useIsNewAppShell from '@/common/hooks/useIsNewAppShell';
import { useState } from 'react';
import { RaviRateSummary } from '../types';
import { averageFromBreakdown, toFixedRating } from '../utils/rating';
import { RaviDoctorHideRatesBanner, RaviLowReviewCountBanner } from './RaviSummaryBanners';

const SATISFACTION_HINT =
  'درصد رضایت، حاصل میانگین سه پارامتر «برخورد»، «توضیح» و «رسیدگی پزشک و مشخص بودن مسیر درمان» می‌باشد که همگی توسط بیماران اعلام گردیده‌اند.';

interface RaviSummaryProps {
  displayName?: string;
  summary: RaviRateSummary;
}

export const RaviSummary = ({ displayName, summary }: RaviSummaryProps) => {
  const [showHint, setShowHint] = useState(false);
  const isApp = useIsNewAppShell();
  const average = averageFromBreakdown(summary.items);
  const totalScore = summary.items.reduce((sum, item) => sum + item.value, 0);

  if (summary.hideRates) {
    return (
      <section className="w-full bg-white md:rounded-lg">
        <div className="p-4">
          <RaviDoctorHideRatesBanner />
        </div>
      </section>
    );
  }

  if (totalScore === 0) {
    return null;
  }

  // New app: Airbnb-style summary — one big «★ ۴٫۶ · ۵۹۷ نظر» line and quiet category rows.
  if (isApp) {
    const enough = summary.count >= 5;
    return (
      <section className="w-full bg-white">
        <div className="flex items-center gap-2 px-4 pt-2">
          {/* separate runs so the RTL order stays «★ ۴٫۶ · ۵۹۷ نظر» (one string mixes LTR numbers) */}
          <h2 data-rating-heading="" className="flex items-center gap-2 text-[22px] font-bold leading-8 text-[#222]">
            {enough && (
              <>
                <span className="inline-flex items-center gap-1">
                  <span aria-hidden className="text-[#f5a524]">★</span>
                  <span>{toFixedRating(average)}</span>
                </span>
                <span aria-hidden className="text-[#6a6a6a]">·</span>
              </>
            )}
            <span>{summary.count} نظر</span>
          </h2>
          {enough && (
            <button type="button" className="text-[#6a6a6a]" aria-label="توضیح امتیاز رضایت" onClick={() => setShowHint(prev => !prev)}>
              <InfoIcon className="h-[18px] w-[18px]" />
            </button>
          )}
        </div>
        <div className="flex flex-col gap-3 p-4">
          {!enough && <RaviLowReviewCountBanner />}
          {showHint ? <p className="w-full text-right text-[13px] leading-6 text-[#6a6a6a]">{SATISFACTION_HINT}</p> : null}
          {enough &&
            summary.items.map(item => (
              <div key={item.label} className="flex w-full items-center gap-3" dir="rtl">
                <span className="flex-1 text-[14px] leading-5 text-[#222]">{item.label}</span>
                <div className="h-1 w-24 shrink-0 rounded-full bg-[#ebebeb]">
                  <div className="h-1 rounded-full bg-primary" style={{ width: `${Math.min(100, item.value * 20)}%` }} />
                </div>
                <span className="w-7 shrink-0 text-left text-[14px] font-medium leading-5 text-[#222]">{toFixedRating(item.value)}</span>
              </div>
            ))}
        </div>
      </section>
    );
  }

  return (
    <section className="w-full bg-white md:rounded-t-lg">
      <h2 className="px-4 pt-4 text-base font-bold text-slate-900 md:px-4">
        نظرات درمورد {displayName ?? ''}
      </h2>

      <div className="flex flex-col items-center gap-3 p-4">
        {summary.count < 5 ? (
          <RaviLowReviewCountBanner />
        ) : (
          <div className="flex flex-row flex-wrap items-center justify-center gap-2" dir="rtl">
            <span className="inline-flex items-center gap-1 rounded-[19px] bg-green-600 px-3 py-1 text-sm font-medium text-white">
              <span>{toFixedRating(average)}</span>
              <span className="font-medium">از ۵</span>
            </span>

            {summary.count > 0 ? (
              <span className="text-sm font-medium text-slate-700">رضایت ({summary.count} نظر)</span>
            ) : null}

            <button
              type="button"
              className="text-slate-500"
              aria-label="توضیح امتیاز رضایت"
              onClick={() => setShowHint(prev => !prev)}
            >
              <InfoIcon className="h-[18px] w-[18px]" />
            </button>
          </div>
        )}

        {showHint ? (
          <p className="w-full rounded-lg border border-slate-200 bg-white p-3 text-right text-sm leading-6 text-slate-600 shadow-sm">
            {SATISFACTION_HINT}
          </p>
        ) : null}

        {summary.count >= 5 ? (
          <div className="flex w-full flex-col gap-3">
            {summary.items.map(item => (
              <div key={item.label} className="flex w-full flex-col gap-1" dir="rtl">
                <span className="w-full text-sm font-medium text-slate-800">{item.label}</span>
                <div className="flex w-full items-center gap-3">
                  <div className="h-2 w-full rounded-full bg-[#e9ecef]">
                    <div
                      className="h-2 rounded-full bg-green-600"
                      style={{ width: `${Math.min(100, item.value * 20)}%` }}
                    />
                  </div>
                  <span className="shrink-0 text-sm font-medium text-slate-800">{toFixedRating(item.value)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
};
