import Alert from '@/common/components/atom/alert';
import Text from '@/common/components/atom/text';
import Notification from '@/modules/profile/components/notification/notification';
import { digitsEnToFa } from '@persian-tools/persian-tools';
import { useEffect, useState } from 'react';
import type { OpeningNotice as Notice } from '../../hooks/useBookingOpeningFlow';

interface OpeningNoticeProps {
  notice: Notice;
  centerId?: string;
  serviceId?: string;
  userCenterId?: string;
}

/** /booking, time step, flag on: what replaces the getFreeTurn error modal for 5100 and the first 429. */
export const OpeningNotice = ({ notice, centerId, serviceId, userCenterId }: OpeningNoticeProps) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (notice.kind !== 'retry') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [notice.kind]);

  if (notice.kind === 'retry') {
    const seconds = Math.max(1, Math.ceil((notice.retryAt - now) / 1000));
    return (
      <div data-testid="booking-opening-retry">
        <Alert severity="warning" className="flex flex-col p-3 space-y-1 text-orange-600">
          <Text fontSize="sm" fontWeight="medium">
            درخواست‌ها در این لحظه زیاد است.
          </Text>
          <Text fontSize="sm">
            {digitsEnToFa(`${seconds} ثانیه دیگر خودکار دوباره تلاش می‌کنیم؛ تازه کردن صفحه شما را جلو نمی‌اندازد.`)}
          </Text>
        </Alert>
      </div>
    );
  }

  return (
    <div className="flex flex-col space-y-3" data-testid="booking-opening-full">
      <Alert severity="error" className="p-3 text-red-500">
        <Text fontSize="sm" fontWeight="medium" className="leading-6">
          {notice.nextOpening ? `ظرفیت پر شد؛ نوبت‌های بعدی: ${notice.nextOpening}` : `ظرفیت پر شد. ${notice.message ?? ''}`.trim()}
        </Text>
      </Alert>
      {centerId && (
        <Notification centerId={centerId} serviceId={serviceId} userCenterId={userCenterId} availalbeTime={notice.nextOpening ?? ''} />
      )}
    </div>
  );
};

export default OpeningNotice;
