import { noteServerDate, offsetFromDateHeader, resetServerClock, serverNow } from './serverClock';

describe('the queue service clock', () => {
  beforeEach(() => resetServerClock());

  it('reads the offset from the Date header, against the middle of the round trip', () => {
    const sentAt = Date.parse('2026-10-22T10:00:00.000Z');
    // the server is five minutes ahead; the answer took 200 ms
    const header = new Date(sentAt + 5 * 60_000).toUTCString();
    expect(offsetFromDateHeader(header, sentAt, sentAt + 200)).toBe(5 * 60_000 + 500 - 100);
  });

  it('says nothing for a missing or broken header, or a round trip too slow to tell', () => {
    expect(offsetFromDateHeader(null, 0, 10)).toBeNull();
    expect(offsetFromDateHeader('not a date', 0, 10)).toBeNull();
    expect(offsetFromDateHeader(new Date().toUTCString(), 0, 60_000)).toBeNull();
    expect(offsetFromDateHeader(new Date().toUTCString(), 10, 0)).toBeNull();
  });

  it('moves «now» by a clock that is off, and ignores the header’s one-second rounding', () => {
    const now = Date.now();
    noteServerDate(new Date(now).toUTCString(), now, now + 100);
    expect(Math.abs(serverNow() - Date.now())).toBeLessThan(50);
    noteServerDate(new Date(now - 3 * 60_000).toUTCString(), now, now + 100);
    expect(Math.round((serverNow() - Date.now()) / 1000)).toBe(-180);
  });
});
