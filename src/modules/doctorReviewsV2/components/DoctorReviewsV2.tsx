import Skeleton from '@/common/components/atom/skeleton';
import { useDoctorRateStats } from '@/modules/doctorHome/apis/doctorRate';
import toast from 'react-hot-toast';
import { useCallback, useMemo, useState } from 'react';
import { usePatientFullName } from '@/modules/doctorReviews/hooks';
import { ReviewCard, reviewerName } from './ReviewCard';
import { FilterBar } from './FilterBar';
import { BottomSheet } from './BottomSheet';
import { QualityCard, StatsCard, WaitingCard } from './SummaryCards';
import { TextSheet } from './TextSheet';
import { useCenterWaits, useReplies, useReplyActions, useReportReview, useReviewsList } from '../hooks/useReviewsV2';
import { useBatchedList } from '../hooks/useBatchedList';
import { DEFAULT_FILTERS, type ReviewFilters, type ReviewReply, type ReviewV2 } from '../types';
import { applyFilters, countUnanswered } from '../utils/filters';
import { TONAL } from './styles';

interface Props {
  slug: string;
  doctorUserId?: string;
}

interface Target {
  review: ReviewV2;
  existing?: ReviewReply;
}

const CardSkeleton = () => (
  <div className="space-y-3 rounded-xl bg-[#f8f9fa] p-4">
    <div className="flex items-center gap-3">
      <Skeleton w="2.5rem" h="2.5rem" rounded="full" />
      <div className="flex-1 space-y-2">
        <Skeleton w="40%" h="0.75rem" rounded="full" />
        <Skeleton w="60%" h="0.625rem" rounded="full" />
      </div>
    </div>
    <Skeleton w="100%" h="0.75rem" rounded="full" />
    <Skeleton w="80%" h="0.75rem" rounded="full" />
  </div>
);

/** «نظرات بیماران» of the doctor panel (طرح ۲): summary cards, filters and the infinite review feed. */
export const DoctorReviewsV2 = ({ slug, doctorUserId }: Props) => {
  const [filters, setFilters] = useState<ReviewFilters>(DEFAULT_FILTERS);
  // targets stay set after closing so the sheet keeps its text while it slides down
  const [replyTarget, setReplyTarget] = useState<Target | null>(null);
  const [replyOpen, setReplyOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<Target | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ review: ReviewV2; existing: ReviewReply } | null>(null);

  const stats = useDoctorRateStats(slug);
  const waits = useCenterWaits(slug);
  const list = useReviewsList(true);
  const { replies, answered, resolved } = useReplies(slug, doctorUserId, list.reviews);
  const { save, remove } = useReplyActions(slug, doctorUserId);
  const report = useReportReview();

  const filtered = useMemo(() => applyFilters(list.reviews, filters, answered, resolved), [list.reviews, filters, answered, resolved]);
  const unanswered = resolved.size > 0 ? countUnanswered(list.reviews, answered, resolved) : null;
  const { shown, triggerRef, hasMore } = useBatchedList({
    items: filtered,
    resetKey: JSON.stringify(filters),
    hasNextPage: list.hasMore,
    isFetching: list.isFetchingNextPage,
    fetchNextPage: list.fetchNextPage,
  });

  // same query the cards use (cached), so the sheets can say «پاسخ شما به {نام}»
  const replyPatient = usePatientFullName(replyTarget?.review.userId);
  const reportPatient = usePatientFullName(reportTarget?.review.userId);
  const replyName = replyTarget ? reviewerName(replyTarget.review, replyPatient.data) : '';
  const reportName = reportTarget ? reviewerName(reportTarget.review, reportPatient.data) : '';

  const closeReply = useCallback(() => setReplyOpen(false), []);
  const closeReport = useCallback(() => setReportOpen(false), []);

  const submitReply = async (text: string) => {
    if (!replyTarget) return;
    try {
      await save.mutateAsync({ review: replyTarget.review, existing: replyTarget.existing, text });
      toast.success(replyTarget.existing ? 'پاسخ شما ویرایش شد.' : 'پاسخ شما ثبت شد.');
      setReplyOpen(false);
    } catch {
      toast.error(replyTarget.existing ? 'ویرایش پاسخ ناموفق بود.' : 'ثبت پاسخ ناموفق بود.');
    }
  };

  const submitReport = async (text: string) => {
    if (!reportTarget) return;
    try {
      const message = await report.mutateAsync({ feedbackId: reportTarget.review.id, text });
      toast.success(message || 'گزارش شما ثبت شد.');
      setReportOpen(false);
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'ثبت گزارش ناموفق بود.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync(deleteTarget);
      toast.success('پاسخ حذف شد.');
    } catch {
      toast.error('حذف پاسخ ناموفق بود.');
    }
    setDeleteTarget(null);
  };

  const showEmpty = !list.isLoading && !list.isError && !hasMore && filtered.length === 0;

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 p-4 pb-24" dir="rtl">
      <h1 className="sr-only">نظرات بیماران</h1>
      <StatsCard rating={stats.data?.rating} count={stats.data?.rateCount} />
      <QualityCard />
      <WaitingCard waits={waits.data ?? []} />

      <section className="mt-3 flex flex-col gap-3" aria-label="همهٔ نظرات">
        <FilterBar filters={filters} onChange={setFilters} unansweredCount={unanswered} />

        {list.isLoading && (
          <>
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </>
        )}

        {list.isError && list.reviews.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-xl bg-[#f8f9fa] p-5 text-center">
            <p className="m-0 text-base font-bold">نظرها بارگیری نشد</p>
            <button type="button" onClick={() => list.refetch()} className={`min-h-[44px] rounded-xl px-4 text-sm font-bold ${TONAL}`}>
              تلاش دوباره
            </button>
          </div>
        )}

        {shown.map((review, index) => (
          <ReviewCard
            key={review.id}
            ref={index === triggerRef.index ? triggerRef.set : undefined}
            review={review}
            reply={replies.get(review.id)}
            onReply={(item, existing) => {
              setReplyTarget({ review: item, existing });
              setReplyOpen(true);
            }}
            onReport={item => {
              setReportTarget({ review: item });
              setReportOpen(true);
            }}
            onDeleteReply={(item, existing) => setDeleteTarget({ review: item, existing })}
          />
        ))}

        {list.isFetchingNextPage && <CardSkeleton />}
        {list.pagingFailed && (
          <button type="button" onClick={() => list.fetchNextPage()} className={`min-h-[44px] self-center rounded-xl px-4 text-sm font-bold ${TONAL}`}>
            تلاش دوباره
          </button>
        )}
        {showEmpty && (
          <p className="m-0 rounded-xl bg-[#f8f9fa] p-5 text-center text-base font-bold">
            {list.reviews.length ? 'نظری با این فیلتر پیدا نشد' : 'هنوز نظری ثبت نشده است'}
          </p>
        )}
      </section>

      <TextSheet
        open={replyOpen}
        title="پاسخ به نظر"
        placeholder={`پاسخ شما به ${replyName} ...`}
        submitLabel={replyTarget?.existing ? 'ذخیره ویرایش' : 'ثبت پاسخ'}
        initialText={replyTarget?.existing?.description ?? ''}
        busy={save.isLoading}
        onSubmit={submitReply}
        onClose={closeReply}
      />
      <TextSheet
        open={reportOpen}
        title="گزارش نظر"
        placeholder={`گزارش شما درباره نظر ${reportName} ...`}
        submitLabel="گزارش"
        minLength={10}
        busy={report.isLoading}
        onSubmit={submitReport}
        onClose={closeReport}
      />
      <BottomSheet open={deleteTarget != null} onClose={() => setDeleteTarget(null)} label="حذف پاسخ">
        <h2 className="m-0 text-lg font-bold">این پاسخ حذف شود؟</h2>
        <p className="m-0 text-sm leading-7 text-[#6c757d]">پاسخ شما از صفحهٔ عمومی پزشک برداشته می‌شود.</p>
        <div className="flex items-center gap-4">
          <button type="button" disabled={remove.isLoading} onClick={confirmDelete} className="min-h-[3.5rem] flex-1 rounded-xl bg-[#ef4444] font-bold text-white disabled:opacity-60">
            {remove.isLoading ? 'در حال حذف…' : 'حذف پاسخ'}
          </button>
          <button type="button" onClick={() => setDeleteTarget(null)} className="bg-transparent px-3">
            انصراف
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};
