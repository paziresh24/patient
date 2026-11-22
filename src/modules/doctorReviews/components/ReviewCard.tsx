import Button from '@/common/components/atom/button/button';
import { useRaviDoctorReply } from '@/modules/rate-and-review/components/RaviDoctorReplyForm';
import { useEffect, useRef, useState } from 'react';
import { DoctorReview } from '../api';
import { useAppointmentDate, usePatientFullName } from '../hooks';
import { WAITING_TIME_LABELS, formatDateTime, toFaDigits } from '../utils/format';
import { METRIC_ORDER, computeCardRate, isLowRating } from '../utils/rating';
import { ReportReviewForm } from './ReportReviewForm';
import { Icon, Panel, ScorePill } from './ui';
import { useOutsideClick } from './useOutsideClick';

const METRIC_LABELS: Record<string, { short: string; full: string }> = {
  quality_of_treatment: { short: 'رسیدگی', full: 'رسیدگی پزشک و مشخص بودن مسیر درمان' },
  doctor_encounter: { short: 'برخورد', full: 'برخورد پزشک' },
  explanation_of_issue: { short: 'توضیح', full: 'توضیح پزشک درخصوص درمان و بیماری' },
};

/** Short chip text (the full sub-score names sit in the overview card above); the full name stays as a tooltip. */
const metricChip = (key: string, value: number) => {
  if (key === 'waiting_time') {
    const score = Math.round(Number(value));
    const text = `انتظار: ${WAITING_TIME_LABELS[score] ?? `${toFaDigits(value)}/۴`}`;
    return { text, title: text };
  }
  const label = METRIC_LABELS[key];
  return { text: `${label.short} ${toFaDigits(value)}/۵`, title: `${label.full}: ${toFaDigits(value)}/۵` };
};

const AVATAR_TONES = ['bg-sky-100 text-sky-700', 'bg-violet-100 text-violet-700', 'bg-teal-100 text-teal-700', 'bg-orange-100 text-orange-700', 'bg-pink-100 text-pink-700'];

const Avatar = ({ name, seed }: { name?: string | null; seed: string }) => {
  const tone = AVATAR_TONES[Array.from(seed).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_TONES.length];
  const initial = name?.trim()?.[0];
  return (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${initial ? tone : 'bg-slate-100 text-slate-400'}`} aria-hidden>
      {initial ?? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
        </svg>
      )}
    </span>
  );
};

type ReplyState = ReturnType<typeof useRaviDoctorReply>;

/** The doctor's own public answer under the review: write, edit, or take it down (with a confirm). */
const ReplySection = ({ state }: { state: ReplyState }) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { isDoctor, isLoading, reply, showForm, draft, setDraft, openForm, closeForm, handleSubmit, handleDelete, busy, isEditing } = state;

  if (isLoading) return <div className="mt-4 h-9 w-32 animate-pulse rounded-lg bg-slate-100" />;

  if (showForm && isDoctor) {
    return (
      <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3">
        <span className="block text-xs font-bold text-slate-700">پاسخ شما</span>
        <textarea
          aria-label="پاسخ شما"
          value={draft}
          onChange={event => setDraft(event.target.value)}
          rows={3}
          autoFocus
          placeholder="پاسخ خود را بنویسید…"
          className="patient-field-control w-full resize-y rounded-xl border border-slate-200 bg-white p-3 text-sm leading-7 text-slate-800 outline-none focus:border-primary"
        />
        <div className="flex gap-2">
          <Button variant="primary" size="sm" className="flex-1" onClick={handleSubmit} loading={busy} disabled={!draft.trim()}>
            {isEditing ? 'ذخیره ویرایش' : 'ثبت پاسخ'}
          </Button>
          <Button variant="secondary" size="sm" className="flex-1" onClick={closeForm}>
            انصراف
          </Button>
        </div>
      </div>
    );
  }

  if (reply) {
    return (
      <div className="mt-4 rounded-xl border-r-[3px] border-primary bg-slate-50 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-primary">پاسخ پزشک</span>
          {reply.createdAt && <span className="text-[11px] text-slate-400">{formatDateTime(reply.createdAt, true)}</span>}
        </div>
        <p className="mt-1.5 whitespace-pre-line text-sm leading-7 text-slate-700">{reply.description}</p>
        {isDoctor &&
          (confirmDelete ? (
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
              <span className="text-slate-600">این پاسخ از نمایش عمومی برداشته شود؟</span>
              <button
                type="button"
                className="font-bold text-rose-600 disabled:opacity-50"
                disabled={busy}
                onClick={async () => {
                  await handleDelete();
                  setConfirmDelete(false);
                }}
              >
                {busy ? 'در حال حذف…' : 'حذف'}
              </button>
              <button type="button" className="font-bold text-slate-500" onClick={() => setConfirmDelete(false)}>
                انصراف
              </button>
            </div>
          ) : (
            <div className="mt-2 flex gap-4 text-xs font-bold">
              <button type="button" className="text-primary" onClick={openForm}>
                ویرایش
              </button>
              <button type="button" className="text-slate-500 hover:text-rose-600" onClick={() => setConfirmDelete(true)}>
                حذف
              </button>
            </div>
          ))}
      </div>
    );
  }

  if (!isDoctor) return null;
  return (
    <button
      type="button"
      onClick={openForm}
      className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 transition-colors hover:border-primary hover:text-primary"
    >
      {Icon.reply}
      پاسخ به نظر
    </button>
  );
};

interface ReviewCardProps {
  review: DoctorReview;
  doctorSlug: string;
  doctorUserId?: string;
  onReplyState?: (feedbackId: string, hasReply: boolean) => void;
}

export const ReviewCard = ({ review, doctorSlug, doctorUserId, onReplyState }: ReviewCardProps) => {
  const [reporting, setReporting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useOutsideClick(menuRef, menuOpen, () => setMenuOpen(false));
  const { data: patient, isLoading: patientLoading } = usePatientFullName(review.userId);
  const { data: appointment, isLoading: appointmentLoading } = useAppointmentDate(review.bookId);
  const reply = useRaviDoctorReply({ feedbackId: review.id, doctorSlug, doctorUserId, ownedByDoctorOnly: true });
  useEffect(() => {
    if (!reply.isLoading) onReplyState?.(review.id, Boolean(reply.reply));
  }, [reply.isLoading, reply.reply, review.id, onReplyState]);
  const rate = computeCardRate(review as unknown as Record<string, unknown>);
  const lowRating = isLowRating(review as unknown as Record<string, unknown>);
  const metrics = METRIC_ORDER.filter(key => (review as any)[key] != null).map(key => ({ key, value: Number((review as any)[key]) }));
  const name = patient ?? (review.userId && patientLoading ? '...' : 'بیمار');
  const appointmentLabel = review.bookId && appointmentLoading ? 'زمان نوبت: ...' : `زمان نوبت: ${appointment ? toFaDigits(appointment) : '—/—/—'}`;

  return (
    <Panel as="article" className="p-4 sm:p-5">
      <div data-review-id={review.id} className="flex items-start gap-3">
        <Avatar name={patient} seed={review.userId ?? review.id} />
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-sm text-slate-900">{name}</strong>
          <p className="mt-0.5 text-xs leading-5 text-slate-500">
            <span className="whitespace-nowrap">{appointmentLabel}</span>
            {review.centerName && <span>{' · '}{review.centerName}</span>}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {rate != null && <ScorePill value={rate} />}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              aria-label="گزینه‌های بیشتر"
              aria-haspopup="true"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(value => !value)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              {Icon.more}
            </button>
            {menuOpen && (
              <div role="menu" className="absolute left-0 z-20 mt-1 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                <button
                  type="button"
                  role="menuitem"
                  className="w-full px-3 py-2.5 text-right text-sm text-slate-700 hover:bg-slate-50"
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
        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
          {Icon.lock}
          قابل نمایش فقط به درمانگر
        </span>
      )}

      <p className="mt-3 whitespace-pre-line text-justify text-sm leading-7 text-slate-800">{review.description || <span className="text-slate-400">بدون متن</span>}</p>

      {metrics.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5" aria-label="جزئیات امتیازدهی">
          {metrics.map(({ key, value }) => {
            const chip = metricChip(key, value);
            return (
              <span key={key} title={chip.title} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600">
                {chip.text}
              </span>
            );
          })}
        </div>
      )}

      <ReplySection state={reply} />

      {reporting && <ReportReviewForm feedbackId={review.id} onClose={() => setReporting(false)} />}
    </Panel>
  );
};
