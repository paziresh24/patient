import {
  buildOnlineVisitCtaText,
  dayPeriodFa,
  describeOnlineVisitStartFa,
  formatJalaliDayMonthFa,
  onlineVisitCtaButtonProps,
} from './formatOnlineVisitApproxTime';

/** Tehran wall clock → ms. 2026-09-30 is a Wednesday (8 مهر). */
const at = (date: string, hour: number, minute = 0) =>
  Date.parse(`${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+03:30`);
const WED = '2026-09-30';
const THU = '2026-10-01';
const SAT = '2026-10-03';

describe('dayPeriodFa', () => {
  it.each([
    [0, 'بامداد'],
    [4, 'بامداد'],
    [5, 'صبح'],
    [11, 'صبح'],
    [12, 'ظهر'],
    [13, 'ظهر'],
    [14, 'عصر'],
    [17, 'عصر'],
    [19, 'عصر'],
    [20, 'شب'],
    [23, 'شب'],
  ])('%i → %s', (hour, label) => {
    expect(dayPeriodFa(hour)).toBe(label);
  });
});

describe('formatJalaliDayMonthFa', () => {
  it('day and month name, latin digits, no ماه suffix', () => {
    expect(formatJalaliDayMonthFa(at('2026-10-12', 10))).toBe('20 مهر');
  });
});

describe('describeOnlineVisitStartFa (display time already buffered)', () => {
  it('under an hour: minutes from now, rounded up to 5', () => {
    expect(describeOnlineVisitStartFa(at(WED, 14, 20), at(WED, 14, 2))).toBe('حدود 20 دقیقه دیگر');
    expect(describeOnlineVisitStartFa(at(WED, 14, 55), at(WED, 14, 0))).toBe('حدود 55 دقیقه دیگر');
  });

  it('today: 12-hour clock with the part of day', () => {
    expect(describeOnlineVisitStartFa(at(WED, 15, 30), at(WED, 9))).toBe('امروز حدود 3:30 عصر');
    expect(describeOnlineVisitStartFa(at(WED, 12, 0), at(WED, 9))).toBe('امروز حدود 12 ظهر');
    expect(describeOnlineVisitStartFa(at(WED, 10, 45), at(WED, 8))).toBe('امروز حدود 10:45 صبح');
    expect(describeOnlineVisitStartFa(at(WED, 18, 0), at(WED, 9))).toBe('امروز حدود 6 عصر');
  });

  it('tonight: «امشب» without repeating «شب», 12-hour clock (the reported «22:15 شب امشب»)', () => {
    expect(describeOnlineVisitStartFa(at(WED, 22, 15), at(WED, 17))).toBe('امشب حدود 10:15');
  });

  it('past midnight while it is still evening now: tonight, «بامداد»', () => {
    expect(describeOnlineVisitStartFa(at(THU, 0, 30), at(WED, 22, 0))).toBe('امشب حدود 12:30 بامداد');
    expect(describeOnlineVisitStartFa(at(THU, 1, 15), at(WED, 23, 0))).toBe('امشب حدود 1:15 بامداد');
  });

  it('small hours of today, seen from the small hours: tonight', () => {
    expect(describeOnlineVisitStartFa(at(THU, 3, 0), at(THU, 1, 0))).toBe('امشب حدود 3 بامداد');
  });

  it('tomorrow', () => {
    expect(describeOnlineVisitStartFa(at(THU, 9, 0), at(WED, 16))).toBe('فردا حدود 9 صبح');
    expect(describeOnlineVisitStartFa(at(THU, 21, 0), at(WED, 16))).toBe('فردا شب حدود 9');
    // past midnight but seen from the morning: that is tomorrow's small hours, not tonight
    expect(describeOnlineVisitStartFa(at(THU, 2, 0), at(WED, 10))).toBe('فردا حدود 2 بامداد');
  });

  it('within a week: weekday', () => {
    expect(describeOnlineVisitStartFa(at(SAT, 10, 0), at(WED, 16))).toBe('شنبه حدود 10 صبح');
    expect(describeOnlineVisitStartFa(at(SAT, 20, 30), at(WED, 16))).toBe('شنبه شب حدود 8:30');
  });

  it('a week or more: Jalali date', () => {
    expect(describeOnlineVisitStartFa(at('2026-10-12', 10, 0), at(WED, 16))).toBe('20 مهر حدود 10 صبح');
  });
});

describe('buildOnlineVisitCtaText', () => {
  it('no slot → the plain CTA', () => {
    expect(buildOnlineVisitCtaText(null)).toBe('شروع ویزیت آنلاین');
  });

  it('applies the patient buffer (+15m, then up to 5m) before describing', () => {
    // 21:57 → 22:12 → 22:15
    expect(buildOnlineVisitCtaText(at(WED, 21, 57), at(WED, 17))).toBe('شروع ویزیت آنلاین امشب حدود 10:15');
    // 15:30 → 15:45
    expect(buildOnlineVisitCtaText(at(WED, 15, 30), at(WED, 14))).toBe('شروع ویزیت آنلاین امروز حدود 3:45 عصر');
  });

  it('a slot already in the past counts from now', () => {
    // now 14:02 → 14:17 → 14:20: 18 minutes away → «20 دقیقه»
    expect(buildOnlineVisitCtaText(at(WED, 13, 0), at(WED, 14, 2))).toBe('شروع ویزیت آنلاین حدود 20 دقیقه دیگر');
  });

  it('never says «شب امشب» or a 24-hour clock', () => {
    for (let h = 0; h < 24; h++) {
      for (const nowH of [0, 8, 13, 18, 23]) {
        const text = buildOnlineVisitCtaText(at(THU, h, 10), at(THU, nowH, 0));
        expect(text).not.toMatch(/شب امشب|امشب.*شب$/);
        // 12-hour clock: never 13–23 or 0 after «حدود» («حدود 25 دقیقه دیگر» is minutes, not a clock)
        expect(text).not.toMatch(/حدود (1[3-9]|2\d|0)(:|\s(?!دقیقه)|$)/);
      }
    }
  });
});

describe('onlineVisitCtaButtonProps', () => {
  it('leaves the original Plasmic CTA until first-available time exists', () => {
    expect(onlineVisitCtaButtonProps(null)).toBeUndefined();
  });

  it('overrides the CTA once a slot time exists', () => {
    expect(onlineVisitCtaButtonProps(at(WED, 15, 30), at(WED, 14))).toEqual({
      children2: 'شروع ویزیت آنلاین امروز حدود 3:45 عصر',
    });
  });
});
