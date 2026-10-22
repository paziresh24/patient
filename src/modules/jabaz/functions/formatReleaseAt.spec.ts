import { formatReleaseAt, formatReleaseLine } from './formatReleaseAt';

describe('formatReleaseLine', () => {
  const now = new Date('2026-10-22T10:00:00');

  it('reads like the profile card', () => {
    expect(formatReleaseLine('2026-10-23T07:45:00', now)).toBe('فردا ساعت ۰۷:۴۵');
    expect(formatReleaseLine('2026-10-22T18:30:00', now)).toBe('امروز ساعت ۱۸:۳۰');
    expect(formatReleaseLine('2026-10-24T08:00:00', now)).toBe('شنبه ۲ آبان ساعت ۰۸:۰۰');
  });

  it('a kept time that has passed moves on to the next day at the same clock (daily)', () => {
    expect(formatReleaseLine('2026-10-20T07:45:00', now)).toBeNull();
    expect(formatReleaseLine('2026-10-20T07:45:00', now, { daily: true })).toBe('فردا ساعت ۰۷:۴۵');
    expect(formatReleaseLine('2026-10-21T18:30:00', now, { daily: true })).toBe('امروز ساعت ۱۸:۳۰');
  });

  it('nothing for a missing or invalid time', () => {
    expect(formatReleaseLine(null, now)).toBeNull();
    expect(formatReleaseLine('not a date', now, { daily: true })).toBeNull();
  });
});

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
