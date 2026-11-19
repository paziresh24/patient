import type { ReactNode } from 'react';
import type { VerifiedProviderRole } from '@/modules/profile/utils/providerRolePreview';

type Props = {
  role: VerifiedProviderRole | null | undefined;
  children: ReactNode;
};

/**
 * A thin ring in the brand colour around the avatar and a small «پرستار» label on its bottom edge —
 * the role is read at a glance without adding a row to the card. Only for a registry-verified nurse
 * (personal preview `?role_badge_navid=1`); otherwise the avatar is returned untouched.
 */
export const RoleAvatarFrame = ({ role, children }: Props) => {
  if (role?.role !== 'nurse') return <>{children}</>;
  return (
    <span className="relative inline-flex shrink-0 rounded-full ring-2 ring-primary ring-offset-2 ring-offset-white" data-testid="role-avatar-frame">
      {children}
      <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-white bg-primary px-2 py-0.5 text-[11px] font-bold leading-none text-white">
        پرستار
      </span>
    </span>
  );
};

export default RoleAvatarFrame;
