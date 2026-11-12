import type { SamanDoctorAvailabilityStatus } from '@/common/apis/services/booking/samanDoctorAvailabilityStatus';
import Button from '@/common/components/atom/button';
import Text from '@/common/components/atom/text/text';
import { useLayoutEffect } from 'react';
import { formatOpeningCountdown } from '../../functions/bookingOpening';
import { tehranClock } from '../../functions/openingQueue';
import useBookingOpening from '../../hooks/useBookingOpening';

export interface OpeningQueueEntryProps {
  slug: string;
  samanData?: SamanDoctorAvailabilityStatus | null;
  /** some seconds after the opening, spread per browser: refresh Saman once (the card then shows the usual button) */
  onFire: () => void;
  /** to the queue's page (/booking, time step of the in-person center) */
  onGo: () => void;
  /** true while this box stands in for «زمان نوبت دهی پزشک به پایان رسیده است» and the release-time line */
  onShownChange: (shown: boolean) => void;
}

/**
 * /dr, queue flag on: in the hour before the opening the in-person card says when the queue opens and leads to its
 * page, so someone who came early has somewhere to go (before this the card had only a red «ended» line and no
 * button). On the queue's page the patient is picked ahead; at the opening one button is left.
 * Loaded with ssr:false: the /dr HTML is cached at the CDN for hours, so the server never renders a time.
 */
export const OpeningQueueEntry = ({ slug, samanData, onFire, onGo, onShownChange }: OpeningQueueEntryProps) => {
  const opening = useBookingOpening({ slug, samanData, enabled: true, scope: 'dr', onFire: () => onFire() });
  const shown = opening.inWindow && !opening.isOpen && opening.msLeft !== null && opening.opensAt !== null;

  useLayoutEffect(() => {
    onShownChange(shown);
  }, [shown]);
  useLayoutEffect(() => () => onShownChange(false), []);

  if (!shown) return null;
  const left = opening.msLeft!;
  const before = left > 0;

  return (
    <div
      className="flex flex-col gap-3 p-4 border rounded-xl border-primary/20 bg-primary/5"
      data-testid="opening-queue-entry"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-3">
        <Text fontWeight="bold" className="leading-7">
          {before ? `نوبت‌دهی ساعت ${tehranClock(opening.opensAt!)} باز می‌شود` : 'صف نوبت‌دهی باز است'}
        </Text>
        {before && (
          <span className="flex flex-col items-center shrink-0">
            <span dir="ltr" className="text-xl font-bold text-primary tabular-nums">
              {formatOpeningCountdown(left)}
            </span>
            <Text fontSize="xs" className="text-slate-500">
              مانده
            </Text>
          </span>
        )}
      </div>
      <Text fontSize="sm" className="leading-6 text-slate-700">
        {before
          ? 'نوبت‌های این پزشک با صف و به ترتیب ورود ثبت می‌شود. از همین حالا می‌توانید به صفحهٔ صف بروید و بیمار را انتخاب کنید تا سر ساعت فقط یک دکمه بماند.'
          : 'نوبت‌ها به ترتیب ورود به صف ثبت می‌شود. همین حالا می‌توانید وارد صف شوید.'}
      </Text>
      <Button block onClick={onGo}>
        {before ? 'رفتن به صفحهٔ صف' : 'ورود به صف'}
      </Button>
    </div>
  );
};

export default OpeningQueueEntry;
