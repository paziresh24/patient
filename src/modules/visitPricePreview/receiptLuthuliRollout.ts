/**
 * Which receipts show the redesign live: the bookings that went through the new payment («آزادسازی حق ویزیت»).
 *
 * The rollout was already decided when the booking was made: the new payment opens only on an office Luthuli rolled
 * out, and at that moment the booking flow remembers the booking in this browser (visitFeeV2.ts rememberVisitFeeV2Book,
 * keyed by the id it sends the patient to the receipt with — the reference code, or the reservation id for «پرداخت در
 * مطب»). The receipt only reads that mark: no request, nothing to wait for, so it never shows today's receipt first
 * and then switches (owner 2026-11-17: «قبلش ما فهمیدیم یارو تو رول اوته یا نه پس اصلا نیازی نیست درخواست بزنی»).
 *
 * On any device the booking itself says so too: the core gives every new-payment booking its own reference code,
 * `'c' + 14 hex` (p24core Booking::newCommerceRequestCode, used for both «پرداخت آنلاین» and «پرداخت در مطب»), while
 * every other booking's reference code is digits only (10 or 13; Splunk 3 days to 2026-11-17: 124,722 digit codes,
 * 20 `c…` codes, all at the two rolled-out offices). The receipt API already returns `reference_code`, so this needs
 * no request either. Should the core ever change that format, the receipt falls back to today's design (safe).
 *
 * When the receipt API itself answers `commerce_v2: true|false` (the book's params.commerce_v2, written by the core for
 * every new-payment booking), that answer decides and the two signals above are not consulted.
 */
import { isVisitFeeV2Book } from '@/modules/visitFeeV2/visitFeeV2';

const idOf = (v: unknown): string | undefined => {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  return s || undefined;
};

/** The core's reference code for a new-payment booking (p24core Booking::newCommerceRequestCode). */
export const NEW_PAYMENT_REFERENCE_CODE = /^c[0-9a-f]{14}$/;

/** true only for a booking made through the new payment: its reference code, or this browser's own mark. */
export const isNewPaymentBooking = (turnData: any, urlBookId?: unknown): boolean => {
  const t = turnData && typeof turnData === 'object' ? turnData : undefined;
  // the receipt API's own answer, once it says it (doctors BookResource from params.commerce_v2): it wins both ways,
  // so a later change of the reference-code format needs no change here
  if (typeof t?.commerce_v2 === 'boolean') return t.commerce_v2;
  const ref = idOf(t?.reference_code);
  if (ref && NEW_PAYMENT_REFERENCE_CODE.test(ref)) return true;
  return [urlBookId, t?.reference_code, t?.book_id]
    .map(idOf)
    .some(id => !!id && isVisitFeeV2Book(id));
};
