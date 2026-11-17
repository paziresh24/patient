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
 * The ids Katibe may know a booking by, in the order to ask. Katibe stores a booking under the core's short
 * reference code (tbl_transfer metadata.book_id = `reference_code`, e.g. `cfccdd403be6326`), not under the
 * booking's own UUID: asked with the UUID it answers 404. The UUID stays as a fallback.
 */
export const katibeInvoiceIds = (...ids: unknown[]): string[] => {
  const out: string[] = [];
  for (const id of ids) {
    const v = typeof id === 'number' ? String(id) : typeof id === 'string' ? id.trim() : '';
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
};

/** A receipt's Katibe ids: its reference code, then its booking id, then the id in the URL. */
export const receiptKatibeInvoiceIds = (turnData: any, urlBookId?: unknown): string[] =>
  katibeInvoiceIds(
    turnData && typeof turnData === 'object' ? turnData.reference_code : undefined,
    turnData && typeof turnData === 'object' ? turnData.book_id : undefined,
    urlBookId,
  );

/** Katibe has the booking as paid but not settled (inconsistent or no amount yet). */
export const isUnsettledInvoice = (inv?: BookingInvoice | null) =>
  !!inv && inv.state === 'paid' && !(inv.consistent && Number(inv.paid_amount) > 0);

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
    refetchInterval: (data?: BookingInvoice) => (isUnsettledInvoice(data) ? 30 * 1000 : false),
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
