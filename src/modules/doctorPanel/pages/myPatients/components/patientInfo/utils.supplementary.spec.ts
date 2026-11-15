import { parseInsurance } from './utils';

describe('parseInsurance — بیمهٔ تکمیلی', () => {
  it('نام بیمهٔ تکمیلی برگردانده می‌شود', () => {
    expect(parseInsurance({ Insurance: 'تامین اجتماعی', insurername: 'بیمه دانا' })).toEqual({ primary: 'تامین اجتماعی', supplementary: 'بیمه دانا' });
  });
  it('«بیمه تکمیلی یافت نشد» تکمیلی حساب نمی‌شود', () => {
    expect(parseInsurance({ Insurance: 'تامین اجتماعی', insurername: 'بیمه تکمیلی یافت نشد' }).supplementary).toBeNull();
  });
  it('بدون insurername ⇒ null', () => {
    expect(parseInsurance({ Insurance: 'آزاد' }).supplementary).toBeNull();
  });
});
