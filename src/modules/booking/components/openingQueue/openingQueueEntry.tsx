import type { SamanDoctorAvailabilityStatus } from '@/common/apis/services/booking/samanDoctorAvailabilityStatus';
import Button from '@/common/components/atom/button';
import Text from '@/common/components/atom/text/text';
import { useLayoutEffect, useState } from 'react';
import { formatLeft, tehranClockShort } from '../../functions/openingQueue';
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
  // on a slow line the queue's page took seconds to come: the button spins meanwhile, so the press is seen to have worked
  const [going, setGoing] = useState(false);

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
      {/* the time left is said with its units («۸ دقیقه و ۲۷ ثانیه»): «۰۸:۲۷» next to «ساعت ۸» reads as a clock time */}
      <div className="flex flex-col gap-1">
        <Text fontWeight="bold" className="leading-7">
          {/* after the opening this box does not know when entry closes (only the queue's own page asks the
              service): it says what is sure, a late tester read «باز است» a minute after entry had closed */}
          {before ? `نوبت‌دهی ساعت ${tehranClockShort(opening.opensAt!)} شروع می‌شود` : 'نوبت‌دهی شروع شده است'}
        </Text>
        {before && (
          <Text fontSize="sm" fontWeight="semiBold" className="text-primary tabular-nums">
            {`${formatLeft(left)} مانده`}
          </Text>
        )}
      </div>
      <Text fontSize="sm" className="leading-6 text-slate-700">
        {before
          ? `نوبت‌های این پزشک با صف داده می‌شود. از همین حالا به صفحهٔ صف بروید و بیمار را انتخاب کنید؛ ساعت ${tehranClockShort(
              opening.opensAt!,
            )} کافی است یک دکمه را بزنید.`
          : 'وضعیت صف و نوبت‌ها را در صفحهٔ صف ببینید.'}
      </Text>
      {/* «رفتن به صف» in both states: this button only leads to the queue's page, «ورود به صف» is the name of the
          button there (a patient who reads this one as the entry itself waits here while the minute runs out) */}
      <Button
        block
        loading={going}
        onClick={() => {
          setGoing(true);
          onGo();
        }}
      >
        رفتن به صف
      </Button>
    </div>
  );
};

export default OpeningQueueEntry;
