import { getOnlineVisitTimelineState } from './onlineVisitTimeline';

describe('getOnlineVisitTimelineState', () => {
  it('returns awaiting for a freshly booked online visit (no terminal status)', () => {
    expect(getOnlineVisitTimelineState({ book_status: undefined })).toBe('awaiting');
    expect(getOnlineVisitTimelineState({})).toBe('awaiting');
  });

  it('patient-API not_visited means NOT accepted yet → awaiting', () => {
    expect(getOnlineVisitTimelineState({ book_status: 'not_visited', paziresh_status: 1 })).toBe('awaiting');
  });

  it('returns visited for a visited book', () => {
    expect(getOnlineVisitTimelineState({ book_status: 'visited' })).toBe('visited');
  });

  it('treats an expired online visit as still awaiting (3-day window, no expiry)', () => {
    expect(getOnlineVisitTimelineState({ book_status: 'expired' })).toBe('awaiting');
  });

  it('returns null for deleted and requested books to keep the legacy header', () => {
    expect(getOnlineVisitTimelineState({ is_deleted: true })).toBeNull();
    expect(getOnlineVisitTimelineState({ is_book_request: true })).toBeNull();
  });

  it('returns null when receipt details are not loaded yet', () => {
    expect(getOnlineVisitTimelineState(undefined)).toBeNull();
  });
});

describe('paziresh_status disambiguation (API visited-izes by time)', () => {
  it('paziresh_status=1 + visited → in_visit (came pressed, visit not closed)', () => {
    expect(getOnlineVisitTimelineState({ book_status: 'visited', paziresh_status: 1 })).toBe('in_visit');
  });

  it('paziresh_status=2 + visited → visited (real finished visit)', () => {
    expect(getOnlineVisitTimelineState({ book_status: 'visited', paziresh_status: 2 })).toBe('visited');
  });

  it('visited without the new field keeps the legacy behaviour (visited)', () => {
    expect(getOnlineVisitTimelineState({ book_status: 'visited' })).toBe('visited');
  });
});
