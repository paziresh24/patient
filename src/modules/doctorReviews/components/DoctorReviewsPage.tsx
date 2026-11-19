import Loading from '@/common/components/atom/loading';
import Button from '@/common/components/atom/button/button';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useAvgWaiting,
  useCenterName,
  useDoctorRate,
  useDoctorReviewsList,
  useInsights,
  useMyDoctorSlug,
  useSummary,
} from '../hooks';
import { toFaDigits } from '../utils/format';
import { isLowRating } from '../utils/rating';
import { InsightsCards } from './InsightsCards';
import { ReviewCard } from './ReviewCard';
import { StatsHeader } from './StatsHeader';
import { SummaryCards } from './SummaryCards';

type Filter = 'all' | 'negative' | 'center';

const SELECT_CLASS = 'patient-field-control h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-primary';

const CenterOption = ({ id }: { id: string }) => {
  const { data } = useCenterName(id);
  return <option value={id}>{data ?? `مرکز ${toFaDigits(id)}`}</option>;
};

const EMPTY_TEXT: Record<Filter, string> = {
  all: 'هنوز نظری ثبت نشده است.',
  negative: 'نظر منفی یافت نشد.',
  center: 'نظری برای این مرکز یافت نشد.',
};

/** Doctor-side reviews dashboard: stats, AI insight/summary, filters and the review list with reply/report. */
export const DoctorReviewsPage = () => {
  const userId = useUserInfoStore(state => state.info?.id);
  const { slug, isLoading: slugLoading } = useMyDoctorSlug();
  const [filter, setFilter] = useState<Filter>('all');
  const [centerId, setCenterId] = useState('');

  const list = useDoctorReviewsList(Boolean(slug));
  const rate = useDoctorRate(slug);
  const waiting = useAvgWaiting(slug);
  const insights = useInsights(Boolean(slug));
  const insightsReport = insights.data || null;
  // The legacy summary is only asked for once we know the doctor is outside the insights pilot.
  const summary = useSummary(slug, insights.isFetched && !insightsReport);

  const reviews = useMemo(() => {
    const seen = new Set<string>();
    return (list.data?.pages ?? [])
      .flatMap(page => page.items)
      .filter(item => (seen.has(item.id) ? false : (seen.add(item.id), true)));
  }, [list.data]);

  const centers = useMemo(() => {
    const ids = new Set<string>();
    (waiting.data ?? []).forEach(item => item.center_id && ids.add(String(item.center_id)));
    reviews.forEach(review => review.centerId && ids.add(review.centerId));
    return Array.from(ids);
  }, [waiting.data, reviews]);

  const visible = useMemo(
    () =>
      reviews.filter(review => {
        if (filter === 'negative') return isLowRating(review as unknown as Record<string, unknown>);
        if (filter === 'center') return Boolean(centerId) && review.centerId === centerId;
        return true;
      }),
    [reviews, filter, centerId],
  );

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list;

  // A narrow filter may match nothing on the first pages; keep paging until a few cards show up.
  useEffect(() => {
    const narrow = filter === 'negative' || (filter === 'center' && centerId);
    if (narrow && visible.length < 3 && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [filter, centerId, visible.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: '160px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, visible.length]);

  if (slugLoading) {
    return (
      <div className="flex h-full min-h-[40vh] items-center justify-center">
        <Loading />
      </div>
    );
  }

  if (!slug) {
    return (
      <div className="mx-auto w-full max-w-3xl p-6 text-center text-sm text-slate-600">
        برای دیدن نظرات باید با حساب پزشک وارد شوید.
      </div>
    );
  }

  const listError = list.isError && reviews.length === 0;
  const showEmpty = !list.isLoading && !listError && !hasNextPage && visible.length === 0;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4" dir="rtl">
      <h1 className="text-base font-bold text-slate-900">راوی؛ نظرات بیماران</h1>

      <StatsHeader rate={rate.data?.rate} total={rate.data?.total} fallbackTotal={undefined} waiting={waiting.data} />

      {insightsReport ? (
        <InsightsCards report={insightsReport} />
      ) : (
        insights.isFetched && (
          <SummaryCards output={summary.data} isLoading={summary.isLoading} isError={summary.isError} onRetry={() => summary.refetch()} />
        )
      )}

      <div className="grid gap-3 sm:grid-cols-2" role="toolbar" aria-label="فیلتر نظرات">
        <select
          className={SELECT_CLASS}
          aria-label="نوع نظرات"
          value={filter}
          onChange={event => {
            setFilter(event.target.value as Filter);
            setCenterId('');
          }}
        >
          <option value="all">همه نظرات</option>
          <option value="negative">نظرات منفی</option>
          <option value="center">نظرات به ازای هر مرکز</option>
        </select>
        {filter === 'center' && (
          <select className={SELECT_CLASS} aria-label="انتخاب مرکز" value={centerId} onChange={event => setCenterId(event.target.value)}>
            <option value="">انتخاب مرکز</option>
            {centers.map(id => (
              <CenterOption key={id} id={id} />
            ))}
          </select>
        )}
      </div>

      <main className="space-y-3">
        {list.isLoading && (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
            <Loading />
            <span>در حال دریافت نظرات...</span>
          </div>
        )}

        {listError && (
          <div className="space-y-3 py-8 text-center">
            <p className="text-sm text-red-600">دریافت نظرات با خطا مواجه شد.</p>
            <Button variant="secondary" size="sm" onClick={() => list.refetch()}>
              تلاش مجدد
            </Button>
          </div>
        )}

        {filter === 'center' && !centerId && <p className="py-8 text-center text-sm text-slate-500">لطفاً یک مرکز انتخاب کنید.</p>}

        {!(filter === 'center' && !centerId) &&
          visible.map(review => <ReviewCard key={review.id} review={review} doctorSlug={slug} doctorUserId={userId} />)}

        {showEmpty && !(filter === 'center' && !centerId) && <p className="py-8 text-center text-sm text-slate-500">{EMPTY_TEXT[filter]}</p>}

        {hasNextPage && (
          <div ref={sentinel} className="flex items-center justify-center gap-2 py-4 text-sm text-slate-500">
            {isFetchingNextPage && (
              <>
                <Loading />
                <span>در حال بارگذاری...</span>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default DoctorReviewsPage;
