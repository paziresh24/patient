import Button from '@/common/components/atom/button/button';
import { useRaviDoctorReply } from '@/modules/rate-and-review/components/RaviDoctorReplyForm';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { DoctorReview } from '../api';
import { useAppointmentDate, usePatientFullName } from '../hooks';
import { toFaDigits } from '../utils/format';
import { computeCardRate, isLowRating } from '../utils/rating';
import { ReportReviewForm } from './ReportReviewForm';
import { Icon, ScorePill } from './ui';
import { useOutsideClick } from './useOutsideClick';

/** Waiting answer worth flagging on a low review (only «بیشتر از ۲ ساعت» and «یک تا ۲ ساعت»). */
const waitingFlag = (value: unknown) => {
  const score = Math.round(Number(value));
  if (score === 3) return 'انتظار بیش از ۲ ساعت';
  if (score === 2) return 'انتظار ۱ تا ۲ ساعت';
  return null;
};

const Avatar = ({ name }: { name?: string | null }) => {
  const initial = name?.trim()?.[0];
  return (
    <span
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[15px] font-bold ${initial ? 'bg-primary/5 text-primary' : 'bg-slate-100 text-slate-400'}`}
      aria-hidden
    >
      {initial ?? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
        </svg>
      )}
    </span>
  );
};

const MoreButton = ({ label, children }: { label: string; children: (close: () => void) => ReactNode }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClick(ref, open, () => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
      >
        {Icon.moreHorizontal}
      </button>
      {open && (
        <div role="menu" className="absolute left-0 z-20 mt-1 w-40 overflow-hidden rounded-xl border border-slate-100 bg-white py-1 shadow-lg">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
};

const MenuItem = ({ onClick, danger, children }: { onClick: () => void; danger?: boolean; children: ReactNode }) => (
  <button type="button" role="menuitem" onClick={onClick} className={`w-full px-3 py-2.5 text-right text-sm hover:bg-slate-50 ${danger ? 'text-red-600' : 'text-slate-700'}`}>
    {children}
  </button>
);

type ReplyState = ReturnType<typeof useRaviDoctorReply>;

/** The doctor's own public answer under the review: write, edit, or take it down (with a confirm). */
const ReplySection = ({ state, actions }: { state: ReplyState; actions: ReactNode }) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { isDoctor, isLoading, reply, showForm, draft, setDraft, openForm, closeForm, handleSubmit, handleDelete, busy, isEditing } = state;

  if (isLoading) return <div className="mt-3 h-9 w-32 animate-pulse rounded-lg bg-slate-100" />;

  if (showForm && isDoctor) {
    return (
      <div className="mt-3">
        <textarea
          aria-label="پاسخ شما"
          value={draft}
          onChange={event => setDraft(event.target.value)}
          rows={3}
          autoFocus
          placeholder="پاسخ عمومی شما…"
          className="w-full resize-none rounded-xl border border-primary bg-white p-3 text-[15px] leading-7 text-slate-800 outline-none ring-4 ring-primary/10"
        />
        <div className="mt-2 flex gap-2">
          <Button variant="primary" className="h-10 flex-1 rounded-lg text-[13px] font-bold" onClick={handleSubmit} loading={busy} disabled={!draft.trim()}>
            {isEditing ? 'ذخیره ویرایش' : 'ثبت پاسخ'}
          </Button>
          <Button variant="text" className="h-10 rounded-lg px-4 text-[13px] font-medium text-slate-600" onClick={closeForm}>
            انصراف
          </Button>
        </div>
      </div>
    );
  }

  if (reply) {
    return (
      <div className="mt-3 rounded-xl bg-slate-50 p-3">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-bold text-slate-800">پاسخ پزشک</p>
          {isDoctor && !confirmDelete && (
            <div className="-m-1">
              <MoreButton label="ویرایش یا حذف پاسخ">
                {close => (
                  <>
                    <MenuItem onClick={() => { close(); openForm(); }}>ویرایش پاسخ</MenuItem>
                    <MenuItem danger onClick={() => { close(); setConfirmDelete(true); }}>حذف پاسخ</MenuItem>
                  </>
                )}
              </MoreButton>
            </div>
          )}
        </div>
        <p className="whitespace-pre-line text-[15px] leading-7 text-slate-700">{reply.description}</p>
        {confirmDelete && (
          <div className="mt-2 flex items-center gap-2">
            <p className="flex-1 text-[15px] text-slate-700">این پاسخ حذف شود؟</p>
            <button
              type="button"
              className="h-9 rounded-lg bg-red-500 px-3 text-[13px] font-bold text-white disabled:opacity-50"
              disabled={busy}
              onClick={async () => {
                await handleDelete();
                setConfirmDelete(false);
              }}
            >
              {busy ? 'در حال حذف…' : 'حذف پاسخ'}
            </button>
            <button type="button" className="h-9 rounded-lg px-3 text-[13px] font-medium text-slate-600" onClick={() => setConfirmDelete(false)}>
              انصراف
            </button>
          </div>
        )}
      </div>
    );
  }

  if (!isDoctor) return null;
  return (
    <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
      <button type="button" onClick={openForm} className="inline-flex h-9 items-center rounded-lg border border-primary/40 px-3 text-[13px] font-bold text-primary">
        پاسخ به نظر
      </button>
      <span className="flex-1" />
      {actions}
    </div>
  );
};

interface ReviewCardProps {
  review: DoctorReview;
  doctorSlug: string;
  doctorUserId?: string;
  /** Arrived after the doctor's previous visit to this page. */
  isNew?: boolean;
  onReplyState?: (feedbackId: string, hasReply: boolean) => void;
}

export const ReviewCard = ({ review, doctorSlug, doctorUserId, isNew, onReplyState }: ReviewCardProps) => {
  const [reporting, setReporting] = useState(false);
  const { data: patient, isLoading: patientLoading } = usePatientFullName(review.userId);
  const { data: appointment, isLoading: appointmentLoading } = useAppointmentDate(review.bookId);
  const reply = useRaviDoctorReply({ feedbackId: review.id, doctorSlug, doctorUserId, ownedByDoctorOnly: true });
  useEffect(() => {
    if (!reply.isLoading) onReplyState?.(review.id, Boolean(reply.reply));
  }, [reply.isLoading, reply.reply, review.id, onReplyState]);
  const rate = computeCardRate(review as unknown as Record<string, unknown>);
  const lowRating = isLowRating(review as unknown as Record<string, unknown>);
  const waiting = lowRating ? waitingFlag(review.waiting_time) : null;
  const name = patient ?? (review.userId && patientLoading ? '...' : 'بیمار');
  const meta = [
    review.bookId && appointmentLoading ? 'نوبت ...' : appointment ? `نوبت ${toFaDigits(appointment)}` : null,
    review.centerName,
  ].filter(Boolean);

  // Low reviews show «گزارش نظر» outright; elsewhere it sits behind «…».
  const reportAction = lowRating ? (
    <button type="button" className="h-9 px-2 text-[13px] font-medium text-slate-500" onClick={() => setReporting(true)}>
      گزارش نظر
    </button>
  ) : (
    <MoreButton label="بیشتر">{close => <MenuItem onClick={() => { close(); setReporting(true); }}>گزارش نظر</MenuItem>}</MoreButton>
  );

  return (
    <article data-review-id={review.id} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <Avatar name={patient} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[15px] font-bold text-slate-900">
            <span className="truncate">{name}</span>
            {isNew && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="تازه" />}
          </p>
          {meta.length > 0 && <p className="truncate text-[13px] text-slate-500">{meta.join(' · ')}</p>}
        </div>
        {rate != null && <ScorePill value={rate} />}
      </div>

      <p className="mt-3 whitespace-pre-line text-[15px] leading-7 text-slate-800">{review.description || <span className="text-slate-400">بدون متن</span>}</p>

      {lowRating && (
        <div className="mt-2 flex items-center gap-3 text-[13px]">
          {waiting && <span className="font-medium text-red-600">{waiting}</span>}
          <span className="inline-flex items-center gap-1 text-slate-500">
            {Icon.lock}
            فقط شما می‌بینید
          </span>
        </div>
      )}

      <ReplySection state={reply} actions={reportAction} />

      {reporting && <ReportReviewForm feedbackId={review.id} onClose={() => setReporting(false)} />}
    </article>
  );
};
