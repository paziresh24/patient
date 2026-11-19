import { useState } from 'react';
import { RaviDoctorReplyPanel, RaviDoctorReplyToolbarButton, useRaviDoctorReply } from '@/modules/rate-and-review/components/RaviDoctorReplyForm';
import { DoctorReview } from '../api';
import { useAppointmentDate, usePatientFullName } from '../hooks';
import { toFaDigits } from '../utils/format';
import { METRIC_ORDER, computeCardRate, isLowRating } from '../utils/rating';
import { WAITING_TIME_LABELS } from '../utils/format';
import { ReportReviewForm } from './ReportReviewForm';

const METRIC_LABELS: Record<string, string> = {
  quality_of_treatment: 'رسیدگی پزشک و مشخص بودن مسیر درمان',
  doctor_encounter: 'برخورد پزشک',
  explanation_of_issue: 'توضیح پزشک درخصوص درمان و بیماری',
};

const metricText = (key: string, value: number) => {
  if (key === 'waiting_time') {
    const score = Math.round(Number(value));
    return `انتظار: ${WAITING_TIME_LABELS[score] ?? `${toFaDigits(value)}/۴`}`;
  }
  return `${METRIC_LABELS[key]}: ${toFaDigits(value)}/۵`;
};

interface ReviewCardProps {
  review: DoctorReview;
  doctorSlug: string;
  doctorUserId?: string;
}

export const ReviewCard = ({ review, doctorSlug, doctorUserId }: ReviewCardProps) => {
  const [reporting, setReporting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: patient } = usePatientFullName(review.userId);
  const { data: appointment, isLoading: appointmentLoading } = useAppointmentDate(review.bookId);
  const reply = useRaviDoctorReply({ feedbackId: review.id, doctorSlug, doctorUserId });
  const rate = computeCardRate(review as unknown as Record<string, unknown>);
  const lowRating = isLowRating(review as unknown as Record<string, unknown>);
  const metrics = METRIC_ORDER.filter(key => (review as any)[key] != null).map(key => ({ key, value: Number((review as any)[key]) }));
  const appointmentLabel = review.bookId
    ? appointmentLoading ? 'زمان نوبت: ...' : appointment ? `زمان نوبت: ${toFaDigits(appointment)}` : 'زمان نوبت: —/—/—'
    : 'زمان نوبت: —/—/—';

  return (
    <article className="w-full rounded-2xl border border-slate-200 bg-white p-4" data-review-id={review.id}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 text-right">
          <strong className="block truncate text-sm text-slate-900">{patient ?? (review.userId ? '...' : 'بیمار')}</strong>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            <span>{appointmentLabel}</span>
            {review.centerName && <span>{' | '}{review.centerName}</span>}
          </p>
        </div>
        <div className="flex shrink-0 items-start gap-1">
          {rate != null && (
            <div className="flex h-[35px] min-w-[35px] items-center justify-center gap-0.5 rounded-md bg-blue-600 px-1.5 text-white" aria-label={`امتیاز ${toFaDigits(rate.toFixed(1))} از ۵`}>
              <span className="text-sm font-bold leading-none">{toFaDigits(rate.toFixed(1))}</span>
              <span aria-hidden className="text-xs">★</span>
            </div>
          )}
          <div className="relative">
            <button
              type="button"
              aria-label="گزینه‌های بیشتر"
              aria-haspopup="true"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(value => !value)}
              className="flex h-[35px] w-[35px] items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
            >
              <span aria-hidden className="text-lg leading-none">⋮</span>
            </button>
            {menuOpen && (
              <div role="menu" className="absolute left-0 z-20 mt-1 w-44 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                <button
                  type="button"
                  role="menuitem"
                  className="w-full px-3 py-2 text-right text-sm text-slate-700 hover:bg-slate-50"
                  onClick={() => {
                    setMenuOpen(false);
                    setReporting(true);
                  }}
                >
                  گزارش تخلف یا خطا
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {lowRating && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <span aria-hidden>🔒</span>
          <span>قابل نمایش فقط به درمانگر</span>
        </div>
      )}

      <p className="mt-3 text-justify text-sm leading-7 text-slate-700">{review.description || 'بدون متن'}</p>

      {metrics.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <div className="text-xs font-semibold text-slate-500">جزئیات امتیازدهی</div>
          <div className="flex flex-wrap gap-1.5">
            {metrics.map(({ key, value }) => (
              <span key={key} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                {metricText(key, value)}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center gap-4 border-t border-slate-100 pt-3">
        <RaviDoctorReplyToolbarButton state={reply} />
      </div>
      <RaviDoctorReplyPanel state={reply} />

      {reporting && <ReportReviewForm feedbackId={review.id} onClose={() => setReporting(false)} />}
    </article>
  );
};
