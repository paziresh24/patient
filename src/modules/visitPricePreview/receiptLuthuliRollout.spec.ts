import fs from 'fs';
import path from 'path';
import { rememberVisitFeeV2Book } from '@/modules/visitFeeV2/visitFeeV2';
import { isNewPaymentBooking } from './receiptLuthuliRollout';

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
  it('on any device (no mark in this browser): the new payment\'s own reference code turns it on', () => {
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: REF }, UUID)).toBe(true); // «نوبت‌های من»
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: REF }, REF)).toBe(true); // SMS link / after payment
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: 'cfccdd403be6326' }, UUID)).toBe(true);
  });
  it('every other booking (digit reference codes, other doctors): off — today\'s receipt', () => {
    rememberVisitFeeV2Book(REF, BOOK);
    for (const rc of ['1010338652', '1794901379343', 1010338652, '488461', 'bmtxg6', 'C' + 'e607f2ae04da9d', 'ce607f2ae04da9', 'ce607f2ae04da9d0', 'cg607f2ae04da9d', ''])
      expect(isNewPaymentBooking({ book_id: 'another-uuid', reference_code: rc }, 'another-uuid')).toBe(false);
  });
  it('the receipt API\'s own commerce_v2, once sent, decides both ways (reference-code format no longer matters)', () => {
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: '1010338652', commerce_v2: true }, UUID)).toBe(true);
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: REF, commerce_v2: false }, REF)).toBe(false);
    expect(isNewPaymentBooking({ book_id: UUID, reference_code: REF, commerce_v2: null }, REF)).toBe(true); // not a boolean: ignored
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
  it('the booking id is the receipt\'s own id once loaded', () => {
    expect(src).toMatch(/const receiptBookId = receiptBookingId\(bookId, bookDetailsData\)/);
  });
  it('cancellation policy, cancel (both buttons) and share link use it', () => {
    expect(src).toMatch(/useGetCancellationPolicyStatus\(\{ book_id: receiptBookId \}/);
    expect(src).toMatch(/getReceiptShareUrl\(\{\s*book_id: receiptBookId,/);
    expect(src.match(/reference_code: bookDetailsData\.reference_code,\s*book_id: receiptBookId,/g)).toHaveLength(2);
    expect(src).not.toMatch(/book_id: bookId as string,\s*isBookRequest/);
  });
  it('the redesign is decided from the new payment\'s mark, with no Luthuli request', () => {
    expect(src).toMatch(/isNewPaymentBooking\(bookDetailsData, bookId\)/);
    expect(src).not.toMatch(/useReceiptLuthuliRollout/);
  });
});
