export type OnlineVisitTimelineState = 'awaiting' | 'in_visit' | 'visited';

interface TimelineBookDetails {
  is_deleted?: boolean;
  book_status?: string;
  is_book_request?: boolean;
}

/**
 * Maps receipt book details to the online-visit acceptance timeline state.
 * Returns null when the legacy status header must stay (deleted / expired /
 * requested books, or details not loaded yet). A fresh book with no terminal
 * status is "awaiting" — the same branch that today renders «نوبت شما با
 * موفقیت ثبت شد».
 */
export function getOnlineVisitTimelineState(book: TimelineBookDetails | undefined): OnlineVisitTimelineState | null {
  if (!book || book.is_deleted || book.is_book_request || book.book_status === 'expired') {
    return null;
  }
  if (book.book_status === 'visited') return 'visited';
  if (book.book_status === 'not_visited') return 'in_visit';
  return 'awaiting';
}
