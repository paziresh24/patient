import Text from '@/common/components/atom/text/text';
import { RefundReceipt } from '@/modules/myTurn/hooks/useRefundReceipt';

const LRM = '‎';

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
      {receipt.reference && <ReferenceRow reference={receipt.reference} />}
    </div>
  );
};

/** «نوبت‌های من»: the refund in one short line (amount, day, destination) right in the card — no extra click. */
export const RefundReceiptStrip = ({ receipt }: { receipt: RefundReceipt | null }) => {
  if (!receipt) return null;
  return (
    <div className="flex flex-col gap-1 w-full bg-gray p-3 px-4 rounded-md" data-testid="refund-receipt-strip">
      <Text fontSize="sm">{receipt.short}</Text>
      {receipt.reference && <ReferenceRow reference={receipt.reference} small />}
    </div>
  );
};

const ReferenceRow = ({ reference, small = false }: { reference: string; small?: boolean }) => (
  <div className="flex justify-between gap-2">
    <Text fontSize={small ? 'xs' : 'sm'} className="text-slate-500">
      شناسهٔ پیگیری بانک
    </Text>
    {/* Bank ids are Latin digits; keep them a left-to-right run inside the RTL row. */}
    <Text fontSize={small ? 'xs' : 'sm'} fontWeight="medium" className="select-all">
      {`${LRM}${reference}${LRM}`}
    </Text>
  </div>
);
