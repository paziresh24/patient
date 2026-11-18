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
      <RefundIds receipt={receipt} />
    </div>
  );
};

/**
 * Redesigned receipt (ticket): the same facts as RefundReceiptCard, drawn inside the ticket right under the status strip
 * (only for a canceled booking: the caller passes it to ReceiptRedesign, which shows it in the cancelled phase). The ticket's
 * own look: slate, 13px, the page font; bank ids stay a left-to-right run.
 */
export const RefundTicketBlock = ({ receipt }: { receipt: RefundReceipt | null }) => {
  if (!receipt) return null;
  const rows: Array<[string, string]> = [];
  if (!receipt.walletHoldsRefund) {
    if (receipt.reference) rows.push(['شناسهٔ پیگیری استرداد', receipt.reference]);
    if (receipt.snappId) rows.push(['شناسهٔ پرداخت اسنپ‌پی', receipt.snappId]);
    else if (receipt.rrn) rows.push(['شماره مرجع', receipt.rrn]);
  }
  return (
    <div className="p-3 mx-4 mt-4 border border-solid rounded-xl border-slate-200 bg-slate-50" data-testid="refund-ticket-block">
      <p className="text-[13px] font-semibold text-slate-900">پول این نوبت</p>
      <p className="mt-1 text-[13px] leading-6 text-slate-700">{receipt.label}</p>
      {rows.map(([title, value]) => (
        <div key={title} className="flex items-center justify-between gap-3 mt-1.5 text-xs leading-5">
          <span className="text-slate-500">{title}</span>
          <bdi dir="ltr" className="font-medium select-all text-slate-900">
            {value}
          </bdi>
        </div>
      ))}
      {receipt.walletHoldsRefund && (
        <button
          type="button"
          data-share-hide="true"
          data-testid="refund-settlement-button"
          onClick={() => window.location.assign(SETTLEMENT_URL)}
          className="w-full h-9 mt-3 text-[13px] font-medium text-white rounded-lg bg-primary"
        >
          درخواست تسویه
        </button>
      )}
    </div>
  );
};

/** «نوبت‌های من»: the refund in one short line (amount, day, destination) right in the card — no extra click. */
export const RefundReceiptStrip = ({ receipt }: { receipt: RefundReceipt | null }) => {
  if (!receipt) return null;
  return (
    <div className="flex flex-col gap-1 w-full bg-gray p-3 px-4 rounded-md" data-testid="refund-receipt-strip">
      <Text fontSize="sm">{receipt.short}</Text>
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
