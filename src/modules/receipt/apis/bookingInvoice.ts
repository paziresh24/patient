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

export const useGetBookingInvoice = (bookId: string, enabled: boolean) =>
  useQuery(['bookingInvoice', bookId], () => getBookingInvoice(bookId), {
    enabled: enabled && !!bookId,
    retry: 0,
    refetchOnWindowFocus: false,
    staleTime: 5 * 60 * 1000,
  });
