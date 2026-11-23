import Skeleton from '@/common/components/atom/skeleton';
import classNames from '@/common/utils/classNames';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAvgWaiting, useCenterName, useDoctorRate, useDoctorReviewsList, useInsights, useMyDoctor, useSummary } from '../hooks';
import { toFaDigits } from '../utils/format';
import { isLowRating } from '../utils/rating';
import { AnswerQualityBox } from './AnswerQualityBox';
import { InsightsCards } from './InsightsCards';
import { parseSummaryOutput, shortPoints } from '../utils/summary';
import { OverviewCard } from './OverviewCard';
import { ReviewCard } from './ReviewCard';
import { Icon, Panel } from './ui';
import { DsDrawer } from '@/modules/doctorHome/components/DsDrawer';
import { Check, ListFilter } from 'lucide-react';
import { RatingDistribution } from './OverviewCard';
import { computeCardRate } from '../utils/rating';

type Filter = 'all' | 'unanswered' | 'negative';

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: 'all', label: 'همه' },
  { key: 'unanswered', label: 'بی‌پاسخ' },
  { key: 'negative', label: 'امتیاز پایین' },
];

const EMPTY_TEXT: Record<Filter, string> = {
  all: 'هنوز نظری ثبت نشده است',
  unanswered: 'همه‌ی نظرها پاسخ گرفته‌اند',
  negative: 'نظری با امتیاز پایین ندارید',
};

/** How many of the newest loaded reviews feed the star distribution. */
const DISTRIBUTION_SAMPLE = 50;
const LAST_SEEN_KEY = 'ravi_reviews_last_seen';

/** When the doctor last opened this page on this device (per doctor); read once, then moved to now. */
const usePreviousVisit = (slug?: string) => {
  const [previous, setPrevious] = useState<number | null>(null);
  useEffect(() => {
    if (!slug) return;
    const key = `${LAST_SEEN_KEY}:${slug}`;
    try {
      const stored = Number(localStorage.getItem(key));
      setPrevious(Number.isFinite(stored) && stored > 0 ? stored : null);
      localStorage.setItem(key, String(Date.now()));
    } catch {
      // the «new» marker is only a hint
    }
  }, [slug]);
  return previous;
};

const CenterName = ({ id }: { id: string }) => {
  const { data } = useCenterName(id);
  return <>{data ?? `مرکز ${toFaDigits(id)}`}</>;
};

const ReviewSkeleton = () => (
  <Panel className="space-y-3 rounded-2xl border-slate-100 p-4 shadow-sm">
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
interface DoctorReviewsPageProps {
  /**
   * `sheet`: inside a doctor-home sheet — no title on mobile (owner 2026-11-23); on desktop a title without a back button.
   * `panel`: inside the panel's app route — its mobile app bar has title + back, so the header shows on desktop only.
   */
  mode?: 'page' | 'sheet' | 'panel';
}

export const DoctorReviewsPage = ({ mode = 'page' }: DoctorReviewsPageProps) => {
  const { slug, doctorUserId, isLoading: meLoading } = useMyDoctor();
  const previousVisit = usePreviousVisit(slug);
  const [filter, setFilter] = useState<Filter>('all');
  const [centerId, setCenterId] = useState('');
  const [centersOpen, setCentersOpen] = useState(false);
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

  const said = useMemo(() => {
    if (insightsReport) return { positive: (insightsReport.strengths ?? []).filter(Boolean), negative: [] };
    const parsed = summary.data ? parseSummaryOutput(summary.data) : null;
    return { positive: shortPoints(parsed?.positive ?? []), negative: shortPoints(parsed?.negative ?? [], 3) };
  }, [insightsReport, summary.data]);

  const distribution = useMemo<RatingDistribution | null>(() => {
    const counts: RatingDistribution['counts'] = [0, 0, 0, 0, 0];
    let sample = 0;
    for (const review of reviews.slice(0, DISTRIBUTION_SAMPLE)) {
      const rate = computeCardRate(review as unknown as Record<string, unknown>);
      if (rate == null) continue;
      const stars = Math.min(5, Math.max(1, Math.round(rate)));
      counts[5 - stars] += 1;
      sample += 1;
    }
    return sample ? { counts, sample } : null;
  }, [reviews]);

  const isNew = useCallback(
    (createdAt?: string) => previousVisit != null && Boolean(createdAt) && new Date(createdAt!).getTime() > previousVisit,
    [previousVisit],
  );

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
    return (
      <div className="mx-auto w-full max-w-3xl p-6 text-center text-sm text-slate-600">برای دیدن نظرات باید با حساب پزشک وارد شوید.</div>
    );
  }

  const listError = list.isError && reviews.length === 0;
  const showEmpty = !list.isLoading && !listError && !pagingFailed && !hasNextPage && visible.length === 0;
  const emptyText = centerId && filter === 'all' ? 'نظری برای این مرکز نیست' : EMPTY_TEXT[filter];

  const newCount = visible.filter(review => isNew(review.createdAt)).length;
  // The «new since your last visit» line sits right after the last new review; the raavi card follows it.
  const dividerAfter = newCount > 0 && newCount < visible.length ? newCount - 1 : -1;
  // ravi's monthly report (pilot) keeps its own card; everyone else gets the AI summary as «بیماران گفته‌اند»
  const insightsNode = insightsReport ? <InsightsCards report={insightsReport} /> : null;
  const insightsAt = dividerAfter >= 0 ? dividerAfter : Math.min(1, visible.length - 1);

  return (
    <div className={classNames('w-full bg-slate-100', mode === 'page' && 'md:bg-transparent')} dir="rtl">
      <div
        className={classNames(
          'mx-auto grid w-full max-w-lg grid-cols-[2rem_1fr_2rem] items-center px-4 pt-3 md:max-w-5xl md:px-6',
          // on mobile the sheet's drag handle and the panel's app bar already frame the page
          (mode === 'panel' || mode === 'sheet') && 'hidden md:grid',
        )}
      >
        {/* in a sheet the drag handle closes it; keep the grid cell so the title stays centred */}
        {mode === 'sheet' ? (
          <span />
        ) : (
          <button
            type="button"
            onClick={() => window.history.back()}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-900 shadow-sm"
            aria-label="بازگشت"
          >
            <span className="rotate-180">{Icon.chevronLeft}</span>
          </button>
        )}
        <h1 className="text-center text-[17px] font-bold text-slate-900">نظرات بیماران</h1>
      </div>

      <div className="mx-auto grid w-full max-w-lg grid-cols-12 items-start gap-x-6 gap-y-4 px-4 pb-24 pt-3 md:max-w-5xl md:px-6">
        <aside className="col-span-12 flex min-w-0 flex-col md:sticky md:top-3 md:col-span-5">
          <OverviewCard
            rate={rate.data?.rate}
            total={rate.data?.total}
            isLoading={rate.isLoading}
            waiting={waiting.data}
            distribution={distribution}
            said={said}
            footer={<AnswerQualityBox />}
            inSheet={mode === 'sheet'}
          />
        </aside>

        <section className="col-span-12 flex min-w-0 max-w-2xl flex-col gap-3 md:col-span-7">
          <p className="px-1 text-[15px] font-bold text-slate-900">نظرها</p>
          <div
            className="sticky top-0 z-10 -mx-4 flex items-center gap-2 bg-slate-100/90 px-4 py-2 backdrop-blur md:mx-0 md:bg-transparent md:px-0"
            role="toolbar"
            aria-label="فیلتر نظرات"
          >
            <div className="flex flex-1 rounded-full border border-slate-200/80 bg-slate-100/80 p-0.5">
              {FILTERS.map(item => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={filter === item.key}
                  onClick={() => setFilter(item.key)}
                  className={classNames(
                    'h-9 flex-1 rounded-full text-[13px] transition-colors',
                    filter === item.key
                      ? 'bg-white font-semibold text-slate-800 shadow-[0_1px_2px_rgba(23,23,23,0.06)]'
                      : 'font-medium text-slate-500',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {centers.length > 1 && (
              <button
                type="button"
                aria-label="انتخاب مرکز"
                onClick={() => setCentersOpen(true)}
                className={classNames(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border bg-white',
                  centerId ? 'border-primary text-primary' : 'border-slate-200/80 text-slate-600',
                )}
              >
                <ListFilter size={18} aria-hidden />
              </button>
            )}
          </div>

          {list.isLoading && (
            <>
              <ReviewSkeleton />
              <ReviewSkeleton />
              <ReviewSkeleton />
            </>
          )}

          {listError && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-100 bg-white p-5 text-center shadow-sm">
              <p className="text-[15px] font-bold text-slate-800">نظرها بارگیری نشد</p>
              <button
                type="button"
                onClick={() => list.refetch()}
                className="mt-3 inline-flex h-9 items-center rounded-lg border border-primary/40 px-3 text-[13px] font-bold text-primary"
              >
                تلاش دوباره
              </button>
            </div>
          )}

          {visible.length === 0 && !list.isLoading && insightsNode}

          {visible.map((review, index) => (
            <Fragment key={review.id}>
              <ReviewCard
                review={review}
                doctorSlug={slug}
                doctorUserId={doctorUserId}
                isNew={isNew(review.createdAt)}
                inSheet={mode === 'sheet'}
                onReplyState={reportReply}
              />
              {index === dividerAfter && (
                <div className="flex items-center gap-3 py-1" role="separator">
                  <span className="h-px flex-1 bg-primary/30" />
                  <span className="text-[13px] font-bold text-primary">{toFaDigits(newCount)} نظر تازه از آخرین بازدید شما</span>
                  <span className="h-px flex-1 bg-primary/30" />
                </div>
              )}
              {index === insightsAt && insightsNode}
            </Fragment>
          ))}

          {showEmpty && (
            <div className="flex items-center justify-center rounded-2xl border border-slate-100 bg-white p-5 text-center shadow-sm">
              <p className="text-[15px] font-bold text-slate-800">{emptyText}</p>
            </div>
          )}

          {pagingFailed && (
            <div className="flex justify-center py-2">
              <button
                type="button"
                onClick={() => fetchNextPage()}
                className="inline-flex h-9 items-center rounded-lg border border-primary/40 px-3 text-[13px] font-bold text-primary"
              >
                تلاش دوباره
              </button>
            </div>
          )}

          {hasNextPage && (
            <div ref={sentinel} className="space-y-3">
              {isFetchingNextPage && <ReviewSkeleton />}
            </div>
          )}
        </section>
      </div>

      <DsDrawer open={centersOpen} onOpenChange={setCentersOpen} title="انتخاب مرکز" nested={mode === 'sheet'} level={mode === 'sheet' ? 1 : 0}>
        <p className="px-5 text-[17px] font-bold text-slate-900">نظرهای کدام مرکز؟</p>
        <div className="mt-1 divide-y divide-slate-100 px-5 pb-2" role="radiogroup" aria-label="انتخاب مرکز">
          {['', ...centers].map(id => (
            <button
              key={id || 'all'}
              type="button"
              role="radio"
              aria-checked={centerId === id}
              onClick={() => {
                setCenterId(id);
                setCentersOpen(false);
              }}
              className="flex w-full items-center gap-3 py-3.5 text-right"
            >
              <span className="flex-1 text-[15px] text-slate-800">{id ? <CenterName id={id} /> : 'همه مراکز'}</span>
              {centerId === id && <Check size={18} className="text-primary" aria-hidden />}
            </button>
          ))}
        </div>
      </DsDrawer>
    </div>
  );
};

export default DoctorReviewsPage;
