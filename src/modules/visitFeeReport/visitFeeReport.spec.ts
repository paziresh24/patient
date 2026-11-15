jest.mock('@/common/apis/client', () => ({ apiGatewayClient: {} }));

import { amountInWords, formatAmount, parseAmount, pickDefaultBooking, safeSource, safeSourceRef, toBody, validateAmount } from './visitFeeReport';

const b = (code: string, visit: string, reported = false) => ({ tracking_code: code, visit_at: visit, doctor_name: null, center_name: null, report_id: null, reported });

describe('visitFeeReport', () => {
  it('parseAmount: ارقام فارسی/عربی/جداکننده → عدد، با سقف', () => {
    expect(parseAmount('۵۰۰٬۰۰۰')).toBe(500000);
    expect(parseAmount('٥٠٠,٠٠٠')).toBe(500000);
    expect(parseAmount('abc')).toBe(0);
    expect(parseAmount('99999999999999')).toBe(999999999);
  });

  it('validateAmount: خالی و کمتر از حداقل خطا؛ معتبر null', () => {
    expect(validateAmount(0)).toMatch(/به تومان/);
    expect(validateAmount(500)).toMatch(/حداقل/);
    expect(validateAmount(1000)).toBeNull();
  });

  it('نمایش: ارقام فارسی و معادل حروفی', () => {
    expect(formatAmount(500000)).toBe('۵۰۰٬۰۰۰');
    expect(amountInWords(500000)).toBe('پانصد هزار تومان');
    expect(amountInWords(0)).toBe('');
  });

  it('source و source_ref ورودی نامعتبر نمی‌پذیرد', () => {
    expect(safeSource('support')).toBe('support');
    expect(safeSource('Bad Source!')).toBe('patient-landing');
    expect(safeSource(undefined)).toBe('patient-landing');
    expect(safeSourceRef('ticket:123')).toBe('ticket:123');
    expect(safeSourceRef('a b')).toBeUndefined();
  });

  it('toBody: فقط فیلدهای مجاز؛ متن فقط با «دیگر»؛ هیچ قیمتی نمی‌رود', () => {
    const base = { trackingCode: 'T1', amountToman: 500000, reasonText: ' نوار قلب ', source: 'support' };
    expect(toBody({ ...base, reason: null })).toEqual({ tracking_code: 'T1', reported_amount_toman: 500000, source: 'support' });
    expect(toBody({ ...base, reason: 'extra_service' })).toEqual({ tracking_code: 'T1', reported_amount_toman: 500000, source: 'support', doctor_reason: 'extra_service' });
    expect(toBody({ ...base, reason: 'other' })).toMatchObject({ doctor_reason: 'other', doctor_reason_text: 'نوار قلب' });
  });

  it('pickDefaultBooking: ?tracking_code سپس آخرین نوبتِ گزارش‌نشده', () => {
    const items = [b('A', '2026-11-01T10:00:00Z'), b('B', '2026-11-10T10:00:00Z'), b('C', '2026-11-12T10:00:00Z', true)];
    expect(pickDefaultBooking(items)?.tracking_code).toBe('B');
    expect(pickDefaultBooking(items, 'A')?.tracking_code).toBe('A');
    expect(pickDefaultBooking(items, 'C')?.tracking_code).toBe('B');
    expect(pickDefaultBooking([b('C', '2026-11-12T10:00:00Z', true)])).toBeNull();
  });
});
