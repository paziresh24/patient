import Alert from '@/common/components/atom/alert/alert';
import Text from '@/common/components/atom/text';
import WarningIcon from '@/common/components/icons/warning';
import Skeleton from '@/common/components/atom/skeleton';
import { CENTERS } from '@/common/types/centers';
import clsx from 'clsx';
import isEmpty from 'lodash/isEmpty';
import { useState, useEffect, useRef } from 'react';
import Discount from '../../components/factor/discount';
import Invoice from '../../components/factor/invoice';
import { useFeatureIsOn } from '@growthbook/growthbook-react';
import { useGetBalance } from '@/common/apis/services/wallet/getBalance';
import { useGetPaymentMethods } from '@/common/apis/services/factor/paymentMethods';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import PaymentMethods from '../../components/factor/paymentMethods';
import {
  FACTOR_EXTRA_WALLET_TOPUP_FEATURE,
  isSnappPaymentMethod,
} from '@/modules/booking/constants/extraWalletTopup';
import { tomanToRial } from '@/modules/booking/utils/encodeExtraWalletTopupPaymentMethod';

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
  onSelectionChange?: (paymentMethod: string) => void;
  extraWalletTopupEnabled?: boolean;
  extraWalletTopupToman?: number;
  onExtraWalletTopupEnabledChange?: (enabled: boolean) => void;
  onExtraWalletTopupTomanChange?: (toman: number) => void;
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
  } = props;

  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>(propSelectedPaymentMethod || '');
  const [isPaymentMethodsLoading, setIsPaymentMethodsLoading] = useState(false);
  const newVisitInvoice = useFeatureIsOn('new-visit-invoice');
  const useKatibePaymentForEarnestFactor = useFeatureIsOn('use-katibe-payment-for-earnest-factor');
  const isKatibePaymentMethodsEnabled = useFeatureIsOn('katibe-paymentmethods');
  const isExtraWalletTopupFeatureOn = useFeatureIsOn(FACTOR_EXTRA_WALLET_TOPUP_FEATURE);
  const isLogin = useUserInfoStore(state => state.isLogin);
  const userInfo = useUserInfoStore(state => state.info);

  const timezone =
    typeof Intl?.DateTimeFormat?.()?.resolvedOptions()?.timeZone === 'string'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : undefined;

  const walletBalanceQueryEnabled =
    (!!newVisitInvoice || !!useKatibePaymentForEarnestFactor || !!isKatibePaymentMethodsEnabled) && isLogin;

  const { data: balance, isLoading: balanceLoading, isSuccess: balanceSuccess } = useGetBalance({
    enabled: walletBalanceQueryEnabled,
  });

  const balanceForPaymentMethods =
    balanceSuccess && typeof balance?.data?.data?.balance === 'number' ? balance.data.data.balance : undefined;

  const { data: paymentMethodsData } = useGetPaymentMethods(
    {
      amount: totalPrice,
      timezone,
      countryCode: userInfo?.country_code_id,
      center_id: centerId,
      ...(balanceForPaymentMethods !== undefined ? { balance: balanceForPaymentMethods } : {}),
    },
    {
      enabled:
        isKatibePaymentMethodsEnabled &&
        !!totalPrice &&
        !loading &&
        (!walletBalanceQueryEnabled || !balanceLoading),
    },
  );
  const paymentMethods = paymentMethodsData?.data?.data?.payment_methods || [];
  const additionalContent = paymentMethodsData?.data?.data?.additional_html || '';
  const payment_description_html = paymentMethodsData?.data?.data?.payment_description_html || '';
  const scrollToPaymentMethods = paymentMethodsData?.data?.data?.scroll_to_payment_methods;
  const wasScrollToPaymentMethodsEnabled = useRef(false);

  const handlePaymentMethodSelection = (paymentMethod: string) => {
    setSelectedPaymentMethod(paymentMethod);
    onSelectionChange?.(paymentMethod);
  };

  const walletBalanceRial =
    typeof balance?.data?.data?.balance === 'number' ? balance.data.data.balance : 0;
  const totalPriceRial = totalPrice != null && totalPrice !== '' ? Number(totalPrice) : NaN;
  const isWalletMethodSelected = String(selectedPaymentMethod || '')
    .toLowerCase()
    .startsWith('wallet');
  const isPayingFullyFromWallet =
    isWalletMethodSelected &&
    Number.isFinite(totalPriceRial) &&
    walletBalanceRial >= totalPriceRial;
  const extraWalletTopupRial =
    extraWalletTopupEnabled && !isPayingFullyFromWallet ? tomanToRial(extraWalletTopupToman) : 0;
  const showExtraWalletTopup =
    isExtraWalletTopupFeatureOn &&
    isKatibePaymentMethodsEnabled &&
    isLogin &&
    !loading &&
    Number.isFinite(totalPriceRial) &&
    totalPriceRial > 0 &&
    !isPayingFullyFromWallet;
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
    onSelectionChange?.(next.payment_method);
  }, [snappDisabledByExtraTopup, selectedPaymentMethod, paymentMethods, onSelectionChange]);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;

    if (isKatibePaymentMethodsEnabled) {
      setIsPaymentMethodsLoading(true);
      timeoutId = setTimeout(() => {
        setIsPaymentMethodsLoading(false);
      }, 5000);
    } else {
      setIsPaymentMethodsLoading(false);
    }

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [isKatibePaymentMethodsEnabled]);

  useEffect(() => {
    if (paymentMethodsData && isPaymentMethodsLoading) {
      setIsPaymentMethodsLoading(false);
    }
  }, [paymentMethodsData, isPaymentMethodsLoading]);

  useEffect(() => {
    if (paymentMethods.length > 0 && !selectedPaymentMethod) {
      const firstSelectable =
        paymentMethods.find(m => !(snappDisabledByExtraTopup && isSnappPaymentMethod(m.payment_method))) ||
        paymentMethods[0];
      const firstPaymentMethod = firstSelectable.payment_method;
      setSelectedPaymentMethod(firstPaymentMethod);
      onSelectionChange?.(firstPaymentMethod);
    }
  }, [paymentMethods, selectedPaymentMethod, onSelectionChange, snappDisabledByExtraTopup]);

  useEffect(() => {
    if (!scrollToPaymentMethods) {
      wasScrollToPaymentMethodsEnabled.current = false;
      return;
    }

    if (wasScrollToPaymentMethodsEnabled.current || paymentMethods.length === 0 || isPaymentMethodsLoading) {
      return;
    }

    requestAnimationFrame(() => {
      window.scrollTo({
        behavior: 'smooth',
        top: document.documentElement.scrollHeight,
      });
    });

    wasScrollToPaymentMethodsEnabled.current = true;
  }, [scrollToPaymentMethods, paymentMethods.length, isPaymentMethodsLoading]);

  return (
    <div className="flex flex-col space-y-2 md:space-y-5">
      <div className="flex flex-col justify-center p-5 space-y-3 bg-white md:rounded-lg shadow-card">
        <Invoice
          serviceFeeText={centerId === CENTERS.CONSULT ? 'کارمزد خدمات آنلاین' : 'مالیات و کارمزد خدمات آنلاین'}
          serviceFee={centerId === CENTERS.CONSULT ? 'پزشک پرداخت کرده' : 'رایگان'}
          priceText={centerId === CENTERS.CONSULT || !useKatibePaymentForEarnestFactor ? 'مبلغ ویزیت' : 'پیش پرداخت حق ویزیت (بیعانه)'}
          price={price}
          totalPrice={totalPrice}
          extraWalletTopupRial={extraWalletTopupRial}
          showExtraWalletTopup={showExtraWalletTopup}
          extraWalletTopupEnabled={extraWalletTopupEnabled}
          extraWalletTopupToman={extraWalletTopupToman}
          onExtraWalletTopupEnabledChange={onExtraWalletTopupEnabledChange}
          onExtraWalletTopupTomanChange={onExtraWalletTopupTomanChange}
          walletAmount={newVisitInvoice || useKatibePaymentForEarnestFactor || isKatibePaymentMethodsEnabled ? balance?.data?.data?.balance : null}
          tax={tax}
          discount={discount}
          payment_description_html={payment_description_html || ''}
          loading={loading || (newVisitInvoice || useKatibePaymentForEarnestFactor || isKatibePaymentMethodsEnabled ? balanceLoading : false)}
        />
      </div>
      {isKatibePaymentMethodsEnabled &&
        (isPaymentMethodsLoading ? (
          <div className="px-1 !bg-white rounded-none md:rounded-lg shadow-card">
            <div className="flex items-center justify-between select-none cursor-pointer p-4">
              <Skeleton w="120px" h="20px" rounded="sm" />
              <Skeleton w="16px" h="16px" rounded="sm" />
            </div>
          </div>
        ) : (
          paymentMethods.length > 0 && (
            <PaymentMethods
              paymentMethods={paymentMethods}
              additionalContent={additionalContent}
              isOpen={paymentMethods.length > 1}
              selectedPaymentMethod={selectedPaymentMethod}
              onSelectionChange={handlePaymentMethodSelection}
              disabledPaymentMethods={disabledPaymentMethods}
            />
          )
        ))}
      {isShowDiscountInput && (
        <Discount
          loading={discountLoading}
          onSubmit={onSubmitDiscount}
          status={isValidDiscount !== undefined ? (isValidDiscount ? 'successful' : 'unSuccessful') : 'default'}
          errorMessage={discountErrorMessage}
        />
      )}
      {!isEmpty(rules) && !loading && (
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

