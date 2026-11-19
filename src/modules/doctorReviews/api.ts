import { raviApisClient } from '@/common/apis/client';
import { normalizeRateResponse } from './utils/rating';

export const REVIEWS_PAGE_SIZE = 10;

export interface DoctorReview {
  id: string;
  userId?: string;
  bookId?: string;
  centerId?: string;
  centerName?: string;
  description: string;
  createdAt?: string;
  quality_of_treatment?: number;
  doctor_encounter?: number;
  explanation_of_issue?: number;
  waiting_time?: number;
}

export interface DoctorReviewsPage {
  items: DoctorReview[];
  /** raw item count of the page, replies included — drives `hasMore`. */
  rawCount: number;
  isLastPage?: boolean;
}

export interface AvgWaitingItem {
  center_id?: number | string;
  avg_waiting_time?: number;
  feedback_count?: number;
}

export interface InsightsReport {
  message: string;
  strengths?: string[];
  series?: Array<[string, number]>;
  topics?: Array<{ points?: Array<{ t: string; q?: string }>; suggest?: string }>;
}

const apiErrorMessage = (error: any, fallback: string) =>
  error?.response?.data?.error?.message || error?.response?.data?.message || fallback;

export const normalizeReview = (item: any): DoctorReview => ({
  id: String(item?.Id ?? item?.id ?? item?.feedback_id ?? ''),
  userId: (item?.user_id ?? item?.userId) != null ? String(item.user_id ?? item.userId) : undefined,
  bookId: (item?.book_id ?? item?.bookId) != null ? String(item.book_id ?? item.bookId) : undefined,
  centerId: (item?.center_id ?? item?.centerId) != null ? String(item.center_id ?? item.centerId) : undefined,
  centerName: item?.center_name ?? item?.centerName,
  description: item?.description ?? item?.comment ?? item?.text ?? '',
  createdAt: item?.created_at ?? item?.createdAt,
  quality_of_treatment: item?.quality_of_treatment,
  doctor_encounter: item?.doctor_encounter,
  explanation_of_issue: item?.explanation_of_issue,
  waiting_time: item?.waiting_time,
});

/** The signed-in doctor's profile slug as ravi knows it (null when not a doctor). */
export const fetchMyDoctorSlug = async (): Promise<string | null> => {
  const { data } = await raviApisClient.get('/ravi/v1/doctors/me');
  const slug = typeof data?.slug === 'string' ? data.slug.trim() : '';
  return slug || null;
};

export const fetchDoctorReviews = async (offset: number): Promise<DoctorReviewsPage> => {
  const { data } = await raviApisClient.get('/ravi/v1/reviews', {
    params: { limit: REVIEWS_PAGE_SIZE, offset },
  });
  const raw: any[] = data?.list ?? data?.data ?? data?.reviews ?? (Array.isArray(data) ? data : []);
  const pageInfo = data?.pageInfo ?? data?.pagination ?? data?.meta ?? null;
  const items = raw
    .filter(item => !(item?.reply_to_feedback_id ?? item?.replyToFeedbackId ?? item?.parent_id))
    .map(normalizeReview)
    .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());
  return {
    items,
    rawCount: raw.length,
    isLastPage: pageInfo?.isLastPage ?? pageInfo?.is_last_page ?? (pageInfo?.has_more != null ? !pageInfo.has_more : undefined),
  };
};

export const fetchDoctorRate = async (slug: string) => {
  const { data } = await raviApisClient.get(`/ravi/v1/rate/doctor/${encodeURIComponent(slug)}`);
  return { rate: normalizeRateResponse(data) as Record<string, number> | null, total: data?.count_rates ?? data?.rates_count };
};

export const fetchAvgWaiting = async (slug: string): Promise<AvgWaitingItem[]> => {
  const { data } = await raviApisClient.get(`/ravi/v1/avg-waiting-time/doctors/${encodeURIComponent(slug)}`, {
    params: { page: 1, pageSize: 25 },
  });
  return data?.list ?? [];
};

export const fetchCenterName = async (centerId: string): Promise<string | null> => {
  const { data } = await raviApisClient.get('/ravi/v1/which-center', { params: { center_id: centerId } });
  return data?.center_name ?? null;
};

export const fetchAppointmentDate = async (bookId: string): Promise<string | null> => {
  const { data } = await raviApisClient.get('/ravi/v1/which-appointment', { params: { book_id: bookId } });
  return data?.date ?? null;
};

export const fetchSummaryText = async (slug: string): Promise<string | null> => {
  const { data } = await raviApisClient.get('/ravi/v1/summary-to-doc', { params: { slug }, headers: { 'Cache-Control': 'no-store' } });
  const output = Array.isArray(data) ? data[0]?.output : data?.output;
  return output ?? null;
};

/** null = the doctor is not in the insights pilot (403) or the card is unavailable. */
export const fetchInsights = async (): Promise<InsightsReport | null> => {
  try {
    const { data } = await raviApisClient.get('/ravi/v1/doctors/me/feedback-report', { validateStatus: s => s === 200 });
    const report = data?.report;
    return report && typeof report.message === 'string' ? report : null;
  } catch {
    return null;
  }
};

export const sendInsightsAction = async (action: 'try' | 'reply', text?: string) => {
  await raviApisClient.post('/ravi/v1/doctors/me/feedback-report/action', action === 'reply' ? { action, text } : { action });
};

/** AI first-pass of a «report this review» request. Throws with `.code`. */
export const submitObjectionAssessment = async (feedbackId: string, reason: string): Promise<string> => {
  try {
    const { data } = await raviApisClient.post(`/ravi/v1/feedbacks/${encodeURIComponent(feedbackId)}/objection-assessment`, { reason });
    return data?.data?.reply || '';
  } catch (error: any) {
    const wrapped: Error & { code?: string } = new Error(apiErrorMessage(error, 'ثبت گزارش ناموفق بود. لطفاً دوباره تلاش کنید.'));
    wrapped.code = error?.response?.data?.error?.code ?? undefined;
    throw wrapped;
  }
};

/** Doctor accepted the AI answer — audit trail only, never blocks the UI. */
export const submitObjectionAck = (feedbackId: string, reason: string, reply: string) =>
  raviApisClient.post(`/ravi/v1/feedbacks/${encodeURIComponent(feedbackId)}/objection-ack`, { reason, reply }).catch(() => undefined);

/** Doctor wants a human: opens a support ticket. Returns the ticket id when known. */
export const submitObjectionEscalation = async (feedbackId: string, reason: string, reply: string) => {
  try {
    const { data } = await raviApisClient.post(`/ravi/v1/feedbacks/${encodeURIComponent(feedbackId)}/objection-escalation`, { reason, reply });
    return data?.data?.id ?? null;
  } catch (error: any) {
    throw new Error(apiErrorMessage(error, 'ثبت درخواست بررسی ناموفق بود. لطفاً دوباره تلاش کنید.'));
  }
};

/** Used when the AI assessment pilot is off for this doctor: straight to a support ticket. */
export const submitLegacyReport = async (feedbackId: string, reason: string) => {
  try {
    const { data } = await raviApisClient.post(`/ravi/v1/feedbacks/${encodeURIComponent(feedbackId)}/objections`, { reason });
    return data?.data?.id ?? null;
  } catch (error: any) {
    throw new Error(apiErrorMessage(error, 'ثبت گزارش ناموفق بود. لطفاً دوباره تلاش کنید.'));
  }
};
