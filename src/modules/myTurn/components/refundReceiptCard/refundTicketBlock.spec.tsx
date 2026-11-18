/** @jest-environment jsdom */
import { render, screen } from '@testing-library/react';
import React from 'react';
import { RefundReceipt } from '@/modules/myTurn/hooks/useRefundReceipt';
import { RefundTicketBlock } from './refundReceiptCard';

const receipt = (over: Partial<RefundReceipt> = {}): RefundReceipt => ({
  label: 'برگشت ۹٬۰۰۰ تومان به کارت ثبت شد',
  short: '۹٬۰۰۰ تومان به کارت برگشت داده شد',
  hint: null,
  reference: '792426',
  rrn: '225321740741',
  snappId: null,
  walletHoldsRefund: false,
  final: true,
  ...over,
});

describe('RefundTicketBlock (کادر استرداد داخل بلیط قبض جدید)', () => {
  it('بی receipt هیچ نشان نمی‌دهد', () => {
    const { container } = render(<RefundTicketBlock receipt={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('متن، شناسهٔ پیگیری استرداد و شماره مرجع را نشان می‌دهد', () => {
    render(<RefundTicketBlock receipt={receipt()} />);
    const block = screen.getByTestId('refund-ticket-block');
    expect(block.textContent).toContain('پول این نوبت');
    expect(block.textContent).toContain('برگشت ۹٬۰۰۰ تومان به کارت ثبت شد');
    expect(block.textContent).toContain('792426');
    expect(block.textContent).toContain('225321740741');
    expect(screen.queryByTestId('refund-settlement-button')).toBeNull();
  });

  it('پرداخت اسنپ‌پی: شناسهٔ اسنپ‌پی به‌جای شماره مرجع', () => {
    render(<RefundTicketBlock receipt={receipt({ snappId: 'sn-1' })} />);
    const text = screen.getByTestId('refund-ticket-block').textContent ?? '';
    expect(text).toContain('sn-1');
    expect(text).not.toContain('225321740741');
  });

  it('پول در کیف مانده: دکمهٔ درخواست تسویه، بی شناسه‌ها', () => {
    render(<RefundTicketBlock receipt={receipt({ walletHoldsRefund: true })} />);
    expect(screen.getByTestId('refund-settlement-button')).toBeTruthy();
    expect(screen.getByTestId('refund-ticket-block').textContent).not.toContain('792426');
  });
});
