/**
 * The three invoice row labels that name the service. A psychologist holds «جلسه» (sessions) and is a «درمانگر»,
 * not a doctor giving a «ویزیت»; everyone else keeps the current copy.
 */
export const invoiceLabels = ({
  isConsult,
  isPsychologist,
  useKatibePaymentForEarnestFactor,
}: {
  isConsult: boolean;
  isPsychologist: boolean;
  useKatibePaymentForEarnestFactor: boolean;
}) => ({
  serviceFeeText: isConsult ? 'کارمزد خدمات آنلاین' : 'مالیات و کارمزد خدمات آنلاین',
  serviceFee: isConsult ? (isPsychologist ? 'درمانگر پرداخت کرده' : 'پزشک پرداخت کرده') : 'رایگان',
  priceText:
    isConsult || !useKatibePaymentForEarnestFactor ? (isPsychologist ? 'مبلغ جلسه' : 'مبلغ ویزیت') : 'پیش پرداخت حق ویزیت (بیعانه)',
});
