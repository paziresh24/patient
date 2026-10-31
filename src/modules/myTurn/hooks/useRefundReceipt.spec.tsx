import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { ReactNode } from 'react';

const mockFlags: Record<string, boolean> = {};
const mockGet = jest.fn();
const mockSendEvent = jest.fn();

jest.mock('@growthbook/growthbook-react', () => ({ useFeatureIsOn: (key: string) => !!mockFlags[key] }));
jest.mock('@/common/apis/client', () => ({ apiGatewayClient: { get: (...args: unknown[]) => mockGet(...args) } }));
jest.mock('@/common/services/splunk', () => ({ splunkInstance: () => ({ sendEvent: mockSendEvent }) }));

import { RefundReceiptCard, formatTehranStamp } from '../components/refundReceiptCard/refundReceiptCard';
import { BookingRefundInvoice, refundPollInterval, toRefundReceipt, useRefundReceipt } from './useRefundReceipt';

const invoice = (refund: Partial<NonNullable<BookingRefundInvoice['refund']>> | null): BookingRefundInvoice => ({
  paid_amount: 6000000,
  canceled_at: '2026-10-30 12:34:47',
  refund:
    refund === null
      ? null
      : {
          state: 'original_rail_done',
          final: true,
          destination_label: 'درخواست برگشت مبلغ پرداختی به کارت ‎502229****9351‎ ثبت شد و تا چند ساعت آینده واریز می‌شود',
          refund_reference_id: '778899',
          ...refund,
        },
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
);
let seq = 0;
const hook = (enabled = true, bookId = `B-${++seq}`) =>
  renderHook(() => useRefundReceipt({ bookId, enabled, page: 'receipt' }), { wrapper });

beforeEach(() => {
  mockFlags['refund-destination-choice'] = true;
  mockFlags['refund-receipt-card'] = true;
  mockGet.mockReset().mockResolvedValue({ data: { status: true, data: invoice({}) } });
  mockSendEvent.mockReset();
});

describe('toRefundReceipt', () => {
  it('card refund: the SMS sentence, amount in toman, cancel time, bank reference', () => {
    expect(toRefundReceipt(invoice({}))).toEqual({
      label: expect.stringContaining('ثبت شد'),
      amount: 600000,
      canceledAt: '2026-10-30 12:34:47',
      reference: '778899',
      final: true,
    });
  });

  it('wallet: same sentence as the SMS, no bank reference', () => {
    const r = toRefundReceipt(
      invoice({ state: 'wallet', destination_label: 'مبلغ پرداختی به کیف پول شما برگشت', refund_reference_id: null }),
    );
    expect(r?.label).toBe('مبلغ پرداختی به کیف پول شما برگشت');
    expect(r?.reference).toBeNull();
  });

  it('nothing to say: no refund, unknown state or no sentence → null', () => {
    expect(toRefundReceipt(invoice(null))).toBeNull();
    expect(toRefundReceipt(invoice({ state: 'unknown' }))).toBeNull();
    expect(toRefundReceipt(invoice({ destination_label: null }))).toBeNull();
    expect(toRefundReceipt(null)).toBeNull();
  });
});

describe('refundPollInterval', () => {
  it('no refund yet (cancel not in Katibe): poll briefly, then stop', () => {
    expect(refundPollInterval(invoice(null), 1)).toBe(30_000);
    expect(refundPollInterval(invoice(null), 6)).toBe(false);
  });
  it('card refund in progress: poll until final, capped', () => {
    expect(refundPollInterval(invoice({ state: 'original_rail_pending', final: false }), 3)).toBe(30_000);
    expect(refundPollInterval(invoice({ state: 'original_rail_pending', final: false }), 20)).toBe(false);
  });
  it('final, unknown or no sentence: never poll', () => {
    expect(refundPollInterval(invoice({}), 1)).toBe(false);
    expect(refundPollInterval(invoice({ state: 'unknown', final: false }), 1)).toBe(false);
    expect(refundPollInterval(invoice({ destination_label: null, final: false }), 1)).toBe(false);
  });
});

describe('useRefundReceipt', () => {
  it('shown only with both flags: choice rollout and the card kill switch', async () => {
    mockFlags['refund-receipt-card'] = false;
    const { result } = hook();
    expect(result.current).toBeNull();
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('outside the choice rollout: no request, no card', () => {
    mockFlags['refund-destination-choice'] = false;
    const { result } = hook();
    expect(result.current).toBeNull();
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('not a canceled paid booking (enabled=false): no request', () => {
    const { result } = hook(false);
    expect(result.current).toBeNull();
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('reads the invoice and logs «shown» once', async () => {
    const { result } = hook(true, 'B-shown');
    await waitFor(() => expect(result.current).not.toBeNull());
    expect(mockGet).toHaveBeenCalledWith('/katibe/v1/receipts/bookings/B-shown/invoice', expect.anything());
    await waitFor(() => expect(mockSendEvent).toHaveBeenCalledTimes(1));
    expect(mockSendEvent.mock.calls[0][0]).toMatchObject({
      group: 'refund-receipt-card',
      type: 'shown',
      event: { book_id: 'B-shown', state: 'original_rail_done', has_reference: true },
    });
  });

  it('service error: no card, «error» logged with the status; 404 is normal and not logged', async () => {
    mockGet.mockRejectedValue(Object.assign(new Error('x'), { response: { status: 502 } }));
    const { result } = hook();
    await waitFor(() => expect(mockSendEvent).toHaveBeenCalled());
    expect(result.current).toBeNull();
    expect(mockSendEvent.mock.calls[0][0]).toMatchObject({ type: 'error', event: { http_status: 502 } });

    mockSendEvent.mockReset();
    mockGet.mockReset().mockRejectedValue(Object.assign(new Error('x'), { response: { status: 404 } }));
    const second = hook(true, 'B-404');
    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    await new Promise(r => setTimeout(r, 20));
    expect(second.result.current).toBeNull();
    expect(mockSendEvent).not.toHaveBeenCalled();
  });

  it('same booking remounted (list re-render): «shown» is logged once', async () => {
    const first = hook(true, 'B-once');
    await waitFor(() => expect(mockSendEvent).toHaveBeenCalledTimes(1));
    first.unmount();
    const again = hook(true, 'B-once');
    await waitFor(() => expect(again.result.current).not.toBeNull());
    expect(mockSendEvent).toHaveBeenCalledTimes(1);
  });
});

describe('RefundReceiptCard', () => {
  it('renders the sentence and the rows; nothing without a receipt', () => {
    const { container, rerender } = render(<RefundReceiptCard receipt={toRefundReceipt(invoice({}))} />);
    expect(screen.getByText(/ثبت شد/)).toBeTruthy();
    expect(screen.getByText('مبلغ')).toBeTruthy();
    expect(screen.getByText('زمان لغو')).toBeTruthy();
    expect(screen.getByText('شناسهٔ پیگیری بانک')).toBeTruthy();
    rerender(<RefundReceiptCard receipt={null} />);
    expect(container.innerHTML).toBe('');
  });

  it('formats Tehran wall-clock as a Persian date', () => {
    expect(formatTehranStamp('2026-10-30 12:34:47')).toMatch(/۱۴۰۵\/۰۸\/۰۸ ساعت ۱۲:۳۴/);
    expect(formatTehranStamp(null)).toBeNull();
  });
});
