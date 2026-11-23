import fs from 'fs';
import path from 'path';
import { rememberVisitFeeV2Book } from '@/modules/visitFeeV2/visitFeeV2';
import { isBookingOwner, isReceiptPreviewOn, bookCommerceV2, isNewPaymentBooking, lockedRefundHours, officeVisitBook } from './receiptLuthuliRollout';

const UUID = '232617ab-e28c-11f1-b1c0-005056978c16';
const REF = 'ce607f2ae04da9d'; // a real new-payment reference code (Ardani's office, 2026-11-17)
const BOOK = { slug: 'dr-x', owner_server: 'o_1', user_center_id: 'uc', service_id: 's' };

beforeEach(() => localStorage.clear());

describe('receipt redesign = bookings made through the new payment (no request)', () => {
  it('a booking this browser made through the new payment: on, opened by reference code (after payment)', () => {
    rememberVisitFeeV2Book('1010338652', BOOK);
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: '1010338652' }, '1010338652')).toBe(true);
  });
  it('the same booking opened later from «نوبت‌های من» (URL holds the UUID): on, by its reference code', () => {
    rememberVisitFeeV2Book('1010338652', BOOK);
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: '1010338652' }, UUID)).toBe(true);
  });
  it('«پرداخت در مطب» remembered under the reservation id it was sent to the receipt with: on', () => {
    rememberVisitFeeV2Book('777001', BOOK);
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: 'other' }, '777001')).toBe(true);
  });
  it('a reference code alone no longer turns it on (the core made new-payment codes digits, 2026-11-18)', () => {
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: REF }, UUID)).toBe(false);
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: REF }, REF)).toBe(false);
  });
  it("every other booking (not marked in this browser, no commerce_v2): off — today's receipt", () => {
    rememberVisitFeeV2Book(REF, BOOK);
    for (const rc of ['1010338652', '1794901379343', 1010338652, '488461', 'bmtxg6', ''])
      expect(isNewPaymentBooking({ book_id: 'another-uuid', reference_code: rc }, 'another-uuid')).toBe(false);
  });
  it("the receipt API's commerce_v2 (doctors!285): a v1 snapshot or true turns it on, false turns it off", () => {
    const snap = { schema_version: 1, prepay: true, quote_jti: 'q', cancellation_rule: null };
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: '1010338652', commerce_v2: snap }, UUID)).toBe(true);
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: '1010338652', commerce_v2: true }, UUID)).toBe(true);
    rememberVisitFeeV2Book('1010338652', BOOK);
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: '1010338652', commerce_v2: false }, UUID)).toBe(false);
  });
  it("null, absent or an unknown schema_version: only this browser's mark, as today", () => {
    for (const c of [null, undefined, { schema_version: 2, prepay: true }, { prepay: true }, 'v2']) {
      localStorage.clear();
      expect(isNewPaymentBooking({ book_id: UUID, reference_code: '1010338652', commerce_v2: c }, UUID)).toBe(false);
      rememberVisitFeeV2Book('1010338652', BOOK);
      expect(isNewPaymentBooking({ book_id: UUID, reference_code: '1010338652', commerce_v2: c }, UUID)).toBe(true);
    }
  });
  it('center.commerce_v2 never turns the new receipt on by itself (rollout stays as it is, owner 2026-11-19)', () => {
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: '1010338652', center: { commerce_v2: true } }, UUID)).toBe(false);
  });
  it('no data / broken storage: off, never throws', () => {
    expect(isNewPaymentBooking(undefined, undefined)).toBe(false);
    expect(isNewPaymentBooking(false, '')).toBe(false);
    localStorage.setItem('visit_fee_v2_books', '{broken');
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: '1010338652' }, '1010338652')).toBe(false);
  });
  it('an empty id never matches a stored empty key', () => {
    rememberVisitFeeV2Book('', BOOK);
    expect(isNewPaymentBooking({ book_id: '', reference_code: '' }, '')).toBe(false);
  });
});

// The receipt page is too large to render in a unit test; this pins that every call naming the booking to another
// service uses the booking's own id, never the URL's (which holds the reference code after the new payment).
describe('receipt page: services get the booking id, not the URL id', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../pages/receipt/[centerId]/[bookId].tsx'), 'utf8');
  it("the booking id is the receipt's own id once loaded", () => {
    expect(src).toMatch(/const receiptBookId = receiptBookingId\(bookId, bookDetailsData\)/);
  });
  it('cancellation policy, cancel (both buttons) and share link use it', () => {
    expect(src).toMatch(/useGetCancellationPolicyStatus\(\{ book_id: receiptBookId \}/);
    expect(src).toMatch(/getReceiptShareUrl\(\{\s*book_id: receiptBookId,/);
    expect(src.match(/reference_code: bookDetailsData\.reference_code,\s*book_id: receiptBookId,/g)).toHaveLength(2);
    expect(src).not.toMatch(/book_id: bookId as string,\s*isBookRequest/);
  });
  it("the redesign is decided from the new payment's mark, with no Luthuli request", () => {
    expect(src).toMatch(/isNewPaymentBooking\(bookDetailsData, bookId\)/);
    expect(src).not.toMatch(/useReceiptLuthuliRollout/);
  });
});

describe('the locked snapshot (doctors!285 commerce_v2, luthuli cancellation_rule)', () => {
  const v1 = (rule: unknown, prepay = true) => ({ commerce_v2: { schema_version: 1, prepay, quote_jti: 'q', cancellation_rule: rule } });
  it('only a v1 object is read', () => {
    expect(bookCommerceV2(v1(null))?.prepay).toBe(true);
    for (const c of [true, false, null, undefined, { schema_version: 2 }, []]) expect(bookCommerceV2({ commerce_v2: c })).toBeNull();
    expect(bookCommerceV2(undefined)).toBeNull();
  });
  it('full refund until N hours, nothing after: N', () => {
    expect(
      lockedRefundHours(
        v1([
          { until_hours_before: 5, refund_percent: 100 },
          { until_hours_before: 0, refund_percent: 0 },
        ]),
      ),
    ).toBe(5);
    expect(
      lockedRefundHours(
        v1([
          { until_hours_before: 0, refund_percent: 0 },
          { until_hours_before: 24, refund_percent: 100 },
        ]),
      ),
    ).toBe(24);
  });
  it('no refund at all: 0', () => {
    expect(lockedRefundHours(v1([{ until_hours_before: 0, refund_percent: 0 }]))).toBe(0);
  });
  it("a partial tier, a broken rule, no rule, not prepaid or no snapshot: null (today's behaviour)", () => {
    expect(
      lockedRefundHours(
        v1([
          { until_hours_before: 5, refund_percent: 100 },
          { until_hours_before: 2, refund_percent: 50 },
          { until_hours_before: 0, refund_percent: 0 },
        ]),
      ),
    ).toBeNull();
    expect(
      lockedRefundHours(
        v1([
          { until_hours_before: 5, refund_percent: 100 },
          { until_hours_before: 10, refund_percent: 0 },
        ]),
      ),
    ).toBeNull();
    expect(lockedRefundHours(v1([{ until_hours_before: -1, refund_percent: 100 }]))).toBeNull();
    expect(lockedRefundHours(v1([{ until_hours_before: '5', refund_percent: 100 }]))).toBeNull();
    expect(lockedRefundHours(v1([]))).toBeNull();
    expect(lockedRefundHours(v1(null))).toBeNull();
    expect(
      lockedRefundHours(
        v1(
          [
            { until_hours_before: 5, refund_percent: 100 },
            { until_hours_before: 0, refund_percent: 0 },
          ],
          false,
        ),
      ),
    ).toBeNull();
    expect(lockedRefundHours({})).toBeNull();
    expect(lockedRefundHours(v1([{ until_hours_before: 0, refund_percent: 100 }]))).toBeNull(); // always refundable
  });
});

describe('officeVisitBook — «پرداخت در مطب»: the receipt knows it is office-paid and what the amount is', () => {
  const T = { book_id: UUID, reference_code: '777001' };
  it('this browser marked it office with the quote amount: office + toman', () => {
    rememberVisitFeeV2Book('777001', { ...BOOK, office: true, payable_toman: 150000 });
    expect(officeVisitBook(T, '777001')).toEqual({ office: true, toman: 150000 });
  });
  it('the receipt API says prepay=false on another device (no mark): office, amount unknown (never invented)', () => {
    const commerce_v2 = { schema_version: 1, prepay: false, quote_jti: 'q', cancellation_rule: null };
    expect(officeVisitBook({ ...T, commerce_v2 }, UUID)).toEqual({ office: true, toman: null });
  });
  it('a prepaid booking is not office, even if a stale mark says so', () => {
    rememberVisitFeeV2Book('777001', { ...BOOK, office: true, payable_toman: 150000 });
    const commerce_v2 = { schema_version: 1, prepay: true, quote_jti: 'q', cancellation_rule: null };
    expect(officeVisitBook({ ...T, commerce_v2 }, '777001').office).toBe(false);
  });
  it('an online-paid mark without office flag: not office', () => {
    rememberVisitFeeV2Book('777001', BOOK);
    expect(officeVisitBook(T, '777001')).toEqual({ office: false, toman: null });
  });
});

describe('isReceiptPreviewOn (allowed account only)', () => {
  const at = (q: string) => window.history.replaceState({}, '', `/receipt/1/2/${q}`);
  beforeEach(() => window.localStorage.clear());
  it('allowed account: off by default; ?receipt_preview=1 on and stays; ?receipt_preview=0 off', () => {
    at('');
    expect(isReceiptPreviewOn('23489442')).toBe(false);
    at('?receipt_preview=1');
    expect(isReceiptPreviewOn('23489442')).toBe(true);
    at('');
    expect(isReceiptPreviewOn(23489442)).toBe(true);
    at('?receipt_preview=0');
    expect(isReceiptPreviewOn('23489442')).toBe(false);
  });
  it('anyone else (or logged out): the parameter does nothing and nothing is stored', () => {
    at('?receipt_preview=1');
    for (const id of [undefined, null, '', '999', 1]) expect(isReceiptPreviewOn(id)).toBe(false);
    expect(window.localStorage.getItem('receipt_preview')).toBeNull();
  });
  it('a stored mark does not turn it on for another account on the same browser', () => {
    window.localStorage.setItem('receipt_preview', '1');
    at('');
    expect(isReceiptPreviewOn('999')).toBe(false);
  });
});

describe('isBookingOwner', () => {
  it('true only when the booking user_id is the logged-in account (sub-user bookings carry the main account)', () => {
    expect(isBookingOwner({ user_id: 23489442 }, '23489442')).toBe(true);
    expect(isBookingOwner({ user_id: '23489442' }, 23489442)).toBe(true);
    expect(isBookingOwner({ user_id: '1' }, '23489442')).toBe(false);
    expect(isBookingOwner({}, '23489442')).toBe(false);
    expect(isBookingOwner({ user_id: '' }, '')).toBe(false);
    expect(isBookingOwner({ user_id: 5 }, undefined)).toBe(false);
    expect(isBookingOwner(undefined, '5')).toBe(false);
  });
});

describe('isReceiptRolloutCenter', () => {
  const { isReceiptRolloutCenter } = jest.requireActual('./receiptLuthuliRollout');
  it("Bahram Ardani's office is always in", () => {
    expect(isReceiptRolloutCenter('ab1c52ce-3812-43d0-b261-96ef05a50ba5')).toBe(true);
    expect(isReceiptRolloutCenter('AB1C52CE-3812-43D0-B261-96EF05A50BA5')).toBe(true);
  });
  it('any other office, or none, is out', () => {
    expect(isReceiptRolloutCenter('5532')).toBe(false);
    expect(isReceiptRolloutCenter('5a446c87-0000-0000-0000-000000000000')).toBe(false);
    expect(isReceiptRolloutCenter(undefined)).toBe(false);
    expect(isReceiptRolloutCenter(['ab1c52ce-3812-43d0-b261-96ef05a50ba5', 'x'])).toBe(false);
  });
});
