import { CENTERS } from '@/common/types/centers';
import type { BookingInvoice, BookingPayment } from '../apis/bookingInvoice';

export interface InvoiceService {
  id?: string;
  title?: string;
  service_free_price?: number;
  discount?: number;
  cost?: number;
}

export type KatibeInvoiceState =
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'success'; data: BookingInvoice };

export interface InvoiceSummary {
  services: { key: string; title: string; price: number; discount: number; final: number }[];
  extraRows: { key: string; title: string; amount: number }[];
  totalLabel: string;
  total: number | null;
  note: string | null;
  loading: boolean;
  /** Set when no invoice may be issued (e.g. canceled booking); the page shows this instead. */
  blockedMessage: string | null;
  paymentRows: { key: string; title: string; value: string }[];
}

export const VAT_ROW_TITLE = 'مالیات بر ارزش افزوده (سهم خدمات پلتفرم)';
export const CANCELED_MESSAGE = 'این نوبت لغو شده است و فاکتور ندارد';
const GATEWAY_TITLE: Record<string, string> = { saman: 'درگاه بانک سامان', mellat: 'درگاه بانک ملت', gateway: 'درگاه بانکی' };

const formatRial = (amount: number) => amount.toLocaleString('en-US');

/** `YYYY-MM-DD HH:mm:ss` in Tehran time → Persian date and time. */
export const formatPaidAt = (paidAt: string) => {
  const date = new Date(`${paidAt.replace(' ', 'T')}+03:30`);
  if (Number.isNaN(date.getTime())) return paidAt;
  const day = date.toLocaleDateString('fa-IR', { timeZone: 'Asia/Tehran' });
  const time = date.toLocaleTimeString('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit' });
  return `${day} - ${time}`;
};

export const buildPaymentRows = (payment?: BookingPayment | null): InvoiceSummary['paymentRows'] => {
  if (!payment) return [];
  const gateway = GATEWAY_TITLE[payment.method];
  let method = 'کیف پول';
  if (gateway) {
    method =
      payment.wallet_amount > 0
        ? `${gateway} (${formatRial(payment.gateway_amount)} ریال) + کیف پول (${formatRial(payment.wallet_amount)} ریال)`
        : gateway;
  }
  const rows = [{ key: 'method', title: 'روش پرداخت', value: method }];
  if (gateway && payment.rrn) rows.push({ key: 'rrn', title: 'کد رهگیری بانکی (RRN)', value: payment.rrn });
  if (payment.paid_at) rows.push({ key: 'paid_at', title: 'تاریخ و ساعت پرداخت', value: formatPaidAt(payment.paid_at) });
  return rows;
};

export const ONLINE_TOTAL_NOTE = 'مبلغ نهایی پرداختی در بخش تراکنش‌های کیف پول قابل مشاهده است';

/**
 * The legacy invoice summed `services[].cost` from the booking receipt, which has no VAT,
 * so an online visit invoice showed less than the patient paid (ticket 818110).
 * With Katibe data the total is the amount actually withdrawn from the patient.
 */
export const buildInvoiceSummary = (services: InvoiceService[] = [], centerId: string, katibe: KatibeInvoiceState): InvoiceSummary => {
  const sumCost = services.reduce((sum, item) => sum + (item.cost ?? 0), 0);

  if (katibe.status === 'off') {
    return {
      services: services.map((item, index) => ({
        key: item.id ?? String(index),
        title: item.title ?? '',
        price: item.service_free_price ?? 0,
        discount: item.discount ?? 0,
        final: item.cost ?? 0,
      })),
      extraRows: [],
      totalLabel: 'جمع هزینه ها:',
      total: sumCost,
      note: null,
      loading: false,
      blockedMessage: null,
      paymentRows: [],
    };
  }

  // service_free_price can differ from what was booked; the booked price is `cost`.
  const rows = services.map((item, index) => ({
    key: item.id ?? String(index),
    title: item.title ?? '',
    price: item.cost ?? 0,
    discount: 0,
    final: item.cost ?? 0,
  }));

  if (katibe.status === 'loading') {
    return { services: rows, extraRows: [], totalLabel: 'مبلغ پرداختی:', total: null, note: null, loading: true, blockedMessage: null, paymentRows: [] };
  }

  const data = katibe.status === 'success' ? katibe.data : null;

  // The payment of a canceled booking was returned: no invoice is issued for it.
  if (data?.state === 'canceled') {
    return { services: rows, extraRows: [], totalLabel: 'مبلغ پرداختی:', total: null, note: null, loading: false, blockedMessage: CANCELED_MESSAGE, paymentRows: [] };
  }
  const usable = !!data && data.state === 'paid' && data.consistent && data.paid_amount != null && data.base_amount === sumCost;

  if (usable && data) {
    const extraRows: InvoiceSummary['extraRows'] = [];
    if (data.discount_amount > 0) extraRows.push({ key: 'discount', title: 'تخفیف', amount: -data.discount_amount });
    if (data.vat_amount > 0) extraRows.push({ key: 'vat', title: VAT_ROW_TITLE, amount: data.vat_amount });
    return {
      services: rows,
      extraRows,
      totalLabel: 'مبلغ پرداختی:',
      total: data.paid_amount,
      note: null,
      loading: false,
      blockedMessage: null,
      paymentRows: buildPaymentRows(data.payment),
    };
  }

  // Online visits carry VAT the receipt does not know about: do not print a wrong total.
  if (centerId === CENTERS.CONSULT) {
    return { services: rows, extraRows: [], totalLabel: 'مبلغ پرداختی:', total: null, note: ONLINE_TOTAL_NOTE, loading: false, blockedMessage: null, paymentRows: [] };
  }

  // In-person bookings have no platform fee or VAT: the paid amount is the booked cost.
  return { services: rows, extraRows: [], totalLabel: 'مبلغ پرداختی:', total: sumCost, note: null, loading: false, blockedMessage: null, paymentRows: [] };
};
