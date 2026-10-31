import Text from '@/common/components/atom/text/text';
import { ChevronIcon } from '@/components/icons/chevron';
import Link from 'next/link';
import { RefundReceipt } from '@/modules/myTurn/hooks/useRefundReceipt';

const LRM = '‎';

/** Receipt page, under the booking details: where the money of this canceled booking went. */
export const RefundReceiptCard = ({ receipt }: { receipt: RefundReceipt | null }) => {
  if (!receipt) return null;
  return (
    <div className="flex flex-col gap-2 p-4 rounded-lg border border-solid border-slate-200" data-testid="refund-receipt-card">
      <Text fontSize="sm" fontWeight="bold">
        پول این نوبت
      </Text>
      <Text fontSize="sm" className="leading-6">
        {receipt.label}
      </Text>
      {receipt.reference && (
        <div className="flex justify-between gap-2">
          <Text fontSize="sm" className="text-slate-500">
            شناسهٔ پیگیری بانک
          </Text>
          {/* Bank ids are Latin digits; keep them a left-to-right run inside the RTL row. */}
          <Text fontSize="sm" fontWeight="medium" className="select-all">
            {`${LRM}${receipt.reference}${LRM}`}
          </Text>
        </div>
      )}
      {receipt.hint && (
        <Text fontSize="xs" className="text-slate-500">
          {receipt.hint}
        </Text>
      )}
    </div>
  );
};

/** «نوبت‌های من»: one short line in the style of the review strip, linking to the receipt for details. */
export const RefundReceiptStrip = ({ receipt, href }: { receipt: RefundReceipt | null; href: string }) => {
  if (!receipt) return null;
  return (
    <div className="flex items-center justify-between w-full gap-3 bg-gray p-3 px-4 rounded-md" data-testid="refund-receipt-strip">
      <Text fontSize="sm">پول این نوبت {receipt.short}.</Text>
      <Link href={href} className="flex min-h-11 min-w-[44px] items-center text-secondary shrink-0">
        <Text fontWeight="bold" fontSize="sm" className="ml-2">
          جزئیات
        </Text>
        <ChevronIcon dir="left" width="10" height="12" />
      </Link>
    </div>
  );
};
