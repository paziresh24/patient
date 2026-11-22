import Skeleton from '@/common/components/atom/skeleton';
import Button from '@/common/components/atom/button/button';
import classNames from '@/common/utils/classNames';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAvgWaiting, useCenterName, useDoctorRate, useDoctorReviewsList, useInsights, useMyDoctor, useSummary } from '../hooks';
import { toFaDigits } from '../utils/format';
import { isLowRating } from '../utils/rating';
import { AnswerQualityBox } from './AnswerQualityBox';
import { InsightsCards } from './InsightsCards';
import { OverviewCard } from './OverviewCard';
import { ReviewCard } from './ReviewCard';
import { SummaryCards } from './SummaryCards';
import { Panel } from './ui';

type Filter = 'all' | 'unanswered' | 'negative';

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: 'all', label: 'همه نظرات' },
  { key: 'unanswered', label: 'بی‌پاسخ' },
  { key: 'negative', label: 'نظرات منفی' },
];

const EMPTY_TEXT: Record<Filter, string> = {
  all: 'هنوز نظری ثبت نشده است.',
  unanswered: 'به همهٔ نظرها پاسخ داده‌اید.',
  negative: 'نظر منفی یافت نشد.',
};

const CenterOption = ({ id }: { id: string }) => {
  const { data } = useCenterName(id);
  return <option value={id}>{data ?? `مرکز ${toFaDigits(id)}`}</option>;
};

const ReviewSkeleton = () => (
  <Panel className="space-y-3 p-4 sm:p-5">
    <div className="flex items-center gap-3">
      <Skeleton w="2.5rem" h="2.5rem" rounded="full" />
      <div className="flex-1 space-y-2">
        <Skeleton w="40%" h="0.75rem" rounded="full" />
        <Skeleton w="60%" h="0.625rem" rounded="full" />
      </div>
      <Skeleton w="3rem" h="2rem" rounded="lg" />
    </div>
    <Skeleton w="100%" h="0.75rem" rounded="full" />
    <Skeleton w="85%" h="0.75rem" rounded="full" />
  </Panel>
);

/** Doctor-side reviews dashboard: score overview, AI insight/summary, answer-quality, filters and the review list. */
export const DoctorReviewsPage = () => {
  const { slug, doctorUserId, isLoading: meLoading } = useMyDoctor();
  const [filter, setFilter] = useState<Filter>('all');
  const [centerId, setCenterId] = useState('');
  // What each rendered card's own reply query says — wins over the list, so replying or deleting updates «بی‌پاسخ» at once.
  const [replyOverrides, setReplyOverrides] = useState<Record<string, boolean>>({});
  const reportReply = useCallback((id: string, hasReply: boolean) => {
    setReplyOverrides(prev => (prev[id] === hasReply ? prev : { ...prev, [id]: hasReply }));
  }, []);

  const list = useDoctorReviewsList(Boolean(slug));
  const rate = useDoctorRate(slug);
  const waiting = useAvgWaiting(slug);
  const insights = useInsights(Boolean(slug));
  const insightsReport = insights.data || null;
  // The legacy summary is only asked for once we know the doctor is outside the insights pilot.
  const summary = useSummary(slug, insights.isFetched && !insightsReport);

  const { reviews, answered } = useMemo(() => {
    const seen = new Set<string>();
    const answeredIds = new Set<string>();
    const pages = list.data?.pages ?? [];
    pages.forEach(page =>
      page.replies.forEach(reply => {
        if (!doctorUserId || reply.userId === doctorUserId) answeredIds.add(reply.feedbackId);
      }),
    );
    const all = pages
      .flatMap(page => page.items)
      .filter(item => (seen.has(item.id) ? false : (seen.add(item.id), true)))
      .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
    return { reviews: all, answered: answeredIds };
  }, [list.data, doctorUserId]);

  const centers = useMemo(() => {
    const ids = new Set<string>();
    (waiting.data ?? []).forEach(item => item.center_id && ids.add(String(item.center_id)));
    reviews.forEach(review => review.centerId && ids.add(review.centerId));
    return Array.from(ids);
  }, [waiting.data, reviews]);

  const visible = useMemo(
    () =>
      reviews.filter(review => {
        if (centerId && review.centerId !== centerId) return false;
        if (filter === 'negative') return isLowRating(review as unknown as Record<string, unknown>);
        if (filter === 'unanswered') return !(replyOverrides[review.id] ?? answered.has(review.id));
        return true;
      }),
    [reviews, filter, centerId, answered, replyOverrides],
  );

  const { isFetchingNextPage, fetchNextPage } = list;
  // After a failed page stop auto-paging (the effects below would retry forever); the retry button takes over.
  const pagingFailed = list.isError && (list.data?.pages.length ?? 0) > 0;
  const hasNextPage = Boolean(list.hasNextPage) && !pagingFailed;
  const narrow = filter !== 'all' || Boolean(centerId);

  // A narrow filter may match nothing on the first pages; keep paging until a few cards show up.
  useEffect(() => {
    if (narrow && visible.length < 3 && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [narrow, visible.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: '240px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, visible.length]);

  if (meLoading) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4 p-4">
        <Skeleton w="100%" h="11rem" rounded="lg" />
        <ReviewSkeleton />
        <ReviewSkeleton />
      </div>
    );
  }

  if (!slug) {
    return <div className="mx-auto w-full max-w-3xl p-6 text-center text-sm text-slate-600">برای دیدن نظرات باید با حساب پزشک وارد شوید.</div>;
  }

  const listError = list.isError && reviews.length === 0;
  const showEmpty = !list.isLoading && !listError && !pagingFailed && !hasNextPage && visible.length === 0;
  const emptyText = centerId && filter === 'all' ? 'نظری برای این مرکز یافت نشد.' : EMPTY_TEXT[filter];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-10 pt-4 md:pt-6" dir="rtl">
      <h1 className="text-lg font-bold text-slate-900">راوی؛ نظرات بیماران</h1>

      <OverviewCard rate={rate.data?.rate} total={rate.data?.total} isLoading={rate.isLoading} waiting={waiting.data} />

      <AnswerQualityBox />

      {insightsReport ? (
        <InsightsCards report={insightsReport} />
      ) : (
        insights.isFetched && (
          <SummaryCards output={summary.data} isLoading={summary.isLoading} isError={summary.isError} onRetry={() => summary.refetch()} />
        )
      )}

      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center gap-2 bg-slate-50/95 px-4 py-2 backdrop-blur" role="toolbar" aria-label="فیلتر نظرات">
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {FILTERS.map(item => (
            <button
              key={item.key}
              type="button"
              aria-pressed={filter === item.key}
              onClick={() => setFilter(item.key)}
              className={classNames(
                'h-9 shrink-0 rounded-full px-3.5 text-sm font-medium transition-colors',
                filter === item.key ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        {centers.length > 1 && (
          <div className="relative w-full sm:mr-auto sm:w-52">
            <select
              className="h-9 w-full appearance-none rounded-full border border-slate-200 bg-white py-0 pl-8 pr-3.5 text-sm leading-9 text-slate-700 outline-primary"
              aria-label="انتخاب مرکز"
              value={centerId}
              onChange={event => setCenterId(event.target.value)}
            >
              <option value="">همه مراکز</option>
              {centers.map(id => (
                <CenterOption key={id} id={id} />
              ))}
            </select>
            <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
              <path d="M6 9l6 6 6-6" />
            </svg>
          </div>
        )}
      </div>

      <main className="space-y-3">
        {list.isLoading && (
          <>
            <ReviewSkeleton />
            <ReviewSkeleton />
            <ReviewSkeleton />
          </>
        )}

        {listError && (
          <Panel className="space-y-3 p-8 text-center">
            <p className="text-sm text-rose-600">دریافت نظرات با خطا مواجه شد.</p>
            <Button variant="secondary" size="sm" onClick={() => list.refetch()}>
              تلاش مجدد
            </Button>
          </Panel>
        )}

        {visible.map(review => (
          <ReviewCard key={review.id} review={review} doctorSlug={slug} doctorUserId={doctorUserId} onReplyState={reportReply} />
        ))}

        {showEmpty && <Panel className="p-8 text-center text-sm text-slate-500">{emptyText}</Panel>}

        {pagingFailed && (
          <div className="flex justify-center py-2">
            <Button variant="secondary" size="sm" onClick={() => fetchNextPage()}>
              تلاش مجدد
            </Button>
          </div>
        )}

        {hasNextPage && (
          <div ref={sentinel} className="space-y-3">
            {isFetchingNextPage && <ReviewSkeleton />}
          </div>
        )}
      </main>
    </div>
  );
};

export default DoctorReviewsPage;
