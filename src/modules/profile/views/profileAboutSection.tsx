import Biography from '@/modules/profile/views/biography';
import { LockedCouncilMedicalCode } from '@/modules/profile/components/lockedCouncilMedicalCode';
import { CredentialBadge } from '@/modules/profile/components/credentialBadge';

type ProfileAboutSectionProps = {
  biography: string;
  medicalCode: string;
  /** Label override — psychologists show «شماره عضویت» instead of «کدنظام پزشکی». */
  medicalCodeLabel?: string;
  /** Tutu fully verified the credential (doctor/psychologist), learned by the browser after idle: the code row gets the «تأییدشده» chip. */
  credentialVerified?: boolean;
};

export const ProfileAboutSection = ({ biography, medicalCode, medicalCodeLabel, credentialVerified }: ProfileAboutSectionProps) => {
  return (
    <div id="about" className="flex w-full flex-col items-center">
      <h2 className="w-full px-4 text-right text-base font-bold leading-normal text-slate-800">درباره من</h2>
      <div className="mt-2 w-full bg-white p-4 md:rounded-lg">
        {medicalCode ? (
          // The council number is always shown as before; only the badge on the same row is conditional (and arrives after idle).
          <div className="mb-2 flex w-full items-center gap-2">
            <LockedCouncilMedicalCode code={medicalCode} label={medicalCodeLabel} className="!mb-0 !w-auto" />
            {credentialVerified ? <CredentialBadge /> : null}
          </div>
        ) : null}
        {biography ? <Biography content={biography} className="!p-0" /> : null}
      </div>
    </div>
  );
};

export default ProfileAboutSection;
