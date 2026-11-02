import {
  PENDING_BOOKING_KEY,
  PENDING_BOOKING_TTL_MS,
  clearPendingBooking,
  findBookedAppointment,
  readPendingBookings,
  savePendingBooking,
  type PendingBooking,
} from './pendingBooking';

const record = (over: Partial<PendingBooking> = {}): PendingBooking => ({
  offerId: 5,
  slug: 'دکتر-محمد-محمدی-125',
  centerId: 'c1',
  visitAt: '2026-10-20T06:50:00.000Z',
  requestCode: 'rc-1',
  savedAt: new Date().toISOString(),
  ...over,
});

// 2026-10-20T06:50:00Z in unix seconds, as «نوبت‌های من» lists it (`from`)
const FROM = Date.parse('2026-10-20T06:50:00.000Z') / 1000;

describe('pending booking record', () => {
  beforeEach(() => window.localStorage.clear());

  it('is saved under its own key, one per offer, and keeps a book id already known', () => {
    savePendingBooking(record({ bookId: 'b1' }));
    savePendingBooking(record({ requestCode: 'rc-2' }));
    savePendingBooking(record({ offerId: 6 }));
    expect(JSON.parse(window.localStorage.getItem(PENDING_BOOKING_KEY)!)).toHaveLength(2);
    expect(readPendingBookings().find(item => item.offerId === 5)).toMatchObject({ requestCode: 'rc-2', bookId: 'b1' });
  });

  it('is cleared per offer, or all at once', () => {
    savePendingBooking(record());
    savePendingBooking(record({ offerId: 6 }));
    clearPendingBooking(5);
    expect(readPendingBookings().map(item => item.offerId)).toEqual([6]);
    clearPendingBooking();
    expect(window.localStorage.getItem(PENDING_BOOKING_KEY)).toBeNull();
  });

  it('forgets old records and ignores what it cannot read', () => {
    savePendingBooking(record({ savedAt: new Date(Date.now() - PENDING_BOOKING_TTL_MS - 1000).toISOString() }));
    expect(readPendingBookings()).toEqual([]);
    window.localStorage.setItem(PENDING_BOOKING_KEY, '{not json');
    expect(readPendingBookings()).toEqual([]);
    window.localStorage.setItem(PENDING_BOOKING_KEY, JSON.stringify([{ offerId: 'x' }]));
    expect(readPendingBookings()).toEqual([]);
  });
});

describe('finding the held slot in «نوبت‌های من»', () => {
  const target = { centerId: 'c1', visitAt: '2026-10-20T06:50:00.000Z' };

  it('matches the same center at the same time (to the minute)', () => {
    expect(findBookedAppointment(target, [{ book_id: 'b9', center: { id: 'c1' }, from: FROM }])).toBe('b9');
    expect(findBookedAppointment(target, [{ book_id: 7, center_id: 'c1', from: String(FROM + 30) }])).toBe('7');
    // the list's time in milliseconds
    expect(findBookedAppointment(target, [{ book_id: 'b8', center_id: 'c1', from: FROM * 1000 }])).toBe('b8');
  });

  it('never matches another center, another time, a deleted booking or a slot without a time', () => {
    expect(findBookedAppointment(target, [{ book_id: 'b1', center: { id: 'c2' }, from: FROM }])).toBeNull();
    expect(findBookedAppointment(target, [{ book_id: 'b2', center: { id: 'c1' }, from: FROM + 600 }])).toBeNull();
    expect(findBookedAppointment(target, [{ book_id: 'b3', center: { id: 'c1' }, from: FROM, delete: 1 }])).toBeNull();
    expect(findBookedAppointment(target, [{ center: { id: 'c1' }, from: FROM }])).toBeNull();
    expect(findBookedAppointment({ centerId: 'c1' }, [{ book_id: 'b4', center: { id: 'c1' }, from: FROM }])).toBeNull();
    expect(findBookedAppointment(target, [])).toBeNull();
  });
});
