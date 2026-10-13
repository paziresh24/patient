import { CENTERS } from '@/common/types/centers';
import type { BookingInvoice } from '../apis/bookingInvoice';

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
}

export const VAT_ROW_TITLE = 'مالیات بر ارزش افزوده (سهم خدمات پلتفرم)';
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
    return { services: rows, extraRows: [], totalLabel: 'مبلغ پرداختی:', total: null, note: null, loading: true };
  }

  const data = katibe.status === 'success' ? katibe.data : null;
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
    };
  }

  // Online visits carry VAT the receipt does not know about: do not print a wrong total.
  if (centerId === CENTERS.CONSULT) {
    return { services: rows, extraRows: [], totalLabel: 'مبلغ پرداختی:', total: null, note: ONLINE_TOTAL_NOTE, loading: false };
  }

  // In-person bookings have no platform fee or VAT: the paid amount is the booked cost.
  return { services: rows, extraRows: [], totalLabel: 'مبلغ پرداختی:', total: sumCost, note: null, loading: false };
};
