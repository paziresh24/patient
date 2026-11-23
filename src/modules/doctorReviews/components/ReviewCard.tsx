import Button from '@/common/components/atom/button/button';
import { useRaviDoctorReply } from '@/modules/rate-and-review/components/RaviDoctorReplyForm';
import { formatRelativeFeedbackTime } from '@/common/utils/formatRelativeFeedbackTime';
import { Flag, Lock, MoreHorizontal, Pencil, Reply, Star, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DoctorReview } from '../api';
import { usePatientFullName } from '../hooks';
import { computeCardRate, isLowRating } from '../utils/rating';
import { ReportReviewForm } from './ReportReviewForm';
import { formatScore } from './ui';
import { ActionSheet } from './ActionSheet';

/** Waiting answer worth flagging on a low review (only «بیشتر از ۲ ساعت» and «یک تا ۲ ساعت»). */
const waitingFlag = (value: unknown) => {
  const score = Math.round(Number(value));
  if (score === 3) return 'انتظار بیش از ۲ ساعت';
  if (score === 2) return 'انتظار ۱ تا ۲ ساعت';
  return null;
};

/** The «…» on a card or a reply: opens an action sheet. */
const MoreButton = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <button
    type="button"
    aria-label={label}
    aria-haspopup="dialog"
    onClick={onPress}
    className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"
  >
    <MoreHorizontal size={18} aria-hidden />
  </button>
);

type ReplyState = ReturnType<typeof useRaviDoctorReply>;

/** The doctor's own public answer under the review: write, edit, or take it down (with a confirm). */
const ReplySection = ({ state, inSheet }: { state: ReplyState; inSheet?: boolean }) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const replyTime = formatRelativeFeedbackTime(state.reply?.createdAt);
  const { isDoctor, isLoading, reply, showForm, draft, setDraft, openForm, closeForm, handleSubmit, handleDelete, busy, isEditing } = state;

  if (isLoading) return <div className="mt-3 h-9 w-32 animate-pulse rounded-lg bg-slate-100" />;

  // Writing or editing the answer happens in its own sheet, like every other action on this page.
  const formSheet = isDoctor && (
    <ActionSheet
      open={showForm}
      onOpenChange={open => {
        if (!open) closeForm();
      }}
      title={isEditing ? 'ویرایش پاسخ' : 'پاسخ به نظر'}
      nested={inSheet}
    >
      <textarea
        aria-label="پاسخ شما"
        value={draft}
        onChange={event => setDraft(event.target.value)}
        rows={4}
        autoFocus
        placeholder="پاسخ عمومی شما…"
        className="mt-3 w-full resize-none rounded-xl border border-slate-200 bg-white p-3 text-[15px] leading-7 text-slate-800 outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
      />
      <div className="mt-3 flex gap-2 pb-2">
        <Button variant="primary" className="h-11 flex-1 rounded-xl text-[14px] font-bold" onClick={handleSubmit} loading={busy} disabled={!draft.trim()}>
          {isEditing ? 'ذخیره ویرایش' : 'ثبت پاسخ'}
        </Button>
        <Button variant="text" className="h-11 rounded-xl px-5 text-[14px] font-medium text-slate-600" onClick={closeForm}>
          انصراف
        </Button>
      </div>
    </ActionSheet>
  );

  if (reply) {
    return (
      <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-bold text-slate-800">
            پاسخ شما
            {replyTime && <span className="font-normal text-slate-400"> · {replyTime}</span>}
          </p>
          {isDoctor && (
            <div className="-m-1">
              <MoreButton label="ویرایش یا حذف پاسخ" onPress={() => setMenuOpen(true)} />
            </div>
          )}
        </div>
        <p className="mt-0.5 whitespace-pre-line text-[14px] leading-7 text-slate-600">{reply.description}</p>
        <ActionSheet
          open={menuOpen}
          onOpenChange={setMenuOpen}
          title="پاسخ شما"
          nested={inSheet}
          actions={[
            { label: 'ویرایش پاسخ', icon: Pencil, onSelect: () => { setMenuOpen(false); openForm(); } },
            { label: 'حذف پاسخ', icon: Trash2, danger: true, onSelect: () => { setMenuOpen(false); setConfirmDelete(true); } },
          ]}
        />
        <ActionSheet open={confirmDelete} onOpenChange={setConfirmDelete} title="این پاسخ حذف شود؟" nested={inSheet}>
          <p className="text-[15px] leading-7 text-slate-600">پاسخ شما از صفحهٔ عمومی برداشته می‌شود.</p>
          <div className="mt-4 flex gap-2 pb-2">
            <button
              type="button"
              className="h-11 flex-1 rounded-xl bg-red-500 text-[14px] font-bold text-white disabled:opacity-50"
              disabled={busy}
              onClick={async () => {
                await handleDelete();
                setConfirmDelete(false);
              }}
            >
              {busy ? 'در حال حذف…' : 'حذف پاسخ'}
            </button>
            <button type="button" className="h-11 flex-1 rounded-xl bg-slate-100 text-[14px] font-medium text-slate-700" onClick={() => setConfirmDelete(false)}>
              انصراف
            </button>
          </div>
        </ActionSheet>
        {formSheet}
      </div>
    );
  }

  if (!isDoctor) return null;
  return (
    <>
      <button
        type="button"
        onClick={openForm}
        className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-primary/5 px-3.5 text-[13px] font-bold text-primary"
      >
        {/* lucide's Reply points left (LTR); mirrored for RTL */}
        <Reply size={15} strokeWidth={2.2} className="-scale-x-100" aria-hidden />
        پاسخ
      </button>
      {formSheet}
    </>
  );
};

interface ReviewCardProps {
  review: DoctorReview;
  doctorSlug: string;
  doctorUserId?: string;
  /** Arrived after the doctor's previous visit to this page. */
  isNew?: boolean;
  /** The page sits in a doctor-home sheet: child sheets open nested. */
  inSheet?: boolean;
  onReplyState?: (feedbackId: string, hasReply: boolean) => void;
}

export const ReviewCard = ({ review, doctorSlug, doctorUserId, isNew, inSheet, onReplyState }: ReviewCardProps) => {
  const [reporting, setReporting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: patient, isLoading: patientLoading } = usePatientFullName(review.userId);
  const reply = useRaviDoctorReply({ feedbackId: review.id, doctorSlug, doctorUserId, ownedByDoctorOnly: true });
  useEffect(() => {
    if (!reply.isLoading) onReplyState?.(review.id, Boolean(reply.reply));
  }, [reply.isLoading, reply.reply, review.id, onReplyState]);
  const rate = computeCardRate(review as unknown as Record<string, unknown>);
  const lowRating = isLowRating(review as unknown as Record<string, unknown>);
  const waiting = lowRating ? waitingFlag(review.waiting_time) : null;
  const name = patient ?? (review.userId && patientLoading ? '...' : 'بیمار');
  const meta = [formatRelativeFeedbackTime(review.createdAt), review.centerName].filter(Boolean) as string[];

  return (
    <article data-review-id={review.id} className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[15px] font-bold text-slate-900">
            <span className="truncate">{name}</span>
            {isNew && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="تازه" />}
          </p>
          {/* each part isolated so the score and «۲ روز پیش» never swap places in RTL */}
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-slate-500">
            {rate != null && (
              <span className="inline-flex items-center gap-1" aria-label={`امتیاز ${formatScore(rate)} از ۵`}>
                <Star size={13} className={lowRating ? 'fill-red-500 text-red-500' : 'fill-amber-500 text-amber-500'} aria-hidden />
                <b className={lowRating ? 'font-bold text-red-600' : 'font-bold text-slate-800'}>{formatScore(rate)}</b>
              </span>
            )}
            {meta.map((part, index) => (
              <span key={index} className="inline-flex items-center gap-1.5">
                {(index > 0 || rate != null) && <span className="text-slate-300">·</span>}
                <span>{part}</span>
              </span>
            ))}
          </p>
        </div>
        <div className="-m-1.5">
          <MoreButton label="بیشتر" onPress={() => setMenuOpen(true)} />
        </div>
      </div>

      <p className="mt-2.5 whitespace-pre-line text-[15px] leading-7 text-slate-800">{review.description || <span className="text-slate-400">بدون متن</span>}</p>

      {lowRating && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {/* a badge of its own so the doctor sees at a glance this review is hidden from the public */}
          <span className="inline-flex h-7 items-center gap-1 rounded-full bg-slate-800 px-2.5 text-[12px] font-medium text-white">
            <Lock size={12} strokeWidth={2.4} aria-hidden />
            فقط شما می‌بینید
          </span>
          {waiting && <span className="inline-flex h-7 items-center rounded-full bg-red-50 px-2.5 text-[12px] font-medium text-red-600">{waiting}</span>}
        </div>
      )}

      <ReplySection state={reply} inSheet={inSheet} />

      <ActionSheet
        open={menuOpen}
        onOpenChange={setMenuOpen}
        title={`نظر ${name}`}
        nested={inSheet}
        actions={[
          ...(reply.isDoctor && !reply.reply ? [{ label: 'پاسخ به نظر', icon: Reply, onSelect: () => { setMenuOpen(false); reply.openForm(); } }] : []),
          { label: 'گزارش نظر', icon: Flag, onSelect: () => { setMenuOpen(false); setReporting(true); } },
        ]}
      />
      <ActionSheet open={reporting} onOpenChange={setReporting} title="گزارش نظر" nested={inSheet}>
        {reporting && <ReportReviewForm feedbackId={review.id} onClose={() => setReporting(false)} bare />}
      </ActionSheet>
    </article>
  );
};
