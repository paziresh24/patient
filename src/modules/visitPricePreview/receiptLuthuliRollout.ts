/**
 * Which receipts show the redesign live: the bookings that went through the new payment («آزادسازی حق ویزیت»).
 *
 * The rollout was already decided when the booking was made: the new payment opens only on an office Luthuli rolled
 * out, and at that moment the booking flow remembers the booking in this browser (visitFeeV2.ts rememberVisitFeeV2Book,
 * keyed by the id it sends the patient to the receipt with — the reference code, or the reservation id for «پرداخت در
 * مطب»). The receipt only reads that mark: no request, nothing to wait for, so it never shows today's receipt first
 * and then switches (owner 2026-11-17: «قبلش ما فهمیدیم یارو تو رول اوته یا نه پس اصلا نیازی نیست درخواست بزنی»).
 *
 * A booking this browser did not make through the new payment (another phone, an SMS link, a booking from before the
 * rollout) keeps today's receipt.
 */
import { isVisitFeeV2Book } from '@/modules/visitFeeV2/visitFeeV2';

const idOf = (v: unknown): string | undefined => {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  return s || undefined;
};

/** true only when this browser booked it through the new payment, under any id the receipt knows it by. */
export const isNewPaymentBooking = (turnData: any, urlBookId?: unknown): boolean => {
  const t = turnData && typeof turnData === 'object' ? turnData : undefined;
  return [urlBookId, t?.reference_code, t?.book_id]
    .map(idOf)
    .some(id => !!id && isVisitFeeV2Book(id));
};
