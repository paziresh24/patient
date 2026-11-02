import {
  applyOnlineVisitPatientDisplayBufferMs,
  formatOnlineVisitPatientBookTime,
} from './onlineVisitPatientDisplayTime';

const tehranMs = (hour: number, minute: number, second = 0) =>
  Date.parse(
    `2099-08-29T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}+03:30`,
  );

const tehranClock = (ms: number) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tehran',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(part => part.type === type)?.value ?? 0);
  return { hour: read('hour'), minute: read('minute') };
};

describe('applyOnlineVisitPatientDisplayBufferMs', () => {
  it('ceils to the next 5-minute mark without adding any buffer', () => {
    expect(tehranClock(applyOnlineVisitPatientDisplayBufferMs(tehranMs(20, 1)))).toEqual({ hour: 20, minute: 5 });
    expect(tehranClock(applyOnlineVisitPatientDisplayBufferMs(tehranMs(20, 14)))).toEqual({ hour: 20, minute: 15 });
    expect(tehranClock(applyOnlineVisitPatientDisplayBufferMs(tehranMs(20, 27)))).toEqual({ hour: 20, minute: 30 });
    expect(tehranClock(applyOnlineVisitPatientDisplayBufferMs(tehranMs(20, 57)))).toEqual({ hour: 21, minute: 0 });
  });

  it('keeps a time already on a five-minute mark', () => {
    expect(tehranClock(applyOnlineVisitPatientDisplayBufferMs(tehranMs(20, 0)))).toEqual({ hour: 20, minute: 0 });
    expect(tehranClock(applyOnlineVisitPatientDisplayBufferMs(tehranMs(15, 30)))).toEqual({ hour: 15, minute: 30 });
  });

  it('seconds past a five-minute mark go up to the next mark', () => {
    expect(tehranClock(applyOnlineVisitPatientDisplayBufferMs(tehranMs(20, 0, 30)))).toEqual({ hour: 20, minute: 5 });
  });
});

describe('formatOnlineVisitPatientBookTime', () => {
  it('ceils jalali date+time strings to 5 minutes', () => {
    expect(formatOnlineVisitPatientBookTime('۱۴۰۵/۰۶/۰۵ ۲۰:۰۰')).toBe(
      'حدود 20:00 - 1405/06/05',
    );
    expect(formatOnlineVisitPatientBookTime('1405/06/05 20:14')).toBe(
      'حدود 20:15 - 1405/06/05',
    );
    expect(formatOnlineVisitPatientBookTime('ساعت ۲۰:۲۷ - ۱۴۰۵/۰۶/۰۵')).toBe(
      'حدود 20:30 - 1405/06/05',
    );
    expect(formatOnlineVisitPatientBookTime('حدود ۲۰:۵۷ - ۱۴۰۵/۰۶/۰۵')).toBe(
      'حدود 21:00 - 1405/06/05',
    );
  });

  it('keeps the approx prefix as is when the time cannot be parsed', () => {
    expect(formatOnlineVisitPatientBookTime('بزودی')).toBe('حدود بزودی');
  });

  it('returns empty for empty input', () => {
    expect(formatOnlineVisitPatientBookTime('')).toBe('');
    expect(formatOnlineVisitPatientBookTime(null)).toBe('');
    expect(formatOnlineVisitPatientBookTime(undefined)).toBe('');
  });
});
