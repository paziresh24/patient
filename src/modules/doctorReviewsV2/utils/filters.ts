import type { ReviewFilters, ReviewV2 } from '../types';

export const hasActiveMenuFilter = (f: ReviewFilters) => f.online || f.inPerson || f.lowRating || f.withText;

/**
 * `answered` = feedback ids the doctor replied to; `resolved` = ids whose reply lookup finished.
 * «بدون پاسخ» only lists reviews that are resolved and not answered, so a card never flickers in and out.
 */
export const applyFilters = (
  reviews: ReviewV2[],
  filters: ReviewFilters,
  answered: ReadonlySet<string>,
  resolved: ReadonlySet<string>,
): ReviewV2[] =>
  reviews.filter(review => {
    if (filters.answer === 'unanswered' && !(resolved.has(review.id) && !answered.has(review.id))) return false;
    // both visit types picked = no restriction
    if (filters.online !== filters.inPerson && (filters.online ? !review.isOnline : review.isOnline)) return false;
    if (filters.lowRating && !review.isLowRating) return false;
    if (filters.withText && !review.description) return false;
    return true;
  });

export const countUnanswered = (reviews: ReviewV2[], answered: ReadonlySet<string>, resolved: ReadonlySet<string>) =>
  reviews.reduce((n, review) => (resolved.has(review.id) && !answered.has(review.id) ? n + 1 : n), 0);
