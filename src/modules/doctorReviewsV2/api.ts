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

/** GET /ravi/v1/avg-waiting-time/doctors/:slug (session of the owning doctor is enough). */
export const fetchCenterWaits = async (slug: string): Promise<CenterWait[]> => {
  const rows = await fetchAvgWaiting(slug);
  return rows
    .filter(row => row.center_id != null)
    .map(row => ({ centerId: String(row.center_id), minutes: row.avg_waiting_time != null && Number.isFinite(Number(row.avg_waiting_time)) ? Number(row.avg_waiting_time) : null }))
    .filter(row => row.minutes != null);
};
