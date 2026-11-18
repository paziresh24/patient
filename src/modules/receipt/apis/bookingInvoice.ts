import { apiGatewayClient } from '@/common/apis/client';
import { useQuery } from '@tanstack/react-query';

export interface BookingPayment {
  method: 'saman' | 'mellat' | 'wallet' | 'gateway';
  gateway_amount: number;
  wallet_amount: number;
  rrn: string | null;
  /** Tehran local time, `YYYY-MM-DD HH:mm:ss`. */
  paid_at: string | null;
}

/** Amounts are in Rial, taken from the Katibe split of the booking payment. */
export interface BookingInvoice {
  book_id: string;
  ref_id: string | null;
  center_id: string | null;
  currency: 'IRR';
  state: 'paid' | 'canceled' | 'unknown';
  base_amount: number;
  discount_amount: number;
  vat_amount: number;
  paid_amount: number | null;
  consistent: boolean;
  payment?: BookingPayment | null;
  canceled_at: string | null;
}

export const getBookingInvoice = async (bookId: string): Promise<BookingInvoice> => {
  const { data } = await apiGatewayClient.get(`/katibe/v1/receipts/bookings/${encodeURIComponent(bookId)}/invoice`, {
    timeout: 5000,
  });
  return data?.data;
};

/**
 * The ids Katibe may know a booking by, in the order given (blanks and repeats dropped). Katibe finds a booking by
 * tbl_transfer metadata.book_id: the booking's own UUID, or for some bookings (2026-11-16..18) its short reference code
 * (e.g. `cfccdd403be6326`); a 404 means «not under this id».
 */
export const katibeInvoiceIds = (...ids: unknown[]): string[] => {
  const out: string[] = [];
  for (const id of ids) {
    const v = typeof id === 'number' ? String(id) : typeof id === 'string' ? id.trim() : '';
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
};

/**
 * A receipt's Katibe ids: its booking id first (the booking service stores it as the settlement's book_id), then the id
 * in the URL, then the reference code only as a fallback for bookings stored under it (settled before the booking
 * service sent the booking id again, 2026-11-18).
 */
export const receiptKatibeInvoiceIds = (turnData: any, urlBookId?: unknown): string[] =>
  katibeInvoiceIds(
    turnData && typeof turnData === 'object' ? turnData.book_id : undefined,
    urlBookId,
    turnData && typeof turnData === 'object' ? turnData.reference_code : undefined,
  );

/** Katibe has the booking as paid but its amount not settled yet (inconsistent, or no amount). A settled 0 is settled. */
export const isUnsettledInvoice = (inv?: BookingInvoice | null) =>
  !!inv && inv.state === 'paid' && (!inv.consistent || inv.paid_amount == null);

/** How long after the payment «در حال بررسی» may be shown; past it the row is left out (nothing claimed). */
export const SETTLING_WINDOW_MS = 60 * 60 * 1000;

/** `paid_at` is Tehran local time `YYYY-MM-DD HH:mm:ss`. */
const tehranMs = (v?: string | null) => {
  const m = typeof v === 'string' ? v.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/) : null;
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)) - 3.5 * 3600 * 1000;
};

/** A real payment still settling: unsettled, and paid within the last hour (or its time not known). */
export const isPaymentSettling = (inv?: BookingInvoice | null, now: number = Date.now()) => {
  if (!isUnsettledInvoice(inv)) return false;
  const at = tehranMs(inv!.payment?.paid_at);
  return !Number.isFinite(at) || now - at <= SETTLING_WINDOW_MS;
};

/** Ask again every 30 s while settling, at most 20 times (~10 min). */
export const settlingRefetchInterval = (data: BookingInvoice | undefined, updates: number) =>
  isPaymentSettling(data) && updates < 20 ? 30 * 1000 : false;

const isNotFound = (error: any) => error?.response?.status === 404;

/**
 * The first invoice Katibe has for any of `ids`, asked one by one: the next id only after a 404 or an empty answer;
 * any other error stops (Katibe answers only the logged-in payer's own booking). undefined when none has one.
 */
export const getBookingInvoiceAny = async (ids: string[]): Promise<BookingInvoice | undefined> => {
  for (let i = 0; i < ids.length; i += 1) {
    try {
      const invoice = await getBookingInvoice(ids[i]);
      if (invoice) return invoice;
    } catch (error) {
      if (!isNotFound(error) || i === ids.length - 1) throw error;
    }
  }
  return undefined;
};

export const useGetBookingInvoiceAny = (ids: string[], enabled: boolean) =>
  useQuery(['bookingInvoiceAny', ids], () => getBookingInvoiceAny(ids), {
    enabled: enabled && ids.length > 0,
    // paid but not settled yet (right after payment): ask again every 30 s until Katibe has the amount
    refetchInterval: (data?: BookingInvoice, query?: any) => settlingRefetchInterval(data, query?.state?.dataUpdateCount ?? 0),
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 5 * 60 * 1000,
  });

export const useGetBookingInvoice = (bookId: string, enabled: boolean) =>
  useQuery(['bookingInvoice', bookId], () => getBookingInvoice(bookId), {
    enabled: enabled && !!bookId,
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 5 * 60 * 1000,
  });
