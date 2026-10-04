import { fireEvent, render, screen } from '@testing-library/react';
import PaymentMethods from './paymentMethods';

it('groups bank gateways and selects Saman when returning from Snapp', () => {
  const onSelectionChange = jest.fn();
  render(<PaymentMethods paymentMethods={[
    { payment_method: 'mellat', title: 'درگاه پرداخت ملت', logo: '/mellat.svg' },
    { payment_method: 'saman', title: 'درگاه پرداخت سامان', logo: '/saman.svg' },
    { payment_method: 'snapp', title: 'اسنپ‌پی' },
  ]} additionalContent="" selectedPaymentMethod="snapp" onSelectionChange={onSelectionChange} />);
  expect(screen.getAllByText('پرداخت آنلاین با کارت بانکی')).toHaveLength(1);
  expect(screen.getByAltText('درگاه پرداخت ملت')).toBeVisible();
  expect(screen.getByAltText('درگاه پرداخت سامان')).toBeVisible();
  expect(screen.getByText('الان ویزیت شو، بعداً پرداخت کن')).toBeVisible();
  fireEvent.click(screen.getByText('پرداخت آنلاین با کارت بانکی'));
  expect(onSelectionChange).toHaveBeenLastCalledWith('saman');
});
