import Alert from '@/common/components/atom/alert';
import Card from '@/common/components/atom/card';
import Skeleton from '@/common/components/atom/skeleton';
import Text from '@/common/components/atom/text/text';
import useCustomize from '@/common/hooks/useCustomize';
import SubstituteDoctorButton from '@/modules/samanBooking/SubstituteDoctorButton';
import PartnerSubstituteDoctorButton from '@/modules/samanBooking/PartnerSubstituteDoctorButton';
import type { DabbehEntryProps } from '@/modules/dabbeh/components/dabbehEntry/dabbehEntry';
import DemandLine from '@/modules/samanBooking/localPrivateSpecialists/DemandLine';
import type { OpeningCountdownLineProps } from '@/modules/booking/components/bookingOpening/openingCountdownLine';
import type { OpeningQueueEntryProps } from '@/modules/booking/components/openingQueue/openingQueueEntry';
import dynamic from 'next/dynamic';
import { useState } from 'react';

// «دبّه» box: only the rollout user ever gets `dabbeh` (see modules/dabbeh/rollout), so nobody else downloads it.
const DabbehEntry = dynamic(() => import('@/modules/dabbeh/components/dabbehEntry/dabbehEntry'), { ssr: false });
// Opening countdown (flag `booking-opening-countdown`): only flagged doctors get `opening`, so nobody else downloads it.
// Client-only — the /dr HTML is cached at the CDN for hours; the static line stays until the countdown stands in.
const OpeningCountdownLine = dynamic<OpeningCountdownLineProps>(
  () => import('@/modules/booking/components/bookingOpening/openingCountdownLine'),
  { ssr: false },
);

// Opening queue (flag `booking-opening-queue`): only flagged doctors get `queue`, so nobody else downloads it.
const OpeningQueueEntry = dynamic<OpeningQueueEntryProps>(() => import('@/modules/booking/components/openingQueue/openingQueueEntry'), {
  ssr: false,
});

interface BulkServiceProps {
  displayName: string;
  expertises: any;
  availableTime?: string;
  dcotorCity: string;
  inPersonCity?: string;
  /** Only show substitute when doctor has no bookable channel at all (online or in-person). Hidden when availableTime is set. */
  showSubstituteDoctor?: boolean;
  /** «دبّه» box under the release time; only on the full-capacity state. */
  dabbeh?: DabbehEntryProps;
  /** Amber ⏱ line under the release time (local-specialists config.demandLine); only on the full-capacity state. */
  demandLine?: string;
  /** Names the center in the «ended» line (local-specialists profiles with inlineOnBookingError only). */
  closedCenterName?: string | null;
  /** Replaces the whole «ended» line (per-profile wording, see closedTextOverride). */
  closedText?: string;
  /** Opening countdown flag on: the release-time line becomes a live countdown within the hour before it. */
  opening?: Omit<OpeningCountdownLineProps, 'onShownChange'>;
  /**
   * Opening queue flag on: within the hour before the opening, the «ended» line and the release time give way to
   * a box that says when the queue opens and leads to its page.
   */
  queue?: Omit<OpeningQueueEntryProps, 'onShownChange'>;
}

export const BulkService = ({
  displayName,
  expertises,
  availableTime,
  dcotorCity,
  inPersonCity,
  showSubstituteDoctor = true,
  dabbeh,
  demandLine,
  closedCenterName,
  closedText,
  opening,
  queue,
}: BulkServiceProps) => {
  const customize = useCustomize(state => state.customize);
  // Modal/button only when doctor has no booking now and no future available_time
  const shouldShowSubstitute = showSubstituteDoctor && !availableTime;
  const [countdownShown, setCountdownShown] = useState(false);
  const [queueEntryShown, setQueueEntryShown] = useState(false);
  const queueStandsIn = !!availableTime && !!queue && queueEntryShown;

  return (
    <Card className="space-y-3 !rounded-none md:!rounded-lg">
      {!queueStandsIn && (
        <Alert severity="error" className="flex items-center p-3 text-red-500 space-s-2">
          <Text className="text-sm font-medium">
            {availableTime
              ? closedText
                ? closedText
                : closedCenterName
                ? `زمان نوبت دهی پزشک در ${closedCenterName} به پایان رسیده است.`
                : 'زمان نوبت دهی پزشک به پایان رسیده است.'
              : `درحال حاضر نوبت جدیدی برای ${displayName} تعریف نشده است.`}
          </Text>
        </Alert>
      )}
      {availableTime && !(opening && countdownShown) && !queueStandsIn && <AvailableTimeLine availableTime={availableTime} />}
      {availableTime && queue && <OpeningQueueEntry {...queue} onShownChange={setQueueEntryShown} />}
      {availableTime && opening && <OpeningCountdownLine {...opening} onShownChange={setCountdownShown} />}
      {availableTime && !dabbeh && <DemandLine text={demandLine} />}
      {availableTime && dabbeh && <DabbehEntry {...dabbeh} />}
      {shouldShowSubstitute && !customize.partnerKey && (
        <SubstituteDoctorButton
          displayName={displayName}
          expertises={expertises}
          doctorCity={dcotorCity}
          inPersonCity={inPersonCity}
          buttonId="bulk-profile-button"
          autoOpenDelay={6000}
        />
      )}
      {shouldShowSubstitute && customize.partnerKey && (
        <PartnerSubstituteDoctorButton
          displayName={displayName}
          expertises={expertises}
          doctorCity={dcotorCity}
          buttonId="bulk-profile-partner-button"
          buttonText="دریافت نوبت از پزشک جایگزین"
        />
      )}
    </Card>
  );
};

const AvailableTimeLine = ({ availableTime }: { availableTime: string }) => (
  <div className="flex justify-between text-sm">
    <Text className="text-slate-500">زمان اعلام نوبت های جدید: </Text>
    <Text fontWeight="medium" className="text-slate-800">
      {availableTime}
    </Text>
  </div>
);

export default BulkService;
