import { nextReleaseAt } from './buildDabbehFullSaman';

describe('nextReleaseAt (Tehran time, whatever the device zone)', () => {
  it('tomorrow in Tehran at 07:45 when the doctor announced no clock', () => {
    // 01:30 on the 22nd in Tehran (still the 21st in UTC): tomorrow is the 23rd
    expect(nextReleaseAt(null, new Date('2026-10-21T22:00:00Z'))).toBe('2026-10-23T04:15:00.000Z');
  });

  it('tomorrow at the doctor’s own Tehran clock', () => {
    // 18:30 Tehran = 15:00 UTC
    expect(nextReleaseAt('2026-10-20T15:00:00Z', new Date('2026-10-22T10:00:00Z'))).toBe('2026-10-23T15:00:00.000Z');
  });

  it('a bare date (00:00 Tehran) is not a clock', () => {
    expect(nextReleaseAt('2026-10-19T20:30:00Z', new Date('2026-10-22T10:00:00Z'))).toBe('2026-10-23T04:15:00.000Z');
  });
});
