import Text from '@/common/components/atom/text/text';
import { RefundReceipt } from '@/modules/myTurn/hooks/useRefundReceipt';

const LRM = '‎';

/** «۱۴۰۵/۰۸/۰۸ ساعت ۱۲:۳۴» from Katibe's Tehran wall-clock «2026-10-30 12:34:47». */
export const formatTehranStamp = (value: string | null) => {
  const match = value?.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/);
  if (!match) return null;
  const at = new Date(`${match[1]}T${match[2]}:${match[3]}:00+03:30`);
  if (Number.isNaN(at.getTime())) return null;
  const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Tehran',
  }).format(at);
  const time = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Tehran' }).format(
    at,
  );
  return `${date} ساعت ${time}`;
};

/** Refund status of a canceled booking (receipt page and «نوبت‌های من»). Renders nothing without a receipt. */
export const RefundReceiptCard = ({ receipt }: { receipt: RefundReceipt | null }) => {
  if (!receipt) return null;
  const canceledAt = formatTehranStamp(receipt.canceledAt);
  const rows = [
    receipt.amount ? { title: 'مبلغ', value: `${receipt.amount.toLocaleString('fa-IR')} تومان` } : null,
    canceledAt ? { title: 'زمان لغو', value: canceledAt } : null,
    // Bank ids are Latin digits; keep them a left-to-right run inside the RTL row.
    receipt.reference ? { title: 'شناسهٔ پیگیری بانک', value: `${LRM}${receipt.reference}${LRM}` } : null,
  ].filter(Boolean) as { title: string; value: string }[];

  return (
    <div className="flex flex-col gap-2 p-3 rounded-lg bg-slate-50 border border-solid border-slate-200" data-testid="refund-receipt-card">
      <Text fontSize="sm" fontWeight="bold">
        پول این نوبت
      </Text>
      <Text fontSize="sm">{receipt.label}</Text>
      {rows.map(row => (
        <div key={row.title} className="flex justify-between gap-2">
          <Text fontSize="sm" className="text-slate-500">
            {row.title}
          </Text>
          <Text fontSize="sm" fontWeight="medium" className="select-all">
            {row.value}
          </Text>
        </div>
      ))}
    </div>
  );
};
