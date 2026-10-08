import { render, screen } from '@testing-library/react';
import Invoice from './invoice';

describe('online visit payment details', () => {
  it('shows the breakdown immediately and reports the same payable amount for the payment bar', () => {
    const onPayableAmountChange = jest.fn();
    const { rerender } = render(
      <Invoice
        priceText="مبلغ ویزیت"
        price="1000000"
        totalPrice="800000"
        discount="200000"
        walletAmount={300000}
        loading={false}
        onPayableAmountChange={onPayableAmountChange}
      />,
    );
    expect(screen.getByText('مبلغ ویزیت')).toBeVisible();
    expect(screen.getAllByText('جمع تخفیف‌ها')).toHaveLength(1);
    expect(screen.getByText('50,000')).toBeVisible();
    expect(onPayableAmountChange).toHaveBeenLastCalledWith(500000);
    rerender(
      <Invoice
        priceText="مبلغ ویزیت"
        totalPrice="800000"
        walletAmount={300000}
        extraWalletTopupEnabled
        extraWalletTopupRial={200000}
        loading={false}
        onPayableAmountChange={onPayableAmountChange}
      />,
    );
    expect(screen.getByText('100,000')).toBeVisible();
    expect(onPayableAmountChange).toHaveBeenLastCalledWith(1000000);
  });
  it('does not expose a stale amount while the invoice is loading', () => {
    const onPayableAmountChange = jest.fn();
    render(<Invoice priceText="مبلغ ویزیت" totalPrice="800000" loading onPayableAmountChange={onPayableAmountChange} />);
    expect(onPayableAmountChange).toHaveBeenLastCalledWith(undefined);
    expect(screen.queryByText('80,000')).not.toBeInTheDocument();
  });
});
