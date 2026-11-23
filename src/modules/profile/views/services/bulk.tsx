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
import dynamic from 'next/dynamic';
import { useState } from 'react';
import type { WaitDoctor } from '@/modules/doctorWait/pending';

// «دبّه» box: only the rollout user ever gets `dabbeh` (see modules/dabbeh/rollout), so nobody else downloads it.
const DabbehEntry = dynamic(() => import('@/modules/dabbeh/components/dabbehEntry/dabbehEntry'), { ssr: false });
// Opening countdown (flag `booking-opening-countdown`): only flagged doctors get `opening`, so nobody else downloads it.
// Client-only — the /dr HTML is cached at the CDN for hours; the static line stays until the countdown stands in.
// «وقتی نوبت داد خبرم کنید»: only member doctors without any turn get `waitDoctor`.
const DoctorWaitButton = dynamic(() => import('@/modules/doctorWait/components/doctorWaitButton'), { ssr: false });
const OpeningCountdownLine = dynamic<OpeningCountdownLineProps>(
  () => import('@/modules/booking/components/bookingOpening/openingCountdownLine'),
  { ssr: false },
);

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
  /** A Paziresh24 member with no turn and no release time: the patient can ask to hear when booking opens. */
  waitDoctor?: WaitDoctor;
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
  waitDoctor,
}: BulkServiceProps) => {
  const customize = useCustomize(state => state.customize);
  // Modal/button only when doctor has no booking now and no future available_time
  const shouldShowSubstitute = showSubstituteDoctor && !availableTime;
  const [countdownShown, setCountdownShown] = useState(false);

  return (
    <Card className="space-y-3 !rounded-none md:!rounded-lg">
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
      {availableTime && !(opening && countdownShown) && <AvailableTimeLine availableTime={availableTime} />}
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
      {!availableTime && waitDoctor && !customize.partnerKey && <DoctorWaitButton doctor={waitDoctor} />}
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
