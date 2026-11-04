import type { PaymentStatus } from '../types';

const CANONICAL = new Set<string>(['paid', 'not_paid', 'refunded', 'refund_request', 'not-need-to-pay', 'pay_at_clinic']);

const DRDR_INVOICE_STATUS_MAP: Record<string, string> = { 91: 'pay_at_clinic' };

const ALIAS_MAP: Record<string, string> = {
  unpaid: 'not_paid',
  'not paid': 'not_paid',
  'not - paid': 'not_paid',
  paying: 'not_paid',
  '1': 'not-need-to-pay',
  '2': 'not_paid',
  '3': 'paid',
  '4': 'refunded',
  '7': 'refund_request',
  'refund-request': 'refund_request',
  'not-need-to-pay': 'not-need-to-pay',
  'pay-at-clinic': 'pay_at_clinic',
  pay_at_clinic: 'pay_at_clinic',
};

const PERSIAN_MAP: Record<string, string> = {
  'پرداخت شده': 'paid',
  'پرداخت نشده': 'not_paid',
  'استرداد شده': 'refunded',
  'پرداخت غیرفعال': 'not-need-to-pay',
  'در مطب': 'pay_at_clinic',
  'پرداخت در مطب': 'pay_at_clinic',
  'پرداخت در محل': 'pay_at_clinic',
};

export function normalizePaymentStatus(raw?: string | number | null): PaymentStatus {
  if (raw == null || String(raw).trim() === '') return 'not-need-to-pay';

  const original = String(raw).trim();
  if (CANONICAL.has(original)) return original;

  const persian = PERSIAN_MAP[original];
  if (persian) return persian;

  const lowered = original.toLowerCase();
  if (CANONICAL.has(lowered)) return lowered;

  const alias = ALIAS_MAP[lowered];
  if (alias) return alias;

  const drdrMatch = /^drdr_invoice_status_(\d+)$/i.exec(lowered);
  if (drdrMatch) return DRDR_INVOICE_STATUS_MAP[drdrMatch[1]] ?? 'pay_at_clinic';

  if (/^doctoreto_/.test(lowered) || /^drdr_/.test(lowered)) return 'pay_at_clinic';

  if (lowered.includes('refund')) return lowered.includes('request') ? 'refund_request' : 'refunded';

  if (lowered.includes('paid') && !lowered.includes('unpaid') && !lowered.includes('not')) return 'paid';

  return 'not-need-to-pay';
}

export function paymentNeedsAttention(status?: PaymentStatus): boolean {
  return normalizePaymentStatus(status) === 'not_paid';
}

/** Tailwind classes for the payment chip on a row */
export function paymentChipClass(status?: PaymentStatus): string {
  const normalized = normalizePaymentStatus(status);
  if (normalized === 'paid') return 'bg-emerald-50 text-emerald-700';
  if (normalized === 'not_paid') return 'bg-red-50 text-red-700';
  if (normalized === 'pay_at_clinic') return 'bg-amber-50 text-amber-700';
  return 'bg-slate-100 text-slate-700';
}

export const isPaidPaymentStatus = (status?: PaymentStatus): boolean => normalizePaymentStatus(status) === 'paid';

/** هر نوبتی که پرداخت آنلاین نشده — شامل «پرداخت نشده»، «پرداخت غیرفعال» و بدون وضعیت */
export function isUnpaidPaymentStatus(status?: PaymentStatus): boolean {
  const normalized = normalizePaymentStatus(status);
  return normalized !== 'paid' && normalized !== 'refunded' && normalized !== 'refund_request';
}
