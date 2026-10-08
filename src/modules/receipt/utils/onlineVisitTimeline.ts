export type OnlineVisitTimelineState = 'awaiting' | 'in_visit' | 'visited';

interface TimelineBookDetails {
  is_deleted?: boolean;
  book_status?: string;
  is_book_request?: boolean;
  /** 1 = doctor accepted but the visit is not closed; 2 = visit finished. */
  paziresh_status?: number;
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
  if (book.book_status === 'visited') {
    // the API also returns 'visited' once the start time has passed with came
    // pressed — that is NOT a finished visit. Only paziresh_status=2 means «ویزیت شد».
    if (book.paziresh_status === 1) return 'in_visit';
    return 'visited';
  }
  // patient-API 'not_visited' means the doctor has NOT accepted yet (raw book_status=1)
  return 'awaiting';
}
