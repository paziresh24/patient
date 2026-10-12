import { getReceiptLiveStatusIntervalMs } from './receiptLiveStatus';

const MINUTE = 60;
const HOUR = 60 * 60;
const DAY = 24 * HOUR;
const NOW = 1_800_000_000_000; // fixed "current time" in ms
const NOW_S = NOW / 1000;

describe('getReceiptLiveStatusIntervalMs', () => {
  it('does not poll before receipt details are loaded', () => {
    expect(getReceiptLiveStatusIntervalMs(undefined, NOW)).toBe(false);
    expect(getReceiptLiveStatusIntervalMs({}, NOW)).toBe(false);
  });

  it('does not poll once the book reached a terminal state', () => {
    expect(getReceiptLiveStatusIntervalMs({ book_time: NOW_S - HOUR, book_status: 'visited' }, NOW)).toBe(false);
    expect(getReceiptLiveStatusIntervalMs({ book_time: NOW_S + DAY, book_status: 'expired' }, NOW)).toBe(false);
    expect(getReceiptLiveStatusIntervalMs({ book_time: NOW_S + DAY, is_deleted: true }, NOW)).toBe(false);
  });

  it('keeps polling while the doctor has admitted but the visit is not done (not_visited)', () => {
    expect(getReceiptLiveStatusIntervalMs({ book_time: NOW_S + MINUTE, book_status: 'not_visited' }, NOW)).toBe(30_000);
  });

  it('keeps polling for a pending booking request until it is approved or rejected', () => {
    expect(getReceiptLiveStatusIntervalMs({ book_time: NOW_S + DAY, is_book_request: true }, NOW)).toBe(5 * 60 * 1000);
  });

  it('polls live around the visit window (close before and after book_time)', () => {
    expect(getReceiptLiveStatusIntervalMs({ book_time: NOW_S + 2 * HOUR }, NOW)).toBe(30_000);
    expect(getReceiptLiveStatusIntervalMs({ book_time: NOW_S + MINUTE }, NOW)).toBe(30_000);
    expect(getReceiptLiveStatusIntervalMs({ book_time: NOW_S - HOUR }, NOW)).toBe(30_000);
  });

  it('polls gently while the visit is still far away', () => {
    expect(getReceiptLiveStatusIntervalMs({ book_time: NOW_S + DAY }, NOW)).toBe(5 * 60 * 1000);
  });

  it('stops polling long after the visit time has passed', () => {
    expect(getReceiptLiveStatusIntervalMs({ book_time: NOW_S - DAY - MINUTE }, NOW)).toBe(false);
  });
});
