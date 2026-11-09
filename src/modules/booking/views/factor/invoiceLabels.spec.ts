import { invoiceLabels } from './invoiceLabels';

describe('invoiceLabels', () => {
  const base = { useKatibePaymentForEarnestFactor: false };

  it('keeps the current copy for a doctor (online and office)', () => {
    expect(invoiceLabels({ ...base, isConsult: true, isPsychologist: false })).toEqual({
      serviceFeeText: 'کارمزد خدمات آنلاین',
      serviceFee: 'پزشک پرداخت کرده',
      priceText: 'مبلغ ویزیت',
    });
    expect(invoiceLabels({ ...base, isConsult: false, isPsychologist: false })).toEqual({
      serviceFeeText: 'مالیات و کارمزد خدمات آنلاین',
      serviceFee: 'رایگان',
      priceText: 'مبلغ ویزیت',
    });
  });

  it('says «جلسه» and «درمانگر» for a psychologist', () => {
    expect(invoiceLabels({ ...base, isConsult: true, isPsychologist: true })).toEqual({
      serviceFeeText: 'کارمزد خدمات آنلاین',
      serviceFee: 'درمانگر پرداخت کرده',
      priceText: 'مبلغ جلسه',
    });
    expect(invoiceLabels({ ...base, isConsult: false, isPsychologist: true }).priceText).toBe('مبلغ جلسه');
  });

  it('leaves the earnest-money label alone', () => {
    const earnest = { isConsult: false, useKatibePaymentForEarnestFactor: true };
    expect(invoiceLabels({ ...earnest, isPsychologist: true }).priceText).toBe('پیش پرداخت حق ویزیت (بیعانه)');
    expect(invoiceLabels({ ...earnest, isPsychologist: false }).priceText).toBe('پیش پرداخت حق ویزیت (بیعانه)');
  });
});
