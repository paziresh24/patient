import { apiGatewayClient } from '@/common/apis/client';
import { splunkInstance } from '@/common/services/splunk';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { REFUND_DESTINATION_CHOICE_FLAG } from './useRefundDestinationChoice';

/**
 * GrowthBook kill switch of the refund card on a canceled booking. The card is shown only to users who also
 * have REFUND_DESTINATION_CHOICE_FLAG, so it follows that rollout; this flag only turns the card off on its own.
 */
export const REFUND_RECEIPT_CARD_FLAG = 'refund-receipt-card';

export type RefundState =
  | 'wallet'
  | 'original_rail_done'
  | 'original_rail_failed'
  | 'original_rail_pending'
  | 'original_rail_unconfirmed'
  | 'unknown';

/** Katibe GET /katibe/v1/receipts/bookings/{book_id}/invoice — only the fields the card reads. */
export interface BookingRefundInvoice {
  paid_amount: number;
  /** The original payment; `rrn` = شماره مرجع of the gateway payment. */
  payment?: { rrn?: string | null } | null;
  canceled_at: string | null;
  refund: {
    state: RefundState;
    final: boolean;
    destination_label: string | null;
    refund_reference_id: string | null;
    /** The card refund failed and the money is still in the wallet (older Katibe: absent). */
    wallet_holds_refund?: boolean;
    /** Snapp Pay transaction id (what the Snapp app shows); only for a Snapp payment. */
    snapp_payment_id?: string | null;
    refunded_at?: string | null;
    /** Receipt texts (not the SMS): a fact after the money went back, the SMS sentence while in progress. */
    receipt_label?: string | null;
    receipt_short?: string | null;
    receipt_hint?: string | null;
  } | null;
}

export const getBookingInvoice = async (bookId: string): Promise<BookingRefundInvoice | null> => {
  const { data } = await apiGatewayClient.get(`/katibe/v1/receipts/bookings/${encodeURIComponent(bookId)}/invoice`, {
    timeout: 5000,
  });
  return data?.status === true ? data.data : null;
};

/**
 * Katibe finds a booking by the id it stored (tbl_transfer metadata.book_id): the booking's own id on the old path, the
 * reference code (ref_id) on the new visit-fee checkout. Ask the ids in order: a 404 = «not under this id», try the next;
 * any other error stops. All 404 = not a Katibe-paid booking (the last 404 is thrown, as before).
 */
export const getBookingInvoiceByAny = async (ids: string[]): Promise<BookingRefundInvoice | null> => {
  let notFound: unknown = null;
  for (const id of ids) {
    try {
      const invoice = await getBookingInvoice(id);
      if (invoice) return invoice;
    } catch (error) {
      if ((error as { response?: { status?: number } } | null)?.response?.status !== 404) throw error;
      notFound = error;
    }
  }
  if (notFound) throw notFound;
  return null;
};

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Unique ids; a UUID-shaped one (old path book.id) goes first so an old booking never costs an extra 404 (and primary query); the rest keep their order. */
export const uniqueIds = (ids: Array<string | number | null | undefined>) => {
  const list = Array.from(new Set(ids.map(id => String(id ?? '').trim()).filter(Boolean)));
  return [...list.filter(id => UUID_SHAPE.test(id)), ...list.filter(id => !UUID_SHAPE.test(id))];
};

export interface RefundReceipt {
  /** Full sentence for the receipt page (amount, date, destination) — Katibe `receipt_label`. */
  label: string;
  /** One line for the «نوبت‌های من» strip — Katibe `receipt_short`. */
  short: string;
  /** Optional follow-up line (e.g. ask the bank with the tracking id). */
  hint: string | null;
  /** شناسهٔ پیگیری استرداد (Refund_ReferenceId / Reverse_StraceNo). */
  reference: string | null;
  /** شماره مرجع of the original card payment (RRN); only for a card refund. */
  rrn: string | null;
  /** شناسهٔ پرداخت اسنپ‌پی; replaces شماره مرجع for a Snapp payment. */
  snappId: string | null;
  /** Card refund failed, money still in the wallet: the ids are useless, show «درخواست تسویه» instead. */
  walletHoldsRefund: boolean;
  final: boolean;
}

/**
 * null = show nothing: no refund, state unknown, or no receipt text from Katibe. The SMS sentence
 * (`destination_label`) is never used here: it says «تا چند ساعت آینده», wrong on a receipt opened days later.
 */
export const toRefundReceipt = (invoice: BookingRefundInvoice | null | undefined): RefundReceipt | null => {
  const refund = invoice?.refund;
  if (!refund || refund.state === 'unknown' || !refund.receipt_label || !refund.receipt_short) return null;
  return {
    label: refund.receipt_label,
    short: refund.receipt_short,
    hint: refund.receipt_hint || null,
    reference: refund.refund_reference_id || null,
    rrn: refund.state.startsWith('original_rail') ? invoice!.payment?.rrn || null : null,
    snappId: refund.snapp_payment_id || null,
    walletHoldsRefund: refund.wallet_holds_refund === true,
    final: refund.final,
  };
};

/**
 * Refetch every 30 s only while there is something to wait for, with a cap:
 * - no refund yet (the cancel has not reached Katibe; e.g. right after cancelling in this session): up to ~3 min;
 * - a card shown but not final (refund to the bank in progress): up to ~10 min.
 * Anything else (final, unknown state, no sentence) is not polled.
 */
export const refundPollInterval = (data: BookingRefundInvoice | null | undefined, updates: number): number | false => {
  if (!data?.refund) return updates < 6 ? 30_000 : false;
  const receipt = toRefundReceipt(data);
  return receipt && !receipt.final && updates < 20 ? 30_000 : false;
};

/** One Splunk event per booking and page per browser session (lists remount cards). */
const logged = new Set<string>();

/**
 * «پول این نوبت کجا رفت» for a canceled, paid booking. Reads Katibe's invoice (the same source as the cancel SMS),
 * so the card always matches the destination the patient picked. Any failure = no card (today's page).
 */
export const useRefundReceipt = ({
  bookId,
  bookIds,
  enabled,
  page,
}: {
  bookId?: string;
  /** other ids the booking may be stored under, asked first (e.g. the reference code of a visit-fee booking) */
  bookIds?: Array<string | number | null | undefined>;
  enabled: boolean;
  page: 'receipt' | 'appointments';
}) => {
  const ids = uniqueIds([...(bookIds ?? []), bookId]);
  const primaryId = ids[0];
  const isChoiceOn = useFeatureIsOn(REFUND_DESTINATION_CHOICE_FLAG);
  const isCardOn = useFeatureIsOn(REFUND_RECEIPT_CARD_FLAG);
  const active = isChoiceOn && isCardOn && enabled && !!primaryId;

  const query = useQuery(['bookingRefundInvoice', primaryId], () => getBookingInvoiceByAny(ids), {
    enabled: active,
    retry: 0,
    refetchOnWindowFocus: false,
    refetchInterval: (data, q) => refundPollInterval(data, q.state.dataUpdateCount),
    staleTime: 60_000,
  });

  const receipt = active && query.isSuccess ? toRefundReceipt(query.data) : null;

  // Polling has ended (or never started) for this booking: the result is what the patient will see.
  const updates = useQueryClient().getQueryState(['bookingRefundInvoice', primaryId])?.dataUpdateCount ?? 0;
  const settled = query.isSuccess && refundPollInterval(query.data, updates) === false;
  useEffect(() => {
    if (!active || !bookId) return;
    const send = (type: string, event: Record<string, unknown>) => {
      const key = `${bookId}:${page}:${type}`;
      if (logged.has(key)) return;
      logged.add(key);
      splunkInstance('booking-v2').sendEvent({ group: 'refund-receipt-card', type, event: { book_id: bookId, page, ...event } });
    };
    if (query.isError) {
      const error = query.error as { response?: { status?: number }; code?: string } | null;
      // 404 = not a Katibe-paid booking (other server, unpaid): normal, not logged.
      if (error?.response?.status === 404) return;
      send('error', { http_status: error?.response?.status ?? null, error_code: error?.code ?? null });
    } else if (receipt) {
      send('shown', { state: query.data?.refund?.state ?? null, final: receipt.final, has_reference: !!receipt.reference });
    } else if (settled) {
      // Nothing to show after waiting: why (no refund yet / unknown / no sentence).
      send('none', { state: query.data?.refund?.state ?? null });
    }
  }, [active, bookId, query.isError, !!receipt, receipt?.final, settled]);

  return receipt;
};
