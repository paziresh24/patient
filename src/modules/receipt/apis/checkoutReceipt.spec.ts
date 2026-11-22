import { checkoutReceiptIds, checkoutReceiptMoney, getCheckoutReceiptAny, isReceiptUuid } from './checkoutReceipt';

const get = jest.fn();
jest.mock('@/common/apis/client', () => ({ apiGatewayClient: { get: (...a: any[]) => get(...a) } }));

const U1 = '4a859db3-c3f0-4a5a-ad3e-a1a1f528af86';
const U2 = '9f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f';
const sample = (over: any = {}) => ({
  receipt_id: U1,
  status: 'paid',
  amount: { currency: 'IRR', base: 100000, discount: 0, vat: 0, total: 100000 },
  payment_terms: 'prepay_full',
  ...over,
});

describe('checkoutReceiptIds', () => {
  it('only UUIDs, book_id first, the URL id after, blanks/ref codes dropped', () => {
    expect(isReceiptUuid(U1)).toBe(true);
    expect(isReceiptUuid('4815162342')).toBe(false);
    expect(checkoutReceiptIds({ book_id: U1, reference_code: '4815162342' }, '4815162342')).toEqual([U1]);
    expect(checkoutReceiptIds({ book_id: U1 }, U2)).toEqual([U1, U2]);
    expect(checkoutReceiptIds({ book_id: U1 }, U1)).toEqual([U1]);
    expect(checkoutReceiptIds(undefined, 'cfccdd403be6326')).toEqual([]);
  });
});

describe('checkoutReceiptMoney — the receipt reads the amount from the Katibe invoice', () => {
  it('paid ⇒ online, Rial → Toman', () => {
    expect(checkoutReceiptMoney(sample())).toEqual({ paidOnline: true, office: false, toman: 10000 });
  });
  it('pay_at_site ⇒ office with the invoice amount (same on every device)', () => {
    expect(checkoutReceiptMoney(sample({ status: 'pay_at_site', payment_terms: 'at_site', amount: { total: 1500000 } }))).toEqual({
      paidOnline: false,
      office: true,
      toman: 150000,
    });
  });
  it('pending / canceled / expired / no amount ⇒ null (old path decides)', () => {
    for (const status of ['pending_payment', 'canceled', 'expired']) expect(checkoutReceiptMoney(sample({ status }))).toBeNull();
    expect(checkoutReceiptMoney(sample({ status: 'canceled', payment_terms: 'at_site' }))).toBeNull();
    expect(checkoutReceiptMoney(sample({ amount: { total: 0 } }))).toBeNull();
    expect(checkoutReceiptMoney(undefined)).toBeNull();
  });
});

describe('getCheckoutReceiptAny', () => {
  beforeEach(() => get.mockReset());
  it('404 on the first id ⇒ the next; nothing found ⇒ undefined (old path)', async () => {
    get.mockRejectedValueOnce({ response: { status: 404 } }).mockResolvedValueOnce({ data: { status: true, data: sample({ receipt_id: U2 }) } });
    expect((await getCheckoutReceiptAny([U1, U2]))?.receipt_id).toBe(U2);
    expect(get.mock.calls[0][0]).toBe(`/katibe/v1/receipts/checkouts/${U1}`);
    get.mockReset();
    get.mockRejectedValue({ response: { status: 404 } });
    expect(await getCheckoutReceiptAny([U1])).toBeUndefined();
  });
  it('a server error is not swallowed', async () => {
    get.mockRejectedValue({ response: { status: 500 } });
    await expect(getCheckoutReceiptAny([U1])).rejects.toBeTruthy();
  });
});
