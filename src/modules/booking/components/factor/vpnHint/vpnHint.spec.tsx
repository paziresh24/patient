import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useVpnPaymentHint } from './vpnHint';

jest.mock('@/common/components/atom/modal', () => ({
  __esModule: true,
  default: ({ isOpen, title, children, onClose }: any) =>
    isOpen ? (
      <div role="dialog" aria-label={title}>
        <button onClick={onClose}>close</button>
        {children}
      </div>
    ) : null,
}));

const Harness = ({ onPay, onSettled }: { onPay: () => void; onSettled?: () => void }) => {
  const { guard, sheet } = useVpnPaymentHint();
  return (
    <>
      <button onClick={() => guard(onPay).then(onSettled)}>pay</button>
      {sheet}
    </>
  );
};

const mockRegion = (isIran: boolean | null, delayMs = 0) => {
  (global as any).fetch = jest.fn(
    () => new Promise(r => setTimeout(() => r({ json: () => Promise.resolve(isIran === null ? { success: false } : { success: true, country_code: isIran ? "IR" : "DE" }) }), delayMs)),
  );
};

const flush = () => act(() => new Promise(r => setTimeout(r, 0)));

describe('useVpnPaymentHint', () => {
  it('shows the hint once for a foreign IP, then continues payment', async () => {
    mockRegion(false);
    const onPay = jest.fn();
    render(<Harness onPay={onPay} />);
    await flush();

    fireEvent.click(screen.getByText('pay'));
    await screen.findByRole('dialog', { name: 'فیلترشکن خود را خاموش کنید' });
    expect(onPay).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('خاموش کردم، ادامهٔ پرداخت'));
    await waitFor(() => expect(onPay).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('pay'));
    await waitFor(() => expect(onPay).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('settles without paying when the hint is dismissed', async () => {
    mockRegion(false);
    const onPay = jest.fn();
    const onSettled = jest.fn();
    render(<Harness onPay={onPay} onSettled={onSettled} />);
    await flush();

    fireEvent.click(screen.getByText('pay'));
    fireEvent.click(await screen.findByText('close'));
    await waitFor(() => expect(onSettled).toHaveBeenCalled());
    expect(onPay).not.toHaveBeenCalled();
  });

  it('never delays payment while the region lookup is still pending', async () => {
    mockRegion(false, 300);
    const onPay = jest.fn();
    render(<Harness onPay={onPay} />);

    fireEvent.click(screen.getByText('pay'));
    expect(onPay).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([true, null])('pays directly when isIran is %p', async isIran => {
    mockRegion(isIran);
    const onPay = jest.fn();
    render(<Harness onPay={onPay} />);
    await flush();

    fireEvent.click(screen.getByText('pay'));
    await waitFor(() => expect(onPay).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
