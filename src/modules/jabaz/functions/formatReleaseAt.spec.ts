import { formatReleaseAt } from './formatReleaseAt';

describe('formatReleaseAt', () => {
  const now = new Date('2026-10-22T10:00:00'); // Thursday

  it('shows weekday + date, clock and how many days away', () => {
    expect(formatReleaseAt('2026-10-24T08:00:00', now)).toEqual({ day: 'شنبه ۲ آبان', weekday: 'شنبه', clock: '۰۸:۰۰', relative: '۲ روز دیگر' });
  });

  it('says today / tomorrow for near releases', () => {
    expect(formatReleaseAt('2026-10-22T18:30:00', now)?.relative).toBe('امروز');
    expect(formatReleaseAt('2026-10-23T08:00:00', now)?.relative).toBe('فردا');
  });

  it('returns null for missing, invalid or past times', () => {
    expect(formatReleaseAt(null, now)).toBeNull();
    expect(formatReleaseAt('not a date', now)).toBeNull();
    expect(formatReleaseAt('2026-10-21T08:00:00', now)).toBeNull();
  });
});
