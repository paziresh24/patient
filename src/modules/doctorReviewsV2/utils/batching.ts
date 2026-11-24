/** First batch and every next one: 10 reviews. */
export const BATCH_SIZE = 10;
/** The next batch is requested when the 8th review of the last batch scrolls into view. */
export const TRIGGER_POSITION = 8;

/**
 * Index (0-based) of the shown review that, once seen, asks for the next batch.
 * null when there is nothing more to ask for (everything shown and the server has no more pages).
 */
export const triggerIndex = (shownCount: number, canLoadMore: boolean): number | null => {
  if (!canLoadMore || shownCount <= 0) return null;
  const lastBatchStart = Math.floor((shownCount - 1) / BATCH_SIZE) * BATCH_SIZE;
  return Math.min(lastBatchStart + TRIGGER_POSITION - 1, shownCount - 1);
};

export const nextLimit = (limit: number) => limit + BATCH_SIZE;

/**
 * The filtered list is shorter than the limit but the server still has pages:
 * keep paging until a batch can be filled (a narrow filter may match nothing on the first pages).
 */
export const needsServerPage = (filteredCount: number, limit: number, hasNextPage: boolean) => hasNextPage && filteredCount < limit;

export const canLoadMore = (filteredCount: number, limit: number, hasNextPage: boolean) => filteredCount > limit || hasNextPage;
