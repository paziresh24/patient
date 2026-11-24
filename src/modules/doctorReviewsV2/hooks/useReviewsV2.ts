import { fetchFeedbackReply } from '@/modules/rate-and-review/api';
import { deleteReply, editReply, reportFeedback, submitReply } from '@/modules/doctorHome/apis/reviewInteractions';
import { useInfiniteQuery, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { PAGE_SIZE, fetchCenterWaits, fetchReviewsPage } from '../api';
import type { ReviewReply, ReviewV2 } from '../types';
import { mergeReviewPages } from '../utils/reviews';

const KEY = 'doctorReviewsV2';
const replyKey = (slug?: string, id?: string) => [KEY, 'reply', slug ?? '', id ?? ''] as const;

export const useReviewsList = (enabled: boolean) => {
  const query = useInfiniteQuery([KEY, 'list'], ({ pageParam = 0 }) => fetchReviewsPage(pageParam), {
    enabled,
    retry: 1,
    refetchOnWindowFocus: false,
    getNextPageParam: (last, pages) => (last.isLastPage === true || last.rawCount < PAGE_SIZE ? undefined : pages.length * PAGE_SIZE),
  });
  const reviews = useMemo(() => mergeReviewPages((query.data?.pages ?? []).map(page => page.reviews)), [query.data]);
  // after a failed later page we stop auto-paging; the user retries by hand
  const pagingFailed = query.isError && (query.data?.pages.length ?? 0) > 0;
  return { ...query, reviews, hasMore: Boolean(query.hasNextPage) && !pagingFailed, pagingFailed };
};

/** The doctor's own reply per loaded review (GET /ravi/v1/feedbacks/:id/replies, only replies written by the doctor). */
export const useReplies = (slug: string | undefined, doctorUserId: string | undefined, reviews: ReviewV2[]) => {
  const results = useQueries({
    queries: reviews.map(review => ({
      queryKey: replyKey(slug, review.id),
      queryFn: async (): Promise<ReviewReply | null> => {
        const reply = await fetchFeedbackReply(slug!, review.id, doctorUserId);
        return reply ? { id: reply.id, description: reply.description, createdAt: reply.createdAt } : null;
      },
      enabled: Boolean(slug && doctorUserId),
      staleTime: 60 * 1000,
      retry: 0,
    })),
  });
  const stamp = results.map(r => `${r.status}:${r.dataUpdatedAt}`).join(',');
  return useMemo(() => {
    const replies = new Map<string, ReviewReply>();
    const resolved = new Set<string>();
    results.forEach((result, index) => {
      const id = reviews[index].id;
      if (result.isSuccess) {
        resolved.add(id);
        if (result.data) replies.set(id, result.data);
      }
    });
    return { replies, resolved, answered: new Set(replies.keys()) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp, reviews]);
};

export const useCenterWaits = (slug?: string) =>
  useQuery([KEY, 'waits', slug], () => fetchCenterWaits(slug!), { enabled: Boolean(slug), retry: 0, staleTime: 5 * 60 * 1000 });

/** Submit / edit / delete of the doctor's reply; every success refreshes that review's reply. */
export const useReplyActions = (slug?: string, doctorUserId?: string) => {
  const queryClient = useQueryClient();
  const refresh = useCallback((feedbackId: string) => queryClient.invalidateQueries({ queryKey: replyKey(slug, feedbackId) }), [queryClient, slug]);
  const save = useMutation(async ({ review, existing, text }: { review: ReviewV2; existing?: ReviewReply; text: string }) => {
    if (existing) await editReply({ replyId: existing.id, description: text });
    else await submitReply({ feedbackId: review.id, description: text, doctorId: doctorUserId });
    await refresh(review.id);
  });
  const remove = useMutation(async ({ review, existing }: { review: ReviewV2; existing: ReviewReply }) => {
    await deleteReply({ replyId: existing.id });
    await refresh(review.id);
  });
  return { save, remove };
};

export const useReportReview = () =>
  useMutation(async ({ feedbackId, text }: { feedbackId: string; text: string }) => {
    const result = await reportFeedback({ feedbackId, reportText: text });
    return (result?.message as string | undefined) ?? null;
  });
