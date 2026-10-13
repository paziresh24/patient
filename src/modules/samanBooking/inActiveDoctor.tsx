import Alert from '@/common/components/atom/alert';
import Text from '@/common/components/atom/text';
import { formatSamanAvailabilityTime } from '@/modules/booking/functions/mapSamanAvailabilityToCenters';
import NoBookingContact from './NoBookingContact';
import SubstituteDoctorsInline from './SubstituteDoctorsInline';

interface InActiveDoctorProps {
  displayName: string;
  expertises?: any;
  doctorCity?: string;
  availableTime?: string | null;
  showSubstituteButton?: boolean;
  /** Profile centers — feed NoBookingContact (the doctor's own phone/address), shown above the substitutes. */
  centers?: any[];
}

const InActiveDoctor = ({
  displayName,
  expertises,
  doctorCity,
  availableTime,
  showSubstituteButton = false,
  centers,
}: InActiveDoctorProps) => {
  const formattedAvailableTime = availableTime ? formatSamanAvailabilityTime(availableTime) || availableTime : undefined;

  return (
    <div className="space-y-3">
      <Alert severity="error" className="flex items-center p-3 text-red-500 space-s-2">
        <Text className="text-sm font-medium">
          {formattedAvailableTime
            ? 'زمان نوبت دهی پزشک به پایان رسیده است.'
            : `درحال حاضر نوبت جدیدی برای ${displayName} تعریف نشده است.`}
        </Text>
      </Alert>

      {formattedAvailableTime && (
        <div className="flex justify-between text-sm">
          <Text className="text-slate-500">زمان اعلام نوبت های جدید: </Text>
          <Text fontWeight="medium" className="text-slate-800">
            {formattedAvailableTime}
          </Text>
        </div>
      )}

      {showSubstituteButton && (
        <>
          <NoBookingContact centers={centers} displayName={displayName} />
          {expertises && doctorCity && (
            <SubstituteDoctorsInline
              displayName={displayName}
              expertises={expertises}
              doctorCity={doctorCity}
              id="inactive-doctor-substitute-inline"
            />
          )}
        </>
      )}
    </div>
  );
};

export default InActiveDoctor;
