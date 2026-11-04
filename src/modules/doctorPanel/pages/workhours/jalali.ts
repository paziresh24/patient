import moment from 'jalali-moment';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
export const JALALI_WEEK_DAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

export const toEnglishDigits = (value: string) =>
  value
    .replace(/[۰-۹]/g, d => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));

export const toFaNumber = (value: number | string) => toEnglishDigits(String(value)).replace(/[0-9]/g, d => PERSIAN_DIGITS[Number(d)]);

/** moment day (0 = یکشنبه … 6 = شنبه) -> index into JALALI_WEEK_DAYS (0 = شنبه … 6 = جمعه) */
export const momentDayToJalaliIndex = (momentDay: number) => (momentDay === 6 ? 0 : momentDay + 1);

export const jalaliToTimestamp = (year: number, month: number, day: number, hour = 0, minute = 0): number =>
  Math.floor(moment(`${year}/${month}/${day} ${hour}:${minute}`, 'jYYYY/jMM/jDD HH:mm', 'en').valueOf() / 1000);

export const getTodayStart = (): number => Math.floor(moment().startOf('day').valueOf() / 1000);

export const formatFullDate = (timestamp: number) => toFaNumber(moment(timestamp * 1000).locale('en').format('jYYYY/jMM/jDD'));

/** «شنبه ۱۲ مهر ۱۴۰۵» */
export const formatLongDate = (timestamp: number) => {
  const m = moment(timestamp * 1000).locale('en');
  const names = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];
  return `${names[momentDayToJalaliIndex(m.day())]} ${toFaNumber(m.jDate())} ${JALALI_MONTHS[m.jMonth()]} ${toFaNumber(m.jYear())}`;
};

/** ?center_id= (or ?centerId=) from the page URL — the doctor home passes the chosen center this way */
export const readCenterIdFromLocation = (): string | null => {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const value = (params.get('center_id') ?? params.get('centerId') ?? '').trim();
  return value || null;
};
