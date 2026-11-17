import { nurseRoleLine, type VerifiedProviderRole } from '@/modules/profile/utils/providerRolePreview';

type Props = {
  role: VerifiedProviderRole;
  /** `center` on the profile header, `start` inside the booking doctor card. */
  align?: 'center' | 'start';
};

/** «پرستار» pill + one quiet line (field · Nursing Council member). Shown only for a registry-verified nurse. */
export const ProviderRoleBadge = ({ role, align = 'center' }: Props) => (
  <div
    className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${align === 'center' ? 'justify-center' : 'justify-start'}`}
    data-testid="provider-role-badge"
  >
    <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-bold leading-none text-teal-700">
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
      پرستار
    </span>
    <span className="text-xs text-slate-500">{nurseRoleLine(role)}</span>
  </div>
);

export default ProviderRoleBadge;
