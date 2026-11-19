import type { ReactNode } from 'react';
import type { VerifiedProviderRole } from '@/modules/profile/utils/providerRolePreview';

/**
 * «✓ پرستار» — one label on the bottom edge of the avatar ring: the tick (verified) and the role are read as one thing.
 * Colours from the new search card (owner 2026-11-19): label primary-50 / primary, ring the same blue as every card ring.
 * `sm` is the search card size (smaller, owner 2026-11-19); `md` the profile / booking size.
 */
export const NurseAvatarLabel = ({ size = 'md' }: { size?: 'sm' | 'md' }) => (
  <span
    data-testid="nurse-avatar-label"
    className={`pointer-events-none absolute left-1/2 z-[5] inline-flex -translate-x-1/2 items-center whitespace-nowrap rounded-full border-white bg-[#eef2ff] font-semibold leading-none text-primary ${
      size === 'sm'
        ? '-bottom-1.5 gap-0.5 border px-1.5 py-0.5 text-[9.5px]'
        : '-bottom-2 gap-[3px] border-[1.5px] px-2 py-[3px] text-[11px]'
    }`}
  >
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={size === 'sm' ? 'h-[8.5px] w-[8.5px]' : 'h-[11px] w-[11px]'}
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
    <span>پرستار</span>
  </span>
);

type Props = {
  role: VerifiedProviderRole | null | undefined;
  children: ReactNode;
};

/**
 * Profile head and booking card: the same blue ring the new search card draws around a verified avatar, plus «✓ پرستار».
 * Only for a registry-verified nurse (personal preview `?role_badge_navid=1`); otherwise the avatar is returned untouched.
 */
export const RoleAvatarFrame = ({ role, children }: Props) => {
  if (role?.role !== 'nurse') return <>{children}</>;
  return (
    <span
      className="relative inline-flex shrink-0 rounded-full border-2 border-[#4b92ff] bg-gradient-to-b from-[#eff6ff] to-[#f1f5f9] p-0.5"
      data-testid="role-avatar-frame"
    >
      {children}
      <NurseAvatarLabel />
    </span>
  );
};

export default RoleAvatarFrame;
