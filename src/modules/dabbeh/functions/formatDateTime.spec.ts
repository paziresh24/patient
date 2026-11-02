import { formatClock, formatDate, formatOfferVisit, formatVisit } from './formatDateTime';

describe('visit and deadline times, in Tehran time', () => {
  it('shows the clinic’s time (+03:30) whatever the device time zone is', () => {
    // 06:50 UTC = 10:20 in Tehran
    expect(formatClock('2026-10-20T06:50:00.000Z')).toBe('۱۰:۲۰');
    // 21:00 UTC is already the next day in Tehran (00:30)
    expect(formatClock('2026-10-20T21:00:00.000Z')).toBe('۰۰:۳۰');
    expect(formatDate('2026-10-20T21:00:00.000Z')).toBe(formatDate('2026-10-21T08:00:00.000Z'));
    expect(formatVisit('2026-10-20T06:50:00.000Z')).toContain('ساعت ۱۰:۲۰');
    expect(formatVisit(undefined)).toBe('');
  });

  it('a slot without a time shows the clinic’s own wording, never the hold’s deadline', () => {
    expect(formatOfferVisit({ visitLabel: 'فردا ساعت 10:20' })).toBe('فردا ساعت ۱۰:۲۰');
    expect(formatOfferVisit({ visitAt: '2026-10-20T06:50:00.000Z', visitLabel: 'x' })).toContain('۱۰:۲۰');
    expect(formatOfferVisit(undefined)).toBe('');
  });
});
