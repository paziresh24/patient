import type { SamanDoctorAvailabilityStatus } from '@/common/apis/services/booking/samanDoctorAvailabilityStatus';
import Button from '@/common/components/atom/button';
import Loading from '@/common/components/atom/loading';
import Text from '@/common/components/atom/text';
import { OPENING_AUTO_SEND_TEXT, OpeningTarget, formatOpeningCountdown } from '../../functions/bookingOpening';
import { formatSamanAvailabilityTime } from '../../functions/mapSamanAvailabilityToCenters';
import useBookingOpening from '../../hooks/useBookingOpening';
import type { OpeningPhase } from '../../hooks/useBookingOpeningFlow';

interface BookingOpeningPanelProps {
  slug: string;
  samanData?: SamanDoctorAvailabilityStatus;
  /** the chosen center; none = the doctor's in-person center that opens first (no automatic request then) */
  target: OpeningTarget | null;
  centerName?: string;
  phase: OpeningPhase;
  onFire: (info: { isLeader: boolean }) => void;
  onManualGo: () => void;
}

/** /booking, center step, flag on: the countdown to the chosen center's opening (see hooks/useBookingOpeningFlow). */
export const BookingOpeningPanel = ({ slug, samanData, target, centerName, phase, onFire, onManualGo }: BookingOpeningPanelProps) => {
  const opening = useBookingOpening({ slug, samanData, centerId: target?.centerId, enabled: true, scope: 'booking', onFire });

  if (phase === 'countdown' && (!opening.inWindow || (opening.isOpen && !target))) return null;

  const counting = phase === 'countdown' && opening.msLeft !== null && opening.msLeft > 0;
  const where = centerName ? ` ${centerName}` : '';
  const headline =
    phase === 'manual'
      ? 'نوبت‌دهی هنوز باز نشده است.'
      : phase === 'ready'
      ? 'نوبت‌دهی باز شد.'
      : phase === 'checking'
      ? 'در حال بررسی باز شدن نوبت‌ها…'
      : counting
      ? `باز شدن نوبت‌های${where}: ${formatSamanAvailabilityTime(new Date(opening.opensAt!).toISOString())}`
      : 'نوبت‌دهی باز شد؛ تا چند ثانیه دیگر…';
  const note = !target
    ? 'با باز شدن نوبت‌ها، مرکز درمانی را از فهرست زیر انتخاب کنید؛ تازه کردن صفحه شما را جلو نمی‌اندازد'
    : opening.isLeader
    ? OPENING_AUTO_SEND_TEXT
    : 'این صفحه در زبانهٔ دیگری هم باز است؛ درخواست از همان زبانه خودکار ارسال می‌شود.';

  return (
    <div className="flex flex-col p-4 space-y-2 rounded-lg bg-slate-100" data-testid="booking-opening-panel" aria-live="polite">
      <Text fontSize="sm" fontWeight="semiBold">
        {headline}
      </Text>
      {counting && (
        <Text fontSize="2xl" fontWeight="bold" className="block tabular-nums" dir="ltr" align="center">
          {formatOpeningCountdown(opening.msLeft!)}
        </Text>
      )}
      {phase === 'checking' && <Loading className="self-center w-8 h-5 fill-slate-400" />}
      {(phase === 'countdown' || phase === 'checking') && (
        <Text fontSize="xs" className="leading-5 text-slate-600">
          {note}
        </Text>
      )}
      {(phase === 'ready' || phase === 'manual') && target && (
        <Button block size="sm" onClick={onManualGo}>
          {phase === 'ready' ? 'دریافت نوبت' : 'دوباره امتحان کنید'}
        </Button>
      )}
    </div>
  );
};

export default BookingOpeningPanel;
