import Biography from '@/modules/profile/views/biography';
import { LockedCouncilMedicalCode } from '@/modules/profile/components/lockedCouncilMedicalCode';
import { VerifiedCouncilMedicalCode } from '@/modules/profile/components/verifiedCouncilMedicalCode';

type ProfileAboutSectionProps = {
  biography: string;
  medicalCode: string;
  /** Label override — psychologists show «شماره عضویت» instead of «کدنظام پزشکی». */
  medicalCodeLabel?: string;
  /** Tutu fully verified the credential (doctor/psychologist): the code row gets the «تأییدشده» mark. */
  credentialVerified?: boolean;
};

export const ProfileAboutSection = ({ biography, medicalCode, medicalCodeLabel, credentialVerified }: ProfileAboutSectionProps) => {
  return (
    <div id="about" className="flex w-full flex-col items-center">
      <h2 className="w-full px-4 text-right text-base font-bold leading-normal text-slate-800">درباره من</h2>
      <div className="mt-2 w-full bg-white p-4 md:rounded-lg">
        {medicalCode ? (
          credentialVerified ? (
            <VerifiedCouncilMedicalCode code={medicalCode} label={medicalCodeLabel} />
          ) : (
            <LockedCouncilMedicalCode code={medicalCode} label={medicalCodeLabel} />
          )
        ) : null}
        {biography ? <Biography content={biography} className="!p-0" /> : null}
      </div>
    </div>
  );
};

export default ProfileAboutSection;
