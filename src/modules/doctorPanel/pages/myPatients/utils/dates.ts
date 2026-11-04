import moment from 'jalali-moment';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export const fromPersianNumber = (value: string | number): string =>
  String(value)
    .replace(/[۰-۹]/g, d => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));

export const toPersianNumber = (value: number | string): string =>
  fromPersianNumber(value).replace(/[0-9]/g, d => PERSIAN_DIGITS[parseInt(d, 10)]);

export const jalaliMonths = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export const jalaliWeekDaysFull = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];

const nowSec = () => Math.floor(Date.now() / 1000);

/** unix seconds of local midnight */
export const dayStartTimestamp = (ts: number): number => Math.floor(moment(ts * 1000).startOf('day').valueOf() / 1000);

export const getTodayStart = (): number => dayStartTimestamp(nowSec());

/** index 0 = شنبه */
const weekdayIndex = (ts: number): number => (moment(ts * 1000).day() + 1) % 7;

export const formatJalaliDay = (ts: number): string => {
  const m = moment(ts * 1000);
  return `${toPersianNumber(m.jDate())} ${jalaliMonths[m.jMonth()]} ${toPersianNumber(m.jYear())}`;
};

/** «۳ آبان» (no year) */
export const formatJalaliDayShort = (ts: number): string => {
  const m = moment(ts * 1000);
  return `${toPersianNumber(m.jDate())} ${jalaliMonths[m.jMonth()]}`;
};

export const formatJalaliDayWithWeekday = (ts: number): string =>
  `${jalaliWeekDaysFull[weekdayIndex(ts)]} ${formatJalaliDay(ts)}`;

export const formatClock = (ts?: number): string => {
  if (!ts) return '';
  const m = moment(ts * 1000);
  return toPersianNumber(`${String(m.hours()).padStart(2, '0')}:${String(m.minutes()).padStart(2, '0')}`);
};

/** unix day-start -> YYYY-MM-DD (the format of the doctorHome selectedDate store) */
export const tsToIsoDate = (ts: number): string => moment(ts * 1000).format('YYYY-MM-DD');

export const isoDateToTs = (iso: string): number => dayStartTimestamp(moment(iso, 'YYYY-MM-DD').unix());

/** en-gb → YYYY-MM-DD for allbooks body */
export function formatDateForApi(dayTimestamp: number): string {
  return new Date(dayTimestamp * 1000).toLocaleDateString('en-gb').split('/').reverse().join('-');
}

/** shifts a Jalali "jYYYY-jMM-jDD" or Gregorian date string / unix into a day-start timestamp */
export function parseDeepLinkDateTs(raw: string | null | undefined): number | null {
  const value = raw ? fromPersianNumber(String(raw)).trim().replace(/[._]/g, '-').replace(/\//g, '-') : '';
  if (!value) return null;

  if (/^\d{9,13}$/.test(value)) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return null;
    return dayStartTimestamp(numeric > 1e12 ? Math.floor(numeric / 1000) : numeric);
  }

  const parts = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!parts) return null;
  const [year, month, day] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];

  if (year >= 1200 && year <= 1500) {
    const parsed = moment(`${year}/${month}/${day}`, 'jYYYY/jM/jD', true);
    return parsed.isValid() ? dayStartTimestamp(parsed.unix()) : null;
  }
  if (year >= 1900 && year <= 2100) {
    const parsed = moment(`${year}-${month}-${day}`, 'YYYY-M-D', true);
    return parsed.isValid() ? dayStartTimestamp(parsed.unix()) : null;
  }
  return null;
}

export const bookDayTimestamp = (book: { from?: number; created_at?: number }): number =>
  dayStartTimestamp(book.from ?? book.created_at ?? 0);

/** تاریخ شمسی n سال بعد از امروز — jYYYY/jMM/jDD با ارقام لاتین (برای API بلک‌لیست) */
export const getJalaliDateAfterYears = (years: number): string =>
  moment().add(years, 'jYear').locale('en').format('jYYYY/jMM/jDD');

export const getTimestampAfterJalaliYears = (years: number): number =>
  Math.floor(moment().add(years, 'jYear').valueOf() / 1000);

export function holidayDateToDayStart(date: string | number): number | null {
  let timestamp: number;
  if (typeof date === 'number') {
    timestamp = date;
  } else {
    const parsed = parseInt(date, 10);
    if (!Number.isNaN(parsed)) {
      timestamp = parsed;
    } else {
      const m = moment(date, 'jYYYY/jMM/jDD');
      if (!m.isValid()) return null;
      timestamp = Math.floor(m.valueOf() / 1000);
    }
  }
  return dayStartTimestamp(timestamp);
}
