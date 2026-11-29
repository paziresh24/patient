/**
 * Which receipts show the redesign live: the bookings that went through the new payment («آزادسازی حق ویزیت»).
 *
 * The rollout was already decided when the booking was made: the new payment opens only on an office Luthuli rolled
 * out, and at that moment the booking flow remembers the booking in this browser (visitFeeV2.ts rememberVisitFeeV2Book,
 * keyed by the id it sends the patient to the receipt with — the reference code, or the reservation id for «پرداخت در
 * مطب»). The receipt only reads that mark: no request, nothing to wait for, so it never shows today's receipt first
 * and then switches (owner 2026-11-17: «قبلش ما فهمیدیم یارو تو رول اوته یا نه پس اصلا نیازی نیست درخواست بزنی»).
 *
 * On any device the receipt API says so (doctors BookResource, MR !285): `commerce_v2` is the booking's locked snapshot
 * `{ schema_version: 1, prepay, quote_jti, cancellation_rule }` (or `true`) for a new-payment booking, `false`/`null`
 * otherwise. A v1 snapshot or `true` turns it on, `false` off; `null`, an unknown version or no field leaves only this
 * browser's mark (today's behaviour). The reference code is no signal any more: the core made new-payment codes digits
 * (p24core c507090959, 2026-11-18). `center.commerce_v2` (office in the rollout) is never read here: it must not widen
 * who sees the new receipt (owner 2026-11-19: «فعلا برای همه مطب ها نمیخوایم رول اوت کنیما»). The snapshot's
 * cancellation rule only feeds the deadline row (display); refunds and the cancel sheet stay the backend's, as before (owner
 * 2026-11-19: «من فقط نمایش میدم ... پشت لغو نوبت همون چیزی رو میزاریم که قبلا داشتیم»).
 */
import { isVisitFeeV2Book, visitFeeV2Book } from '@/modules/visitFeeV2/visitFeeV2';

const idOf = (v: unknown): string | undefined => {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  return s || undefined;
};

export type CommerceV2Snapshot = { schema_version: 1; prepay: boolean; quote_jti: unknown; cancellation_rule: unknown };

/** The booking's locked new-payment snapshot, only in the shape this receipt knows (schema_version 1). */
export const bookCommerceV2 = (turnData: any): CommerceV2Snapshot | null => {
  const c = turnData && typeof turnData === 'object' ? turnData.commerce_v2 : undefined;
  if (!c || typeof c !== 'object' || Array.isArray(c) || c.schema_version !== 1) return null;
  return { schema_version: 1, prepay: c.prepay === true, quote_jti: c.quote_jti, cancellation_rule: c.cancellation_rule };
};

/**
 * Hours before the visit until which a prepaid booking gets all its money back, from the rule locked at booking
 * (luthuli cancellation_rule: `[{ until_hours_before, refund_percent }]`, e.g. 5h→100%, 0h→0%). 0 = never refundable.
 * Display only (the deadline row): refunds and the cancel sheet stay the backend's. null whenever the receipt cannot say it in one sentence: not prepaid, no or broken rule, or a partial-refund tier.
 */
export const lockedRefundHours = (turnData: any): number | null => {
  const snap = bookCommerceV2(turnData);
  const rule = snap?.prepay ? snap.cancellation_rule : null;
  if (!Array.isArray(rule) || !rule.length) return null;
  const tiers = rule.map((r: any) => ({ h: r?.until_hours_before, p: r?.refund_percent }));
  if (tiers.some(t => typeof t.h !== 'number' || !Number.isFinite(t.h) || t.h < 0 || (t.p !== 0 && t.p !== 100))) return null;
  const full = tiers.filter(t => t.p === 100).map(t => t.h);
  const none = tiers.filter(t => t.p === 0).map(t => t.h);
  if (!full.length) return 0;
  const hours = Math.max(...full);
  // 100% right up to the visit is «always refundable», which 0 (never) cannot say: leave it to today's behaviour
  if (hours === 0) return null;
  // every 100% tier must sit above every 0% tier, or the rule is not «all back until N hours, nothing after»
  if (none.some(h => h >= Math.min(...full))) return null;
  return hours;
};

/** The snapshot out of a «نوبت‌های من» item's `params` (JSON string or object). */
export const turnCommerceV2 = (params: unknown): CommerceV2Snapshot | null => {
  let p: any = params;
  if (typeof p === 'string') {
    try {
      p = JSON.parse(p);
    } catch {
      return null;
    }
  }
  return p && typeof p === 'object' ? bookCommerceV2({ commerce_v2: p.commerce_v2 }) : null;
};

/**
 * A prepaid new-payment booking still inside its locked full-refund window. The old cancellation policy says
 * refundable:false for these, so the refund-destination choice cannot lean on it. Seconds or milliseconds both fine.
 */
export const newPaymentRefundableNow = (snap: CommerceV2Snapshot | null, visitAt: unknown, now: unknown): boolean => {
  if (!snap?.prepay) return false;
  const hours = lockedRefundHours({ commerce_v2: snap });
  const sec = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? (n > 1e12 ? n / 1000 : n) : null;
  };
  const v = sec(visitAt);
  const n = sec(now);
  if (!hours || v == null || n == null) return false;
  return n < v - hours * 3600;
};

/** true only for a booking made through the new payment: its reference code, or this browser's own mark. */
export const isNewPaymentBooking = (turnData: any, urlBookId?: unknown): boolean => {
  const t = turnData && typeof turnData === 'object' ? turnData : undefined;
  // the receipt API's own answer (doctors BookResource from params.commerce_v2): a v1 snapshot or true on, false off
  if (typeof t?.commerce_v2 === 'boolean') return t.commerce_v2;
  if (bookCommerceV2(t)) return true;
  return [urlBookId, t?.reference_code, t?.book_id].map(idOf).some(id => !!id && isVisitFeeV2Book(id));
};

/**
 * «پرداخت در مطب» (نوبتِ تازه‌ای که پولی آنلاین برایش نرفته): رسید باید مبلغِ همین نوبت را بگوید و بگوید در مطب
 * مبلغِ دیگری لازم نیست. پاسخِ رسید (`commerce_v2.prepay === false`) روی هر دستگاه می‌گوید مطبی است؛ مبلغ را فقط همین
 * مرورگر می‌داند (پیش‌فاکتورِ لحظهٔ ثبت). مبلغِ نامعلوم ⇒ toman null (رسید فقط جمله را می‌گوید، عددی نمی‌سازد).
 */
export const officeVisitBook = (turnData: any, urlBookId?: unknown): { office: boolean; toman: number | null } => {
  const t = turnData && typeof turnData === 'object' ? turnData : undefined;
  const mark = [urlBookId, t?.reference_code, t?.book_id].map(idOf).map(id => visitFeeV2Book(id)).find(Boolean);
  const snap = bookCommerceV2(t);
  const office = snap ? snap.prepay === false : !!mark?.office;
  const toman = office && typeof mark?.payable_toman === 'number' && mark.payable_toman > 0 ? mark.payable_toman : null;
  return { office, toman };
};

const PREVIEW_KEY = 'receipt_preview';

/** accounts allowed to turn the preview on (Mohammad's test account); everyone else: the parameter does nothing */
export const RECEIPT_PREVIEW_USER_IDS = ['23489442'];

/**
 * «فقط برای خودم» preview of the new receipt on every in-person booking: `?receipt_preview=1` turns it on in this
 * browser (localStorage), `?receipt_preview=0` off, only for a logged-in account in RECEIPT_PREVIEW_USER_IDS (a shared
 * link must not switch anyone else). Client only, so the server HTML is the same for every visitor.
 */
export function isReceiptPreviewOn(userId?: unknown): boolean {
  if (typeof window === 'undefined') return false;
  const id = userId == null ? '' : String(userId);
  if (!id || !RECEIPT_PREVIEW_USER_IDS.includes(id)) return false;
  try {
    const q = new URLSearchParams(window.location.search).get(PREVIEW_KEY);
    if (q === '1') window.localStorage.setItem(PREVIEW_KEY, '1');
    if (q === '0') window.localStorage.removeItem(PREVIEW_KEY);
    return window.localStorage.getItem(PREVIEW_KEY) === '1';
  } catch {
    return false;
  }
}

/** the logged-in account owns this booking (a sub-user's booking carries the main account's user_id) */
export const isBookingOwner = (turnData: any, userId?: unknown): boolean => {
  const owner = turnData && typeof turnData === 'object' ? turnData.user_id : undefined;
  return owner != null && userId != null && String(owner) !== '' && String(owner) === String(userId);
};

/**
 * Offices whose every in-person booking shows the new receipt, whatever path the booking took (owner 2026-11-22:
 * «قبض باید بهرام تو رول اوت ما باشه حتما»): Bahram Ardani's office, where an online-paid booking reached the
 * receipt without the core's commerce_v2 mark and fell back to today's receipt.
 */
export const RECEIPT_ROLLOUT_CENTER_IDS = ['ab1c52ce-3812-43d0-b261-96ef05a50ba5'];

export const isReceiptRolloutCenter = (centerId?: unknown): boolean =>
  centerId != null && RECEIPT_ROLLOUT_CENTER_IDS.includes(String(centerId).trim().toLowerCase());

/** GrowthBook flag that widens the new receipt to every in-person booking (off by default). */
export const RECEIPT_REDESIGN_ALL_FLAG = 'receipt-redesign-all';
