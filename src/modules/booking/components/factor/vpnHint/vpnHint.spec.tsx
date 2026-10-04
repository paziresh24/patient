import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useVpnPaymentHint } from './vpnHint';

jest.mock('@/common/components/atom/modal', () => ({
  __esModule: true,
  default: ({ isOpen, title, children }: any) => (isOpen ? <div role="dialog" aria-label={title}>{children}</div> : null),
}));

const Harness = ({ onPay }: { onPay: () => void }) => {
  const { guard, sheet } = useVpnPaymentHint();
  return (
    <>
      <button onClick={() => guard(onPay)}>pay</button>
      {sheet}
    </>
  );
};

const mockRegion = (isIran: boolean | null) => {
  (global as any).fetch = jest.fn().mockResolvedValue({ json: () => Promise.resolve({ isIran }) });
};

const renderAndWait = async (onPay: () => void) => {
  render(<Harness onPay={onPay} />);
  await waitFor(() => expect((global as any).fetch).toHaveBeenCalled());
  await act(() => Promise.resolve());
};

describe('useVpnPaymentHint', () => {
  it('shows the hint once for a foreign IP, then continues payment', async () => {
    mockRegion(false);
    const onPay = jest.fn();
    await renderAndWait(onPay);

    fireEvent.click(screen.getByText('pay'));
    expect(onPay).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'فیلترشکن خود را خاموش کنید' })).toBeInTheDocument();

    fireEvent.click(screen.getByText('خاموش کردم، ادامهٔ پرداخت'));
    expect(onPay).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('pay'));
    expect(onPay).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([true, null])('pays directly when isIran is %p', async isIran => {
    mockRegion(isIran);
    const onPay = jest.fn();
    await renderAndWait(onPay);

    fireEvent.click(screen.getByText('pay'));
    expect(onPay).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
