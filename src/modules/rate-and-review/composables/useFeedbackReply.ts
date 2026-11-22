import { useQuery } from '@tanstack/react-query';
import { fetchFeedbackReply } from '../api';

export const FEEDBACK_REPLY_KEY = (doctorSlug?: string, feedbackId?: string) =>
  ['ravi', 'feedbackReply', doctorSlug ?? '', feedbackId ?? ''] as const;

/** ownerUserId (opt-in) keeps only replies written by that user — the doctor dashboard passes the doctor's id. */
export const useFeedbackReply = (doctorSlug?: string, feedbackId?: string, ownerUserId?: string) =>
  useQuery(
    [...FEEDBACK_REPLY_KEY(doctorSlug, feedbackId), ownerUserId ?? ''],
    () => fetchFeedbackReply(doctorSlug!, feedbackId!, ownerUserId),
    { enabled: Boolean(doctorSlug && feedbackId), staleTime: 60_000, retry: 0 },
  );
