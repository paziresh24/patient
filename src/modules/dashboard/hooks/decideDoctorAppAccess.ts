export type DoctorAppAccess = 'allow' | 'wait' | 'deny';

type AccessInput = {
  userId?: string | number | null;
  pending: boolean;
  doctorProfilePending: boolean;
  isDoctor: boolean;
  secretaryReady: boolean;
  isSecretary: boolean;
};

/**
 * Doctor-only dashboard apps (drapp, …) are for doctors and for secretaries acting for a doctor.
 * A plain patient must never land there. `wait` means the identity is still syncing (centers, secretary session):
 * never redirect on it, or a real doctor on a fresh device would be bounced before his centers arrive.
 */
export const decideDoctorAppAccess = ({
  userId,
  pending,
  doctorProfilePending,
  isDoctor,
  secretaryReady,
  isSecretary,
}: AccessInput): DoctorAppAccess => {
  if (pending) return 'wait';
  // Anonymous: the dashboard layout sends them to login, nothing to guard here.
  if (!userId) return 'allow';
  if (isDoctor) return 'allow';
  if (doctorProfilePending) return 'wait';
  if (!secretaryReady) return 'wait';
  return isSecretary ? 'allow' : 'deny';
};
