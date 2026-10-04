import { normalizeMobileNumber, mobileNumberError } from './normalizeMobileNumber';

it.each(['09121234567', '9121234567', '989121234567', '+98 912-123-4567', '00989121234567', '۰۹۱۲۱۲۳۴۵۶۷', '+٩٨٩١٢١٢٣٤٥٦٧'])('normalizes %s', input => {
  expect(normalizeMobileNumber(input)).toBe('09121234567');
  expect(mobileNumberError(input)).toBe('');
});
it('explains empty, incomplete, excessive and non-mobile inputs', () => {
  expect(mobileNumberError('')).toContain('وارد کنید');
  expect(mobileNumberError('0912')).toContain('ناقص');
  expect(mobileNumberError('091212345678')).toContain('بیش از');
  expect(mobileNumberError('02112345678')).toContain('۰۹');
  expect(mobileNumberError('0996')).toContain('ناقص');
});