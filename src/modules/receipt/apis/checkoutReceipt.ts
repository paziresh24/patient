import { apiGatewayClient } from '@/common/apis/client';
import { useQuery } from '@tanstack/react-query';

/**
 * فاکتورِ چک‌اوتِ کتیبه — منبعِ واحدِ مبلغ و وضعیتِ قبض، هم برای پرداخت آنلاین هم «پرداخت در مطب» (حجت خواجوی ۲۰۲۶-۱۱-۲۲):
 * GET /katibe/v1/receipts/checkouts/{receipt_id}، بی‌ورود، فقط UUID (غیر UUID ⇒ ۴۰۰)، ناموجود ⇒ ۴۰۴.
 * receipt_id همان book_id (UUID)ِ نوبت است (پاسخ دستیار حجت؛ از کدِ katibe-core: hold_token.receipt_id = metadata.book_id).
 * مبلغ‌ها ریال‌اند. هویتِ بیمار و سهمِ پلتفرم در پاسخ نیست.
 */
export type CheckoutReceiptStatus = 'pending_payment' | 'paid' | 'pay_at_site' | 'canceled' | 'expired';

export interface CheckoutReceipt {
  receipt_id: string;
  status: CheckoutReceiptStatus | string;
  amount: { currency: 'IRR'; base: number; discount: number; vat: number; total: number };
  payment_terms: 'prepay_full' | 'at_site' | string;
  lines?: { title: string; amount: number }[];
  cancellation_rule?: { refund_percent: number; until_hours_before: number }[];
  book_time_ms?: number;
  created_at?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isReceiptUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v.trim());

/** شناسه‌های UUIDِ نوبت به ترتیبِ اولویت: book_id جزئیاتِ نوبت، بعد شناسهٔ آدرس (غیر UUID، مثل کدِ پیگیری، کنار می‌رود). */
export const checkoutReceiptIds = (turnData: any, urlBookId?: unknown): string[] => {
  const out: string[] = [];
  for (const id of [turnData && typeof turnData === 'object' ? turnData.book_id : undefined, urlBookId]) {
    if (isReceiptUuid(id) && !out.includes(id.trim())) out.push(id.trim());
  }
  return out;
};

export const getCheckoutReceipt = async (receiptId: string): Promise<CheckoutReceipt | undefined> => {
  try {
    const { data } = await apiGatewayClient.get(`/katibe/v1/receipts/checkouts/${encodeURIComponent(receiptId)}`, { timeout: 5000 });
    return data?.status === false ? undefined : data?.data;
  } catch (error: any) {
    // ۴۰۴ = برای این نوبت فاکتورِ چک‌اوت نیست (نوبتِ قدیمی)؛ ۴۰۰ = UUID نبود
    if (error?.response?.status === 404 || error?.response?.status === 400) return undefined;
    throw error;
  }
};

/** اولین فاکتورِ چک‌اوتی که کتیبه برای یکی از شناسه‌ها دارد؛ undefined ⇒ مسیرِ قبلیِ قبض. */
export const getCheckoutReceiptAny = async (ids: string[]): Promise<CheckoutReceipt | undefined> => {
  for (const id of ids) {
    const r = await getCheckoutReceipt(id);
    if (r) return r;
  }
  return undefined;
};

export const useGetCheckoutReceipt = (ids: string[], enabled: boolean) =>
  useQuery(['checkoutReceipt', ids], () => getCheckoutReceiptAny(ids), {
    enabled: enabled && ids.length > 0,
    retry: 0,
    refetchOnWindowFocus: false,
    // وضعیتِ پرداخت ممکن است بعد از برگشت از درگاه عوض شود؛ کتیبه no-store می‌دهد
    staleTime: 30 * 1000,
  });

/** آنچه قبض از فاکتور می‌خواهد: پرداخت‌شدهٔ آنلاین، یا پرداخت در مطب با مبلغ. بقیهٔ وضعیت‌ها ⇒ null (مسیرِ قبلی). */
export const checkoutReceiptMoney = (r?: CheckoutReceipt | null): { paidOnline: boolean; office: boolean; toman: number } | null => {
  if (!r || !r.amount) return null;
  const total = Number(r.amount.total);
  if (!Number.isFinite(total) || total <= 0) return null;
  const toman = Math.round(total / 10);
  if (r.status === 'paid') return { paidOnline: true, office: false, toman };
  if (r.status === 'pay_at_site' || (r.payment_terms === 'at_site' && r.status !== 'canceled' && r.status !== 'expired'))
    return { paidOnline: false, office: true, toman };
  return null;
};
