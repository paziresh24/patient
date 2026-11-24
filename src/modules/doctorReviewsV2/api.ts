import { raviApisClient } from '@/common/apis/client';
import { fetchAvgWaiting } from '@/modules/doctorReviews/api';
import type { CenterWait, ReviewV2 } from './types';
import { mapReviewRows } from './utils/reviews';

export const PAGE_SIZE = 10;

export interface ReviewsPageV2 {
  reviews: ReviewV2[];
  /** rows the server returned (replies included): decides whether another page exists. */
  rawCount: number;
  isLastPage?: boolean;
}

/**
 * Doctor's own view: GET /ravi/v1/reviews?limit&offset (session cookie, the slug is resolved server side).
 * Unlike the public /feedbacks/doctors/:slug list it includes the private reviews (low score / no text).
 */
export const fetchReviewsPage = async (offset: number): Promise<ReviewsPageV2> => {
  const { data } = await raviApisClient.get('/ravi/v1/reviews', { params: { limit: PAGE_SIZE, offset } });
  const rows: Array<Record<string, any>> = data?.list ?? data?.data ?? [];
  return { reviews: mapReviewRows(rows), rawCount: rows.length, isLastPage: data?.pageInfo?.isLastPage };
};

const feedbackUrl = (id: string, suffix = '') => `/ravi/v1/feedbacks/${encodeURIComponent(id)}${suffix}`;

/** Same calls as the Ravi docside page: POST /ravi/v1/feedbacks/:id/replies */
export const createReply = async ({ feedbackId, description, doctorId }: { feedbackId: string; description: string; doctorId?: string }) => {
  const { data } = await raviApisClient.post(feedbackUrl(feedbackId, '/replies'), {
    description,
    ...(doctorId ? { userId: doctorId, user_id: doctorId } : {}),
  });
  return data;
};

/** PATCH /ravi/v1/feedbacks/:replyId/description */
export const updateReply = async ({ replyId, description }: { replyId: string; description: string }) => {
  const { data } = await raviApisClient.patch(feedbackUrl(replyId, '/description'), { description });
  return data;
};

/** DELETE /ravi/v1/feedbacks/:replyId (204) */
export const removeReply = async ({ replyId }: { replyId: string }) => {
  await raviApisClient.delete(feedbackUrl(replyId));
};

/** Plain ticket: POST /ravi/v1/feedbacks/:id/objections {reason}; no objection-assessment (judge), no length limit. */
export const createObjection = async ({ feedbackId, reason }: { feedbackId: string; reason: string }) => {
  const { data } = await raviApisClient.post(feedbackUrl(feedbackId, '/objections'), { reason });
  return data;
};

/** GET /ravi/v1/avg-waiting-time/doctors/:slug (session of the owning doctor is enough). */
export const fetchCenterWaits = async (slug: string): Promise<CenterWait[]> => {
  const rows = await fetchAvgWaiting(slug);
  return rows
    .filter(row => row.center_id != null)
    .map(row => ({ centerId: String(row.center_id), minutes: row.avg_waiting_time != null && Number.isFinite(Number(row.avg_waiting_time)) ? Number(row.avg_waiting_time) : null }))
    .filter(row => row.minutes != null);
};
