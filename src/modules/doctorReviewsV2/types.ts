export interface ReviewScores {
  quality?: number;
  encounter?: number;
  explanation?: number;
}

/** One patient review as the doctor panel shows it (replies are separate rows in the API and are not part of this). */
export interface ReviewV2 {
  id: string;
  userId?: string;
  displayName?: string;
  /** Overall stars, 1-5 (null when the patient left no sub-scores). */
  rating: number | null;
  description: string;
  createdAt?: string;
  centerId?: string;
  centerName?: string;
  /** Online visit (center 5532) vs. in-person. */
  isOnline: boolean;
  /** Visible to the doctor only: low score or a score without text. */
  isPrivate: boolean;
  isLowRating: boolean;
  /** ravi waiting_time bucket: 0 under 30 min, 1 30-60, 2 1-2 h, 3 over 2 h. */
  waitingTime?: number;
  scores: ReviewScores;
}

export interface ReviewReply {
  id: string;
  description: string;
  createdAt?: string;
}

export type AnswerFilter = 'all' | 'unanswered';

export interface ReviewFilters {
  answer: AnswerFilter;
  online: boolean;
  inPerson: boolean;
  lowRating: boolean;
  withText: boolean;
}

export const DEFAULT_FILTERS: ReviewFilters = {
  answer: 'all',
  online: false,
  inPerson: false,
  lowRating: false,
  withText: false,
};

export interface CenterWait {
  centerId: string;
  minutes: number | null;
}
