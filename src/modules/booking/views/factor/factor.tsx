import Alert from '@/common/components/atom/alert/alert';
import Text from '@/common/components/atom/text';
import WarningIcon from '@/common/components/icons/warning';
import { CENTERS } from '@/common/types/centers';
import clsx from 'clsx';
import { addCommas } from '@persian-tools/persian-tools';
import isEmpty from 'lodash/isEmpty';
import { useState, useEffect } from 'react';
import Discount from '../../components/factor/discount';
import Invoice from '../../components/factor/invoice';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { FACTOR_BALANCE_VERSION, useGetBalance } from '@/common/apis/services/wallet/getBalance';
import { useGetPaymentMethods } from '@/common/apis/services/factor/paymentMethods';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import PaymentMethods from '../../components/factor/paymentMethods';
import { FACTOR_EXTRA_WALLET_TOPUP_FEATURE, isSnappPaymentMethod } from '@/modules/booking/constants/extraWalletTopup';
import { tomanToRial } from '@/modules/booking/utils/encodeExtraWalletTopupPaymentMethod';
import { CORPORATE_PAYMENT_METHOD, corporatePaymentMethodFor } from '@/modules/corporate/components/factor';
import { useCorporateMember } from '@/modules/corporate/rollout';
import { isCheckoutPaymentMethod } from '@/modules/visitFeeV2/visitFeeV2';
import { FactorPricePreview, useFactorPreviewBreakdown, useFactorPreviewMode, useFactorPreviewOn } from '@/modules/visitPricePreview/visitPricePreview';
import { invoiceLabels } from './invoiceLabels';

interface FactorProps {
  bookId: string;
  centerId: string;
  price?: string;
  tax?: string;
  /*
    discount
  */
  discount?: string;
  discountToken?: string;
  discountErrorMessage?: string;
  discountLoading?: boolean;
  isShowDiscountInput?: boolean;
  isValidDiscount?: boolean;
  totalPrice?: string;
  rules?: string[];
  loading: boolean;
  onSubmitDiscount: (code: string) => void;
  onPayment: ({ discountToken, bookId, paymentMethod }: { discountToken?: string; bookId: string; paymentMethod?: string }) => void;
  selectedPaymentMethod?: string;
  /** byUser=false when the system picked the method (default / fallback). */
  onSelectionChange?: (paymentMethod: string, byUser?: boolean) => void;
  extraWalletTopupEnabled?: boolean;
  extraWalletTopupToman?: number;
  onExtraWalletTopupEnabledChange?: (enabled: boolean) => void;
  onExtraWalletTopupTomanChange?: (toman: number) => void;
  onPayableAmountChange?: (amount?: number) => void;
  /** Doctor slug — only the opt-in visit-price preview reads it. */
  previewSlug?: string;
  /**
   * Prepaid test doctor (visitFeeV2): only the methods Katibe's checkout page takes (bank gateways and blu), and
   * today's invoice card and rules box, filled with the visit fee and the patient's share.
   */
  onlyBankMethods?: boolean;
  /** Prepaid test doctor: what goes to the gateway after the wallet (rial), for the pay bar. */
  onPreviewPayableChange?: (amount?: number) => void;
  /** Psychologist: «مبلغ جلسه» / «درمانگر پرداخت کرده» instead of «مبلغ ویزیت» / «پزشک پرداخت کرده». */
  isPsychologist?: boolean;
}
export const Factor = (props: FactorProps) => {
  const {
    centerId,
    price,
    totalPrice,
    tax,
    rules = [],
    onSubmitDiscount,
    discount,
    isValidDiscount,
    discountErrorMessage,
    isShowDiscountInput = false,
    discountLoading,
    loading,
    selectedPaymentMethod: propSelectedPaymentMethod,
    onSelectionChange,
    extraWalletTopupEnabled = false,
    extraWalletTopupToman = 0,
    onExtraWalletTopupEnabledChange,
    onExtraWalletTopupTomanChange,
    onPayableAmountChange,
    previewSlug,
    onlyBankMethods = false,
    onPreviewPayableChange,
    isPsychologist = false,
  } = props;

  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>(propSelectedPaymentMethod || '');

  const useKatibePaymentForEarnestFactor = useFeatureIsOn('use-katibe-payment-for-earnest-factor');
  // opt-in preview (?visit_price_preview=1), or a book that went the prepaid way at a rolled-out office (every patient):
  // its invoice replaces the deposit invoice and the rules box;
  // the real invoice stays mounted (hidden) because it reports the payable amount the pay button needs.
  const visitPricePreview = useFactorPreviewOn(previewSlug) && centerId !== CENTERS.CONSULT;
  // paid in the office: no payment method to choose here
  const previewOffice = useFactorPreviewMode(previewSlug) === 'office' && visitPricePreview;
  // prepaid test doctor: today's «جزئیات پرداخت» card (wallet as today: Katibe takes the balance off the gateway
  // amount, as for the office deposit), the visit fee, the share, and the refund lines as its small print
  const v2Breakdown = useFactorPreviewBreakdown(previewSlug, rules);
  const v2Invoice = onlyBankMethods && visitPricePreview && v2Breakdown ? v2Breakdown : null;
  // the pay bar must not keep an old after-wallet amount once this card is gone
  useEffect(() => {
    if (!v2Invoice) onPreviewPayableChange?.(undefined);
  }, [!!v2Invoice, onPreviewPayableChange]);
  const isExtraWalletTopupFeatureOn = useFeatureIsOn(FACTOR_EXTRA_WALLET_TOPUP_FEATURE);
  const isLogin = useUserInfoStore(state => state.isLogin);
  const userInfo = useUserInfoStore(state => state.info);

  const timezone =
    typeof Intl?.DateTimeFormat?.()?.resolvedOptions()?.timeZone === 'string'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : undefined;

  const walletBalanceQueryEnabled = isLogin;

  const {
    data: balance,
    isLoading: balanceLoading,
    isSuccess: balanceSuccess,
  } = useGetBalance({
    enabled: walletBalanceQueryEnabled,
    version: FACTOR_BALANCE_VERSION,
  });

  const balanceForPaymentMethods =
    balanceSuccess && typeof balance?.data?.data?.balance === 'number' ? balance.data.data.balance : undefined;

  const { data: paymentMethodsData, isFetching: paymentMethodsFetching } = useGetPaymentMethods(
    {
      // prepaid test doctor: no legacy invoice by design — Katibe is asked with this booking's own amount
      amount: v2Invoice ? String((v2Invoice.shareToman + v2Invoice.vatToman) * 10) : totalPrice,
      timezone,
      countryCode: userInfo?.country_code_id,
      center_id: centerId,
      ...(balanceForPaymentMethods !== undefined ? { balance: balanceForPaymentMethods } : {}),
    },
    {
      enabled: v2Invoice ? true : !!totalPrice && !loading,
      keepPreviousData: true,
    },
  );
  const apiPaymentMethods = paymentMethodsData?.data?.data?.payment_methods || [];
  const guestPaymentMethods = [
    { payment_method: 'saman', title: 'درگاه پرداخت سامان', logo: 'https://apigw.paziresh24.com/katibe/files/payment-method/sep.svg', html_content: '', display_amount: '' },
  ];
  // Guests get exactly what the payment-methods API returns; the local list is only a fallback until it responds.
  const basePaymentMethods = !paymentMethodsData ? guestPaymentMethods : apiPaymentMethods;
  // «ویزیت آنلاین سازمانی»: the organization credit as the first payment method, for online visits of the
  // one rolled-out account only (corporate/rollout.ts). Paying with it is refused in the wrapper for now.
  const corporateMember = useCorporateMember();
  const corporateMethod = !onlyBankMethods && corporateMember && centerId === CENTERS.CONSULT && paymentMethodsData ? corporatePaymentMethodFor(corporateMember.plan) : null;
  const allPaymentMethods = corporateMethod ? [corporateMethod, ...basePaymentMethods] : basePaymentMethods;
  const isCheckoutOrWalletMethod = (method?: string | null) => {
    const value = String(method ?? '').trim();
    if (!value) return false;
    if (value.toLowerCase().startsWith('wallet')) return true;
    return isCheckoutPaymentMethod(value.replace(/_topups(?:\+\d+)?$/i, ''));
  };
  const paymentMethods = onlyBankMethods ? allPaymentMethods.filter(m => isCheckoutOrWalletMethod(m.payment_method)) : allPaymentMethods;
  const isCorporateSelected = !!corporateMethod && selectedPaymentMethod === CORPORATE_PAYMENT_METHOD;
  const additionalContent = paymentMethodsData?.data?.data?.additional_html || '';
  const payment_description_html = paymentMethodsData?.data?.data?.payment_description_html || '';

  const [choseByUser, setChoseByUser] = useState(false);
  const handlePaymentMethodSelection = (paymentMethod: string) => {
    setChoseByUser(true);
    setSelectedPaymentMethod(paymentMethod);
    onSelectionChange?.(paymentMethod, true);
  };

  const walletBalanceRial = typeof balance?.data?.data?.balance === 'number' ? balance.data.data.balance : 0;
  const effectiveTotalPrice = v2Invoice ? String((v2Invoice.shareToman + v2Invoice.vatToman) * 10) : totalPrice;
  const totalPriceRial = effectiveTotalPrice != null && effectiveTotalPrice !== '' ? Number(effectiveTotalPrice) : NaN;
  const isWalletMethodSelected = String(selectedPaymentMethod || '')
    .toLowerCase()
    .startsWith('wallet');
  const isPayingFullyFromWallet = isWalletMethodSelected && Number.isFinite(totalPriceRial) && walletBalanceRial >= totalPriceRial;
  const extraWalletTopupRial = extraWalletTopupEnabled && !isPayingFullyFromWallet ? tomanToRial(extraWalletTopupToman) : 0;
  const showExtraWalletTopup =
    !v2Invoice &&
    isExtraWalletTopupFeatureOn &&
    isLogin &&
    !loading &&
    Number.isFinite(totalPriceRial) &&
    totalPriceRial > 0 &&
    !isPayingFullyFromWallet &&
    !isCorporateSelected;
  const snappDisabledByExtraTopup = extraWalletTopupRial > 0;
  const disabledPaymentMethods = snappDisabledByExtraTopup
    ? paymentMethods.filter(m => isSnappPaymentMethod(m.payment_method)).map(m => m.payment_method)
    : [];

  useEffect(() => {
    if (isPayingFullyFromWallet && extraWalletTopupEnabled) {
      onExtraWalletTopupEnabledChange?.(false);
    }
  }, [isPayingFullyFromWallet, extraWalletTopupEnabled, onExtraWalletTopupEnabledChange]);

  // Extra wallet top-up: keep Snapp visible but unselectable; if already selected, pick next available
  useEffect(() => {
    if (!snappDisabledByExtraTopup) return;
    if (!isSnappPaymentMethod(selectedPaymentMethod)) return;
    const next = paymentMethods.find(m => !isSnappPaymentMethod(m.payment_method));
    if (!next?.payment_method) return;
    setSelectedPaymentMethod(next.payment_method);
    onSelectionChange?.(next.payment_method, false);
  }, [snappDisabledByExtraTopup, selectedPaymentMethod, paymentMethods, onSelectionChange]);

  useEffect(() => {
    if (paymentMethods.length > 0 && (!selectedPaymentMethod || (!paymentMethodsFetching && !paymentMethods.some(method => method.payment_method === selectedPaymentMethod)))) {
      const firstSelectable =
        paymentMethods.find(m => !(snappDisabledByExtraTopup && isSnappPaymentMethod(m.payment_method))) || paymentMethods[0];
      const firstPaymentMethod = firstSelectable.payment_method;
      setSelectedPaymentMethod(firstPaymentMethod);
      onSelectionChange?.(firstPaymentMethod, false);
    }
  }, [paymentMethods, selectedPaymentMethod, onSelectionChange, snappDisabledByExtraTopup, paymentMethodsFetching]);

  // The credit shows up after mount (the account check is async): take it as the default unless the
  // patient already picked a method themselves.
  useEffect(() => {
    if (!corporateMethod || choseByUser || selectedPaymentMethod === CORPORATE_PAYMENT_METHOD) return;
    setSelectedPaymentMethod(CORPORATE_PAYMENT_METHOD);
    onSelectionChange?.(CORPORATE_PAYMENT_METHOD, false);
  }, [!!corporateMethod, choseByUser, selectedPaymentMethod, onSelectionChange]);

  return (
    <div className="flex flex-col space-y-2 md:space-y-5">
      {/* opt-in visit-price preview: what is paid comes first, then how */}
      {visitPricePreview && !v2Invoice && <FactorPricePreview slug={previewSlug} rules={rules} />}
      {!previewOffice && (
        <PaymentMethods
          paymentMethods={paymentMethods}
          additionalContent={additionalContent}
          selectedPaymentMethod={selectedPaymentMethod}
          onSelectionChange={handlePaymentMethodSelection}
          disabledPaymentMethods={disabledPaymentMethods}
        />
      )}
      {isShowDiscountInput && (
        <Discount
          loading={discountLoading}
          onSubmit={onSubmitDiscount}
          status={isValidDiscount !== undefined ? (isValidDiscount ? 'successful' : 'unSuccessful') : 'default'}
          errorMessage={discountErrorMessage}
        />
      )}
      {v2Invoice && (
        <div className="flex flex-col justify-center px-5 py-5 space-y-3 bg-white md:rounded-lg shadow-card" data-testid="visit-fee-v2-invoice">
          <Invoice
            serviceFeeText="مالیات و کارمزد خدمات آنلاین"
            serviceFee={
              v2Invoice.vatToman > 0
                ? `${addCommas(v2Invoice.vatToman)} تومان`
                : v2Invoice.shareToman > v2Invoice.priceToman
                ? `${addCommas(v2Invoice.shareToman - v2Invoice.priceToman)} تومان`
                : 'رایگان'
            }
            priceText="حق ویزیت"
            price={String(v2Invoice.priceToman * 10)}
            totalPrice={String((v2Invoice.shareToman + v2Invoice.vatToman) * 10)}
            creditRows={
              v2Invoice.priceToman > v2Invoice.shareToman
                ? [
                    {
                      label: v2Invoice.used.length ? `سهم ${v2Invoice.used.join(' و ')}` : 'کسر از حق ویزیت',
                      amountRial: (v2Invoice.priceToman - v2Invoice.shareToman) * 10,
                    },
                  ]
                : undefined
            }
            walletAmount={balance?.data?.data?.balance}
            notes={v2Invoice.lines}
            loading={isLogin && balanceLoading}
            onPayableAmountChange={onPreviewPayableChange}
          />
        </div>
      )}
      <div className={clsx('flex flex-col justify-center px-5 py-5 space-y-3 bg-white md:rounded-lg shadow-card', { hidden: visitPricePreview })}>
        <Invoice
          {...invoiceLabels({ isConsult: centerId === CENTERS.CONSULT, isPsychologist, useKatibePaymentForEarnestFactor })}
          price={price}
          totalPrice={isCorporateSelected ? '0' : totalPrice}
          creditRows={isCorporateSelected && totalPriceRial > 0 ? [{ label: 'کسر اعتبار سازمانی', amountRial: totalPriceRial }] : undefined}
          extraWalletTopupRial={extraWalletTopupRial}
          showExtraWalletTopup={showExtraWalletTopup}
          extraWalletTopupEnabled={extraWalletTopupEnabled}
          extraWalletTopupToman={extraWalletTopupToman}
          onExtraWalletTopupEnabledChange={onExtraWalletTopupEnabledChange}
          onExtraWalletTopupTomanChange={onExtraWalletTopupTomanChange}
          walletAmount={isCorporateSelected ? undefined : balance?.data?.data?.balance}
          tax={tax}
          discount={discount}
          payment_description_html={payment_description_html || ''}
          loading={loading || (isLogin && balanceLoading)}
          onPayableAmountChange={onPayableAmountChange}
        />
      </div>
      {!isEmpty(rules) && !loading && !visitPricePreview && (
        <Alert severity="warning" className="p-5 rounded-none md:rounded-lg">
          <div className="flex items-strat gap-2 mb-2">
            <WarningIcon className="-translate-y-1 text-[#975b2a]" />
            <Text fontWeight="bold">لطفا دقت کنید!</Text>
          </div>
          <ul className="mr-5 list-disc space-y-4">
            {rules.map((rule, index) => [
              <li key={index}>
                <Text fontSize="sm" className={clsx({ 'text-[#975b2a]': index === 0 })} dangerouslySetInnerHTML={{ __html: rule }} />
              </li>,
            ])}
          </ul>
        </Alert>
      )}
    </div>
  );
};
export default Factor;
