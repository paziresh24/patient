import { ShieldCheck } from 'lucide-react';
import classNames from '@/common/utils/classNames';
import { MEDICAL_CODE_LABEL } from '@/modules/profile/utils/buildAboutBiographyWithMedicalCode';

type VerifiedCouncilMedicalCodeProps = {
  code: string;
  /** Label override — psychologists show «شماره عضویت» instead of «کدنظام پزشکی». */
  label?: string;
  className?: string;
};

/**
 * System-owned row, visually separate from the doctor's own biography text: grey label, bold value, a shield and
 * «تأییدشده». Plain text only — no link out, nothing for a crawler to follow. Rendered only when Tutu fully verified
 * the credential; otherwise the old LockedCouncilMedicalCode line stays.
 */
export const VerifiedCouncilMedicalCode = ({ code, label = MEDICAL_CODE_LABEL, className }: VerifiedCouncilMedicalCodeProps) => {
  const trimmed = code.trim();
  if (!trimmed) {
    return null;
  }

  return (
    <div
      data-testid="verified-council-medical-code"
      contentEditable={false}
      suppressContentEditableWarning
      className={classNames(
        'mb-3 flex w-full flex-wrap items-center gap-x-2 gap-y-1 text-right text-sm leading-normal tracking-normal',
        className,
      )}
    >
      <span className="text-slate-500">{label}</span>
      <span className="font-bold text-slate-800">{trimmed}</span>
      <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
        <ShieldCheck size={16} strokeWidth={1.5} aria-hidden />
        تأییدشده
      </span>
    </div>
  );
};

export default VerifiedCouncilMedicalCode;
