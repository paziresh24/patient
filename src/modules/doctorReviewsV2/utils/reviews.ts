import { computeCardRate, isLowRating } from '@/modules/doctorReviews/utils/rating';
import type { ReviewV2 } from '../types';

export const ONLINE_CENTER_ID = '5532';

type Raw = Record<string, any>;

const num = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

const str = (value: unknown) => (value != null && value !== '' ? String(value) : undefined);

/** A row that answers another review (the doctor dashboard list returns replies mixed in). */
export const replyParentId = (raw: Raw) => str(raw?.reply_to_feedback_id ?? raw?.replyToFeedbackId ?? raw?.parent_id);

export const mapReview = (raw: Raw): ReviewV2 => {
  const description = String(raw?.description ?? raw?.comment ?? '').trim();
  // the server's own average first; the sub-score mean only when it is missing
  const rating = num(raw?.avg_rate_value) ?? computeCardRate(raw) ?? null;
  const low = isLowRating(raw);
  const centerId = str(raw?.center_id ?? raw?.centerId);
  const waiting = raw?.waiting_time;
  return {
    id: String(raw?.Id ?? raw?.id ?? raw?.feedback_id ?? ''),
    userId: str(raw?.user_id ?? raw?.userId),
    displayName: str(raw?.user_display_name)?.trim(),
    rating,
    description,
    createdAt: raw?.created_at ?? raw?.createdAt ?? undefined,
    centerId,
    centerName: str(raw?.center_name ?? raw?.centerName),
    isOnline: centerId === ONLINE_CENTER_ID,
    isLowRating: low,
    isPrivate: low || description === '',
    waitingTime: waiting != null && waiting !== '' && Number.isFinite(Number(waiting)) ? Math.round(Number(waiting)) : undefined,
    scores: { quality: num(raw?.quality_of_treatment), encounter: num(raw?.doctor_encounter), explanation: num(raw?.explanation_of_issue) },
  };
};

/** Reviews of one API page (replies and deleted rows dropped, duplicates removed, order kept). */
export const mapReviewRows = (rows: Raw[]): ReviewV2[] => {
  const seen = new Set<string>();
  const out: ReviewV2[] = [];
  for (const raw of rows) {
    if (replyParentId(raw) || Number(raw?.delete) === 1) continue;
    const review = mapReview(raw);
    if (!review.id || seen.has(review.id)) continue;
    seen.add(review.id);
    out.push(review);
  }
  return out;
};

/** Pages concatenated, same review never twice (a new review shifts offsets between pages). */
export const mergeReviewPages = (pages: ReviewV2[][]): ReviewV2[] => {
  const seen = new Set<string>();
  return pages.flat().filter(review => (seen.has(review.id) ? false : (seen.add(review.id), true)));
};

/** Wait tag on the card: only when the patient waited more than 30 minutes. */
export const WAIT_LABELS: Record<number, string> = {
  0: 'انتظار کمتر از نیم‌ساعت',
  1: 'انتظار ۳۰ تا ۶۰ دقیقه',
  2: 'انتظار ۱ تا ۲ ساعت',
  3: 'انتظار بیش از ۲ ساعت',
};

export const waitLabel = (waitingTime?: number) => (waitingTime == null ? null : WAIT_LABELS[Math.min(3, Math.max(0, waitingTime))]);

export const waitFlag = (waitingTime?: number) => (waitingTime != null && waitingTime > 0 ? waitLabel(waitingTime) : null);

/** Tags of the score details (shown when the card is expanded). Fractions are over 5. */
export const scoreTags = (review: ReviewV2, toFa: (value: string | number) => string): string[] => {
  const tags: string[] = [];
  const add = (label: string, value?: number) => value != null && tags.push(`${label} ${toFa(value)}/${toFa(5)}`);
  add('برخورد پزشک', review.scores.encounter);
  add('رسیدگی و مسیر درمان', review.scores.quality);
  add('توضیح درمان و بیماری', review.scores.explanation);
  const wait = waitLabel(review.waitingTime);
  if (wait) tags.push(wait);
  return tags;
};
