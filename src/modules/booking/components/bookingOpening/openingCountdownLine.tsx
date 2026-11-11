import type { SamanDoctorAvailabilityStatus } from '@/common/apis/services/booking/samanDoctorAvailabilityStatus';
import Text from '@/common/components/atom/text/text';
import { useLayoutEffect } from 'react';
import { formatOpeningCountdown } from '../../functions/bookingOpening';
import useBookingOpening from '../../hooks/useBookingOpening';

export interface OpeningCountdownLineProps {
  slug: string;
  samanData?: SamanDoctorAvailabilityStatus | null;
  /** at fireAt: refresh Saman once (the profile then shows the booking button by itself) */
  onFire: () => void;
  /** true while the countdown stands in for the static «زمان اعلام نوبت های جدید» line (before paint, no flash) */
  onShownChange: (shown: boolean) => void;
}

/**
 * /dr, flag on: within the hour before the opening, a live countdown in place of «زمان اعلام نوبت های جدید».
 * Loaded with ssr:false — the /dr HTML is cached at the CDN for hours, so the server never renders a time.
 */
export const OpeningCountdownLine = ({ slug, samanData, onFire, onShownChange }: OpeningCountdownLineProps) => {
  const opening = useBookingOpening({ slug, samanData, enabled: true, scope: 'dr', onFire: () => onFire() });
  const shown = opening.inWindow && !opening.isOpen && opening.msLeft !== null;

  useLayoutEffect(() => {
    onShownChange(shown);
  }, [shown]);
  useLayoutEffect(() => () => onShownChange(false), []);

  if (!shown) return null;

  return (
    <div className="flex flex-col space-y-1" data-testid="booking-opening-countdown" aria-live="polite">
      <div className="flex justify-between text-sm">
        <Text className="text-slate-500">اعلام نوبت‌های جدید تا: </Text>
        <Text fontWeight="semiBold" className="text-slate-800 tabular-nums">
          {opening.msLeft! > 0 ? <span dir="ltr">{formatOpeningCountdown(opening.msLeft!)}</span> : 'لحظاتی دیگر'}
        </Text>
      </div>
      <Text fontSize="xs" className="text-slate-500">
        صفحه خودکار به‌روز می‌شود؛ تازه کردن صفحه شما را جلو نمی‌اندازد
      </Text>
    </div>
  );
};

export default OpeningCountdownLine;
