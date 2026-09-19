import { mapDiscountInquirySuccess, parseDiscountMoney, unwrapDiscountInquiryPayload } from './mapDiscountInquiry';

describe('parseDiscountMoney', () => {
  it('treats string null as missing', () => {
    expect(parseDiscountMoney('null')).toBeUndefined();
    expect(parseDiscountMoney(null)).toBeUndefined();
    expect(parseDiscountMoney('')).toBeUndefined();
  });

  it('parses numeric strings', () => {
    expect(parseDiscountMoney('10300')).toBe(10300);
    expect(parseDiscountMoney(300)).toBe(300);
  });
});

describe('unwrapDiscountInquiryPayload', () => {
  it('returns axios body when status is on the root', () => {
    const payload = unwrapDiscountInquiryPayload({ status: 1, result: { payable_cost: '0' } });
    expect(payload.status).toBe(1);
    expect(payload.result?.payable_cost).toBe('0');
  });

  it('unwraps nested data envelope', () => {
    const payload = unwrapDiscountInquiryPayload({ data: { status: 1, result: { vat: '300' } } });
    expect(payload.status).toBe(1);
    expect(payload.result?.vat).toBe('300');
  });
});

describe('mapDiscountInquirySuccess', () => {
  it('computes discount from percent when API leaves discount_price as string null', () => {
    const mapped = mapDiscountInquirySuccess(
      {
        percent: '100',
        max_price: null,
        service_price: '10000',
        price: '10300',
        discount_price: 'null',
        payable_cost: '10300',
        vat: '300',
      },
      'p24team',
    );

    expect(mapped.isValidDiscount).toBe(true);
    expect(mapped.discount).toBe('10000');
    expect(mapped.totalPrice).toBe('300');
    expect(mapped.tax).toBe('300');
    expect(mapped.code).toBe('p24team');
  });

  it('keeps API amounts when discount_price and payable are already applied', () => {
    const mapped = mapDiscountInquirySuccess(
      {
        service_price: '10000',
        price: '10300',
        discount_price: '10000',
        payable_cost: '300',
        vat: '300',
        token: 'tok-1',
      },
      'ok',
    );

    expect(mapped.discount).toBe('10000');
    expect(mapped.totalPrice).toBe('300');
    expect(mapped.discountToken).toBe('tok-1');
  });

  it('caps computed discount by max_price', () => {
    const mapped = mapDiscountInquirySuccess(
      {
        percent: '100',
        max_price: '4000',
        service_price: '10000',
        price: '10300',
        discount_price: 'null',
        payable_cost: '10300',
        vat: '300',
      },
      'cap',
    );

    expect(mapped.discount).toBe('4000');
    expect(mapped.totalPrice).toBe('6300');
  });
});
