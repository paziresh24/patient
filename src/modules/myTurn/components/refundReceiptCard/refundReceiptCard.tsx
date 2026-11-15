import Button from '@/common/components/atom/button';
import Text from '@/common/components/atom/text/text';
import { RefundReceipt } from '@/modules/myTurn/hooks/useRefundReceipt';

const LRM = '‎';

/** Katibe «تراکنش‌ها» page: the wallet and the settlement request live there. */
export const SETTLEMENT_URL = 'https://www.paziresh24.com/dashboard/apps/katibe/bills/';

/** Receipt page, under the booking details: where the money of this canceled booking went. */
export const RefundReceiptCard = ({ receipt }: { receipt: RefundReceipt | null }) => {
  if (!receipt) return null;
  return (
    <div className="flex flex-col gap-2 p-4 mb-5 rounded-lg border border-solid border-slate-200" data-testid="refund-receipt-card">
      <Text fontSize="sm" fontWeight="bold">
        پول این نوبت
      </Text>
      <Text fontSize="sm" className="leading-6">
        {receipt.label}
      </Text>
      {receipt.hint && (
        <Text fontSize="xs" className="leading-5 text-slate-500" data-testid="refund-receipt-hint">
          {receipt.hint}
        </Text>
      )}
      <RefundIds receipt={receipt} />
    </div>
  );
};

/** «نوبت‌های من»: the refund in one short line (amount, day, destination) right in the card — no extra click. */
export const RefundReceiptStrip = ({ receipt }: { receipt: RefundReceipt | null }) => {
  if (!receipt) return null;
  return (
    <div className="flex flex-col gap-1 w-full bg-gray p-3 px-4 rounded-md" data-testid="refund-receipt-strip">
      <Text fontSize="sm">{receipt.short}</Text>
      {receipt.hint && (
        <Text fontSize="xs" className="leading-5 text-slate-500" data-testid="refund-receipt-hint">
          {receipt.hint}
        </Text>
      )}
      <RefundIds receipt={receipt} small />
    </div>
  );
};

const IdRow = ({ title, value, small }: { title: string; value: string; small: boolean }) => (
  <div className="flex justify-between gap-2">
    <Text fontSize={small ? 'xs' : 'sm'} className="text-slate-500">
      {title}
    </Text>
    {/* Bank ids are Latin digits; keep them a left-to-right run inside the RTL row. */}
    <Text fontSize={small ? 'xs' : 'sm'} fontWeight="medium" className="select-all">
      {`${LRM}${value}${LRM}`}
    </Text>
  </div>
);

/**
 * شناسهٔ پیگیری استرداد (the refund) and شماره مرجع (the original card payment) or the Snapp Pay id, when known.
 * When the card refund failed and the money sits in the wallet, those ids mean nothing to the patient:
 * show the «درخواست تسویه» button (to the transactions page) instead.
 */
const RefundIds = ({ receipt, small = false }: { receipt: RefundReceipt; small?: boolean }) => {
  if (receipt.walletHoldsRefund) {
    return (
      <Button variant="primary" size={small ? 'sm' : 'md'} block onClick={() => window.location.assign(SETTLEMENT_URL)} data-testid="refund-settlement-button">
        درخواست تسویه
      </Button>
    );
  }
  return <RefundIdRows receipt={receipt} small={small} />;
};

const RefundIdRows = ({ receipt, small = false }: { receipt: RefundReceipt; small?: boolean }) => (
  <>
    {receipt.reference && <IdRow title="شناسهٔ پیگیری استرداد" value={receipt.reference} small={small} />}
    {receipt.snappId ? (
      <IdRow title="شناسهٔ پرداخت اسنپ‌پی" value={receipt.snappId} small={small} />
    ) : (
      receipt.rrn && <IdRow title="شماره مرجع" value={receipt.rrn} small={small} />
    )}
  </>
);
