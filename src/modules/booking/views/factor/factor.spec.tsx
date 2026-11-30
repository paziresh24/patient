/** @jest-environment jsdom */
import { render, screen } from '@testing-library/react';
import React from 'react';

const mockBalance = jest.fn();
const mockPaymentMethods = jest.fn();
const mockV2Breakdown = jest.fn();

jest.mock('@growthbook/growthbook-react', () => ({
  useFeatureIsOn: () => false,
}));

jest.mock('@/common/apis/services/wallet/getBalance', () => ({
  FACTOR_BALANCE_VERSION: 'v1',
  useGetBalance: () => mockBalance(),
}));

jest.mock('@/common/apis/services/factor/paymentMethods', () => ({
  useGetPaymentMethods: () => mockPaymentMethods(),
}));

jest.mock('@/modules/login/store/userInfo', () => ({
  useUserInfoStore: (sel: (s: any) => any) => sel({ isLogin: true, info: { country_code_id: 1 } }),
}));

jest.mock('@/modules/corporate/rollout', () => ({
  useCorporateMember: () => null,
}));

jest.mock('@/modules/visitPricePreview/visitPricePreview', () => ({
  FactorPricePreview: () => null,
  useFactorPreviewBreakdown: () => mockV2Breakdown(),
  useFactorPreviewMode: () => 'v2',
  useFactorPreviewOn: () => true,
}));

import { Factor } from './factor';

describe('Factor (visitFeeV2) wallet parity with regular factor', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockV2Breakdown.mockReturnValue({
      priceToman: 150000,
      shareToman: 150000,
      vatToman: 0,
      used: [],
      lines: ['بازگشت کل وجه در صورت لغو نوبت توسط پزشک'],
    });
  });

  it('when wallet covers full amount, shows wallet + online bank card and full payable amount (not 0)', () => {
    mockBalance.mockReturnValue({ data: { data: { data: { balance: 2000000 } } }, isLoading: false, isSuccess: true });
    mockPaymentMethods.mockReturnValue({
      data: {
        data: {
          data: {
            payment_methods: [
              { payment_method: 'wallet', title: 'کیف پول', html_content: '', logo: '', display_amount: '' },
              { payment_method: 'saman_topups', title: 'درگاه پرداخت سامان', html_content: '', logo: '', display_amount: '' },
            ],
          },
        },
      },
      isFetching: false,
    });
    const onPreviewPayableChange = jest.fn();
    const onSelectionChange = jest.fn();

    render(
      <Factor
        bookId="b1"
        centerId="c1"
        loading={false}
        onlyBankMethods
        previewSlug="dr-test"
        onSubmitDiscount={jest.fn()}
        onPayment={jest.fn()}
        onSelectionChange={onSelectionChange}
        onPreviewPayableChange={onPreviewPayableChange}
      />,
    );

    expect(screen.getByText('کیف پول')).toBeVisible();
    expect(screen.getByText('پرداخت آنلاین با کارت بانکی')).toBeVisible();
    expect(onSelectionChange).toHaveBeenCalledWith('wallet', false);
    expect(onPreviewPayableChange).toHaveBeenLastCalledWith(1500000);
  });

  it('when wallet is partial, deducts wallet from payable and keeps bank gateways', () => {
    mockBalance.mockReturnValue({ data: { data: { data: { balance: 500000 } } }, isLoading: false, isSuccess: true });
    mockPaymentMethods.mockReturnValue({
      data: {
        data: {
          data: {
            payment_methods: [
              { payment_method: 'saman', title: 'درگاه پرداخت سامان', html_content: '', logo: '', display_amount: '' },
              { payment_method: 'mellat', title: 'به پرداخت ملت', html_content: '', logo: '', display_amount: '' },
            ],
          },
        },
      },
      isFetching: false,
    });
    const onPreviewPayableChange = jest.fn();

    render(
      <Factor
        bookId="b1"
        centerId="c1"
        loading={false}
        onlyBankMethods
        previewSlug="dr-test"
        onSubmitDiscount={jest.fn()}
        onPayment={jest.fn()}
        onPreviewPayableChange={onPreviewPayableChange}
      />,
    );

    expect(screen.getByText('پرداخت آنلاین با کارت بانکی')).toBeVisible();
    expect(onPreviewPayableChange).toHaveBeenLastCalledWith(1000000);
  });
});
