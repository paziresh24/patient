import { fromPersianNumber } from './dates';

export const IRAN_MOBILE_LENGTH = 11;
export const IRAN_MOBILE_REGEX = /^09\d{9}$/;

/** ورودی کاربر → فقط رقم، حداکثر ۱۱ */
export const normalizeIranMobileInput = (value: string): string =>
  fromPersianNumber(value).replace(/\D/g, '').slice(0, IRAN_MOBILE_LENGTH);

/** نرمال‌سازی خروجی API (912... یا 98912... یا 0098912...) به 09... */
export function normalizeIranMobileValue(value: string): string {
  let digits = fromPersianNumber(value).replace(/\D/g, '');
  if (digits.startsWith('0098') && digits.length === 14) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith('98') && digits.length === 12) digits = `0${digits.slice(2)}`;
  else if (digits.startsWith('9') && digits.length === 10) digits = `0${digits}`;
  return digits.slice(0, IRAN_MOBILE_LENGTH);
}

export const isValidIranMobile = (value: string): boolean => IRAN_MOBILE_REGEX.test(normalizeIranMobileValue(value));

export type IranMobileValidation = 'empty' | 'invalid' | 'valid';

export function getIranMobileValidation(value: string): IranMobileValidation {
  const normalized = normalizeIranMobileInput(value);
  if (!normalized) return 'empty';
  return IRAN_MOBILE_REGEX.test(normalized) ? 'valid' : 'invalid';
}

export const isValidIranMobileInput = (value: string): boolean => getIranMobileValidation(value) === 'valid';

/** کد ملی ساختگی/پلیس‌هولدر که نباید به پزشک نمایش داده شود */
export const PLACEHOLDER_NATIONAL_CODE = '9999119999';

export function displayPatientNationalCode(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  return fromPersianNumber(raw).replace(/\D/g, '') === PLACEHOLDER_NATIONAL_CODE ? '' : raw;
}

/** کد ملی برای API / URL (فقط رقم Latin) */
export function normalizePatientNationalCodeForApi(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const digits = fromPersianNumber(String(value)).replace(/\D/g, '');
  return !digits || digits === PLACEHOLDER_NATIONAL_CODE ? '' : digits;
}
