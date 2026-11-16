import { PRICE_SORT_LABEL, sortLabels } from './sortLabels';

describe('sortLabels', () => {
  it('the price sort reads «به‌صرفه‌ترین ویزیت آنلاین»; the other names and the order stay the API\'s', () => {
    const api = { clinic: 'پیش‌فرض', clinic_doctor_popular: 'محبوب‌ترین', clinic_doctor_price: 'ارزان‌ترین ویزیت آنلاین' };
    const out = sortLabels(api);
    expect(out.clinic_doctor_price).toBe(PRICE_SORT_LABEL);
    expect(out.clinic_doctor_price).toBe('به‌صرفه‌ترین ویزیت آنلاین');
    expect(Object.keys(out)).toEqual(Object.keys(api));
    expect(out.clinic).toBe('پیش‌فرض');
    expect(api.clinic_doctor_price).toBe('ارزان‌ترین ویزیت آنلاین'); // the API answer itself is not changed
  });

  it('no price sort in the answer: nothing is added', () => {
    const api = { clinic: 'پیش‌فرض' };
    expect(sortLabels(api)).toBe(api);
    expect(sortLabels({})).toEqual({});
  });
});
