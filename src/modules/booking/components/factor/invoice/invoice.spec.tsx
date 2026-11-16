import { render, screen } from '@testing-library/react';
import Invoice from './invoice';

describe('online visit payment details', () => {
  it('prepaid test doctor: the wallet always comes off first, as Katibe charges; a covering wallet leaves nothing to pay', () => {
    const pay = jest.fn();
    const card = (wallet: number) => (
      <Invoice
        priceText="حق ویزیت"
        price="5000000"
        totalPrice="3500000"
        creditRows={[{ label: 'سهم تامین اجتماعی', amountRial: 1500000 }]}
        walletAmount={wallet}
        walletAlwaysFirst
        notes={['بازگشت کل وجه در صورت لغو نوبت توسط پزشک یا عدم حضور وی.']}
        loading={false}
        onPayableAmountChange={pay}
      />
    );
    const { rerender } = render(card(0));
    expect(pay).toHaveBeenLastCalledWith(3500000);
    expect(screen.getByText('سهم تامین اجتماعی')).toBeVisible();
    expect(screen.getByTestId('invoice-notes')).toHaveTextContent('بازگشت کل وجه در صورت لغو نوبت توسط پزشک');
    rerender(card(1000000));
    expect(pay).toHaveBeenLastCalledWith(2500000);
    rerender(card(3500000));
    expect(pay).toHaveBeenLastCalledWith(0);
    rerender(card(9000000));
    expect(pay).toHaveBeenLastCalledWith(0);
  });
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
