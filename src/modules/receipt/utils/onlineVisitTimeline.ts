export type OnlineVisitTimelineState = 'awaiting' | 'in_visit' | 'visited';

interface TimelineBookDetails {
  is_deleted?: boolean;
  book_status?: string;
  is_book_request?: boolean;
}

/**
 * Maps receipt book details to the online-visit acceptance timeline state.
 * Returns null when the legacy status header must stay (deleted / requested
 * books, or details not loaded yet). A fresh book with no terminal status is
 * "awaiting". NOTE: online visits have no start-time expiry — the chat window
 * stays open for 3 days — so the API's 'expired' status is ignored and the
 * booking keeps showing its real state (e.g. awaiting acceptance).
 */
export function getOnlineVisitTimelineState(book: TimelineBookDetails | undefined): OnlineVisitTimelineState | null {
  if (!book || book.is_deleted || book.is_book_request) {
    return null;
  }
  if (book.book_status === 'visited') return 'visited';
  if (book.book_status === 'not_visited') return 'in_visit';
  return 'awaiting';
}
