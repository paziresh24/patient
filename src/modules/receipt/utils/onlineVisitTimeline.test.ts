import { getOnlineVisitTimelineState } from './onlineVisitTimeline';

describe('getOnlineVisitTimelineState', () => {
  it('returns awaiting for a freshly booked online visit (no terminal status)', () => {
    expect(getOnlineVisitTimelineState({ book_status: undefined })).toBe('awaiting');
    expect(getOnlineVisitTimelineState({})).toBe('awaiting');
  });

  it('returns in_visit when the doctor marked came (not_visited)', () => {
    expect(getOnlineVisitTimelineState({ book_status: 'not_visited' })).toBe('in_visit');
  });

  it('returns visited for a visited book', () => {
    expect(getOnlineVisitTimelineState({ book_status: 'visited' })).toBe('visited');
  });

  it('returns null for deleted, expired and requested books to keep the legacy header', () => {
    expect(getOnlineVisitTimelineState({ is_deleted: true })).toBeNull();
    expect(getOnlineVisitTimelineState({ book_status: 'expired' })).toBeNull();
    expect(getOnlineVisitTimelineState({ is_book_request: true })).toBeNull();
  });

  it('returns null when receipt details are not loaded yet', () => {
    expect(getOnlineVisitTimelineState(undefined)).toBeNull();
  });
});
