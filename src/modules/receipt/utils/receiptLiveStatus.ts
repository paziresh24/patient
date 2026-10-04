interface ReceiptLiveStatusBook {
  book_time?: number; // seconds
  is_deleted?: boolean;
  is_book_request?: boolean; // pending requests still poll — approval flips the UI
  book_status?: string;
}

/**
 * How often the open receipt page should refetch booking details so status
 * changes (doctor admission, visit completion, request approval) show up
 * without a manual refresh. React-query's refetchInterval callback consumes
 * the result. Only `is_deleted` counts as terminal here — polling itself
 * stops once nothing can change anymore.
 */
export const RECEIPT_LIVE_STATUS_INTERVAL_MS = 30_000;

const GENTLE_INTERVAL_MS = 5 * 60 * 1000;
const NEAR_VISIT_WINDOW_SECONDS = 2 * 60 * 60; // doctors admit up to 2h early
const VISIT_WINDOW_GRACE_SECONDS = 24 * 60 * 60; // late visits still land here

export function getReceiptLiveStatusIntervalMs(
  book: ReceiptLiveStatusBook | undefined,
  now: number = Date.now(),
): number | false {
  if (!book?.book_time) return false;
  if (book.is_deleted) return false;
  if (book.book_status === 'visited' || book.book_status === 'expired') return false;

  const secondsUntilVisit = book.book_time - now / 1000;
  if (secondsUntilVisit < -VISIT_WINDOW_GRACE_SECONDS) return false;
  if (secondsUntilVisit <= NEAR_VISIT_WINDOW_SECONDS) return RECEIPT_LIVE_STATUS_INTERVAL_MS;
  return GENTLE_INTERVAL_MS;
}
