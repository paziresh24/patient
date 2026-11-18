const mockGet = jest.fn();
jest.mock('@/common/apis/client', () => ({ apiGatewayClient: { get: (...args: unknown[]) => mockGet(...args) } }));

import { getBookingInvoiceAny, isPaymentSettling, isUnsettledInvoice, settlingRefetchInterval, katibeInvoiceIds, receiptKatibeInvoiceIds } from './bookingInvoice';

// Real shapes (katibe-db tbl_transfer): the booking 930c3abb-… (2026-11-16) is stored under metadata.book_id = its
// reference code cfccdd403be6326 (asked with the UUID Katibe answers 404); from 2026-11-18 the booking service sends the
// booking's own UUID again (f81fe9a2-… with ref_id 4172613134), so the UUID is asked first.
const UUID = '930c3abb-e1c8-11f1-b1c0-005056978c16';
const REF = 'cfccdd403be6326';
const url = (id: string) => `/katibe/v1/receipts/bookings/${id}/invoice`;
const notFound = () => Object.assign(new Error('Request failed with status code 404'), { response: { status: 404 } });
const paid = { book_id: REF, state: 'paid', paid_amount: 1100000, consistent: true };

const katibe = (known: Record<string, unknown>) =>
  mockGet.mockImplementation((path: string) => {
    const hit = Object.keys(known).find(id => path === url(id));
    return hit ? Promise.resolve({ data: { data: known[hit] } }) : Promise.reject(notFound());
  });

beforeEach(() => mockGet.mockReset());

describe('katibeInvoiceIds', () => {
  it('puts the reference code first, then the booking id, without blanks or repeats', () => {
    expect(katibeInvoiceIds(REF, UUID, REF)).toEqual([REF, UUID]);
    expect(katibeInvoiceIds(undefined, UUID, '', null)).toEqual([UUID]);
    expect(katibeInvoiceIds(3501919585, UUID)).toEqual(['3501919585', UUID]);
  });
});

describe('receiptKatibeInvoiceIds (what the receipt page asks Katibe with)', () => {
  // the receipt data the page gets for this booking (view-receipt-page event, 2026-11-16)
  const turn = { book_id: UUID, reference_code: REF };
  it('from «نوبت‌های من» (UUID in the URL): the booking id first, the reference code only as a fallback', () => {
    expect(receiptKatibeInvoiceIds(turn, UUID)).toEqual([UUID, REF]);
  });
  it('right after payment (reference code in the URL): still the booking id first', () => {
    expect(receiptKatibeInvoiceIds(turn, REF)).toEqual([UUID, REF]);
  });
  it('before the receipt data loads: only the URL id', () => {
    expect(receiptKatibeInvoiceIds(false, UUID)).toEqual([UUID]);
  });
  it('end to end: a booking stored under its reference code is still found from either URL (one extra 404)', async () => {
    katibe({ [REF]: paid });
    await expect(getBookingInvoiceAny(receiptKatibeInvoiceIds(turn, UUID))).resolves.toEqual(paid);
    await expect(getBookingInvoiceAny(receiptKatibeInvoiceIds(turn, REF))).resolves.toEqual(paid);
  });
  it('end to end: a booking stored under its UUID is found with one request, no 404', async () => {
    katibe({ [UUID]: paid });
    await expect(getBookingInvoiceAny(receiptKatibeInvoiceIds(turn, UUID))).resolves.toEqual(paid);
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet.mock.calls[0][0]).toBe(url(UUID));
  });
});

describe('getBookingInvoiceAny (Katibe knows a booking by its reference code)', () => {
  it('finds the paid invoice of a receipt opened from «نوبت‌های من» (UUID in the URL)', async () => {
    katibe({ [REF]: paid });
    await expect(getBookingInvoiceAny(katibeInvoiceIds(REF, UUID, UUID))).resolves.toEqual(paid);
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet.mock.calls[0][0]).toBe(url(REF));
  });

  it('asking with the UUID alone gets nothing (the bug: no paid line on the redesigned receipt)', async () => {
    katibe({ [REF]: paid });
    await expect(getBookingInvoiceAny([UUID])).rejects.toMatchObject({ response: { status: 404 } });
  });

  it('falls back to the next id only on 404', async () => {
    katibe({ [UUID]: paid });
    await expect(getBookingInvoiceAny([REF, UUID])).resolves.toEqual(paid);
    expect(mockGet.mock.calls.map(c => c[0])).toEqual([url(REF), url(UUID)]);
  });

  it('a non-404 error (login, server) is not hidden by trying another id', async () => {
    mockGet.mockRejectedValue(Object.assign(new Error('403'), { response: { status: 403 } }));
    await expect(getBookingInvoiceAny([REF, UUID])).rejects.toMatchObject({ response: { status: 403 } });
    expect(mockGet).toHaveBeenCalledTimes(1);
  });
});

describe('isUnsettledInvoice (asked again until Katibe has the amount)', () => {
  it('paid but inconsistent or without an amount: unsettled; settled, cancelled or none: not', () => {
    expect(isUnsettledInvoice({ ...paid, consistent: false } as any)).toBe(true);
    expect(isUnsettledInvoice({ ...paid, paid_amount: null } as any)).toBe(true);
    expect(isUnsettledInvoice(paid as any)).toBe(false);
    expect(isUnsettledInvoice({ ...paid, state: 'canceled' } as any)).toBe(false);
    expect(isUnsettledInvoice(undefined)).toBe(false);
  });
});

describe('isPaymentSettling (what «در حال بررسی» and the refetch follow)', () => {
  // 2026-11-17 10:00 Tehran = 06:30 UTC
  const NOW = Date.UTC(2026, 10, 17, 6, 30);
  const at = (hhmm: string) => ({ ...paid, consistent: false, payment: { method: 'saman', gateway_amount: 0, wallet_amount: 0, rrn: null, paid_at: `2026-11-17 ${hhmm}:00` } });
  it('only within the hour after the payment; a settled zero is settled', () => {
    expect(isPaymentSettling(at('09:30') as any, NOW)).toBe(true);
    expect(isPaymentSettling(at('08:30') as any, NOW)).toBe(false);
    expect(isPaymentSettling({ ...paid, consistent: false } as any, NOW)).toBe(true); // paid_at unknown
    expect(isPaymentSettling({ ...paid, paid_amount: 0 } as any, NOW)).toBe(false);
    expect(isUnsettledInvoice({ ...paid, paid_amount: 0 } as any)).toBe(false);
  });
  it('refetch every 30 s while settling, at most 20 times', () => {
    const settling = { ...paid, consistent: false } as any;
    expect(settlingRefetchInterval(settling, 0)).toBe(30000);
    expect(settlingRefetchInterval(settling, 19)).toBe(30000);
    expect(settlingRefetchInterval(settling, 20)).toBe(false);
    expect(settlingRefetchInterval(paid as any, 0)).toBe(false);
    expect(settlingRefetchInterval(undefined, 0)).toBe(false);
  });
});
